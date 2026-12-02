import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

let pool: pg.Pool | undefined;
let poolUrl = "";
let ready: Promise<void> | undefined;
let local: Promise<import("@electric-sql/pglite").PGlite> | undefined;

export type Query = <T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

function readEnv(name: string): string {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}

function readNamed(names: string[]): string {
  for (const name of names) {
    const value = readEnv(name);
    if (value) return value;
  }
  const suffixes = names.map((name) => `_${name}`);
  for (const key of Object.keys(process.env)) {
    if (!suffixes.some((suffix) => key.endsWith(suffix))) continue;
    const value = readEnv(key);
    if (value) return value;
  }
  return "";
}

function urlFromParts(unpooled: boolean): string {
  const host = readNamed([unpooled ? "PGHOST_UNPOOLED" : "PGHOST"]);
  const user = readNamed(["PGUSER"]);
  const password = readNamed(["PGPASSWORD"]);
  const database = readNamed(["PGDATABASE"]);
  if (!host || !user || !password || !database) return "";
  const port = readNamed(["PGPORT"]);
  const address = port ? `${host}:${port}` : host;
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${address}/${encodeURIComponent(database)}?sslmode=require`;
}

export function postgresUrl(): string {
  return (
    readNamed(["DATABASE_URL", "POSTGRES_URL", "POSTGRES_PRISMA_URL"]) ||
    urlFromParts(false) ||
    readNamed(["DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING"])
  );
}

export function postgresDirectUrl(): string {
  return (
    readNamed(["DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING"]) ||
    urlFromParts(true) ||
    postgresUrl()
  );
}

function poolConfig(connectionString: string): pg.PoolConfig {
  const localHost = /localhost|127\.0\.0\.1/.test(connectionString);
  return {
    connectionString,
    max: 1,
    ssl: localHost ? undefined : { rejectUnauthorized: false },
  };
}

function getPool(): pg.Pool {
  const url = postgresUrl();
  if (url === "") throw new Error("database is not configured");
  if (!pool || poolUrl !== url) {
    pool = new pg.Pool(poolConfig(url));
    poolUrl = url;
  }
  return pool;
}

async function ensurePostgres(): Promise<void> {
  if (process.env.VERCEL) return;
  ready ??= migratePostgres().catch((error: unknown) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

async function migratePostgres(): Promise<void> {
  const url = postgresDirectUrl();
  if (url === "") return;
  const client = new pg.Client({
    connectionString: url,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false },
  });
  await client.connect();
  try {
    await client.query("set lock_timeout = '60s'");
    await client.query("select pg_advisory_lock(7272741)");
    await client.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const applied = new Set(
      (await client.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name),
    );
    const files = (await readdir(path.join(process.cwd(), "migrations")).catch(() => [])).filter((file) =>
      file.endsWith(".sql"),
    );
    files.sort();
    for (const file of files) {
      if (applied.has(file)) continue;
      const text = await readFile(path.join(process.cwd(), "migrations", file), "utf8");
      await client.query("begin");
      try {
        await client.query(text);
        await client.query("insert into schema_migrations (name) values ($1)", [file]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    await client.end();
  }
}

export async function sql<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (postgresUrl() !== "") {
    await ensurePostgres();
    const result = await getPool().query(text, params);
    return result.rows as T[];
  }
  const db = await localDb();
  const result = await db.query<T>(text, params);
  return result.rows;
}

class ShopRollback extends Error {}

function shopError(value: unknown): string | null {
  if (!value || typeof value !== "object" || !("error" in value)) return null;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== "string") return null;
  if (Object.keys(value).length !== 1) return null;
  return error;
}

export async function withTransaction<T>(fn: (query: Query) => Promise<T>): Promise<T> {
  if (postgresUrl() !== "") {
    await ensurePostgres();
    const client = await getPool().connect();
    try {
      await client.query("begin");
      const query: Query = async <Row extends Record<string, unknown>>(text: string, params: unknown[] = []) => {
        const result = await client.query(text, params);
        return result.rows as Row[];
      };
      const value = await fn(query);
      const problem = shopError(value);
      if (problem) {
        await client.query("rollback");
        return value;
      }
      await client.query("commit");
      return value;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  const db = await localDb();
  try {
    return await db.transaction(async (tx) => {
      const query: Query = async <Row extends Record<string, unknown>>(text: string, params: unknown[] = []) => {
        const result = await tx.query<Row>(text, params);
        return result.rows;
      };
      const value = await fn(query);
      const problem = shopError(value);
      if (problem) throw new ShopRollback(problem);
      return value;
    });
  } catch (error) {
    if (error instanceof ShopRollback) return { error: error.message } as T;
    throw error;
  }
}

async function localDb(): Promise<import("@electric-sql/pglite").PGlite> {
  if (process.env.VERCEL) {
    throw new Error("database is not configured");
  }
  local ??= startLocal().catch((error: unknown) => {
    local = undefined;
    throw error;
  });
  return local;
}

async function startLocal(): Promise<import("@electric-sql/pglite").PGlite> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = path.join(process.cwd(), ".data", "pglite");
  await mkdir(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.exec(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const applied = new Set(
    (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name),
  );
  const files = (await readdir(path.join(process.cwd(), "migrations")).catch(() => [])).filter((file) =>
    file.endsWith(".sql"),
  );
  files.sort();
  for (const file of files) {
    if (applied.has(file)) continue;
    const text = await readFile(path.join(process.cwd(), "migrations", file), "utf8");
    await db.transaction(async (tx) => {
      await tx.exec(text);
      await tx.query("insert into schema_migrations (name) values ($1)", [file]);
    });
  }
  return db;
}
