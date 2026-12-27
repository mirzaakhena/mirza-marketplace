import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { TestContext } from "node:test";
import { Pool } from "pg";

const migrations = new URL("../src/migration/", import.meta.url);

/** A schema of its own for one test, with every migration applied in the order of the file names, and dropped when the test ends. */
export async function migratedDatabase(t: TestContext): Promise<{ pool: Pool }> {
  const connectionString = process.env["TEST_DATABASE_URL"];
  if (connectionString === undefined) throw new Error("TEST_DATABASE_URL is not set: these tests need a Postgres");
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  const pool = new Pool({ connectionString, options: `-c search_path=${schema}` });
  t.after(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await pool.end();
  });
  await pool.query(`CREATE SCHEMA ${schema}`);
  for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort()) await pool.query(readFileSync(new URL(file, migrations), "utf8"));
  return { pool };
}
