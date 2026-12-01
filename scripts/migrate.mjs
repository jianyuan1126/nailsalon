import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

function readEnv(name) {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}
function readNamed(names) {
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
const pooled = readNamed(["DATABASE_URL", "POSTGRES_URL", "POSTGRES_PRISMA_URL"]);
const url = readNamed(["DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING"]) || pooled;
const files = (await readdir("migrations").catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();
if (url === "" || files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}
// The session lock needs a direct connection: the pooled URL would keep the
// lock after this script exits.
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
  const done = new Set((await client.query("select name from schema_migrations")).rows.map((r) => r.name));
  for (const file of files.filter((f) => !done.has(f))) {
    await client.query("begin");
    try {
      await client.query(await readFile(`migrations/${file}`, "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
      await client.query("commit");
      console.log(`migrate: applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
} finally {
  await client.end();
}
