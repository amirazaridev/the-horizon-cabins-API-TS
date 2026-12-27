import { config } from "dotenv";
import { resolve } from "node:path";
import { Client } from "pg";
import { parseDatabaseName } from "./db-guard.js";

async function main(): Promise<void> {
  config({ path: resolve(process.cwd(), ".env.test"), quiet: true });

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set in .env.test");
  }

  const dbName = parseDatabaseName(databaseUrl);
  if (!dbName || !/test/i.test(dbName)) {
    throw new Error(
      `Refusing to create database "${dbName}": the test database name must contain "test".`,
    );
  }

  const adminUrl = new URL(databaseUrl);
  adminUrl.pathname = "/postgres";

  const client = new Client({ connectionString: adminUrl.toString() });
  await client.connect();

  const existing = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
  if (existing.rowCount === 0) {
    await client.query(`CREATE DATABASE "${dbName}"`);
    console.warn(`[test-db] Created database "${dbName}".`);
  } else {
    console.warn(`[test-db] Database "${dbName}" already exists.`);
  }

  await client.end();

  console.warn(
    `[test-db] Done. Migrations are applied automatically by the integration global setup\n` +
      `         (prisma migrate deploy), or run manually:\n` +
      `         DATABASE_URL="${databaseUrl}" npx prisma migrate deploy`,
  );
}

main().catch((error) => {
  console.error("[test-db] Failed:", (error as Error).message);
  throw error;
});
