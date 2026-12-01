import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

let pool: pg.Pool | undefined;
let poolUrl = "";
let local: Promise<import("@electric-sql/pglite").PGlite> | undefined;

export type Query = <T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

export function postgresUrl(): string {
  return process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim() || "";
}

export function postgresDirectUrl(): string {
  return (
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.POSTGRES_URL_NON_POOLING?.trim() ||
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

export async function sql<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (postgresUrl() !== "") {
    const result = await getPool().query(text, params);
    return result.rows as T[];
  }
  const db = await localDb();
  const result = await db.query<T>(text, params);
  return result.rows;
}

export async function withTransaction<T>(fn: (query: Query) => Promise<T>): Promise<T> {
  if (postgresUrl() !== "") {
    const client = await getPool().connect();
    try {
      await client.query("begin");
      const query: Query = async <Row extends Record<string, unknown>>(text: string, params: unknown[] = []) => {
        const result = await client.query(text, params);
        return result.rows as Row[];
      };
      const value = await fn(query);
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
  return db.transaction(async (tx) => {
    const query: Query = async <Row extends Record<string, unknown>>(text: string, params: unknown[] = []) => {
      const result = await tx.query<Row>(text, params);
      return result.rows;
    };
    return fn(query);
  });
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
