import { config } from "dotenv";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Client } from "pg";
import { assertTestDatabase } from "./db-guard.js";

export const DB_STATUS_FILE = resolve(process.cwd(), "tests/setup/.db-available");

export default async function globalSetup(): Promise<void> {
  config({ path: resolve(process.cwd(), ".env.test"), quiet: true });
  process.env.NODE_ENV = "test";

  const databaseUrl = process.env.DATABASE_URL;
  assertTestDatabase(databaseUrl);

  const client = new Client({ connectionString: databaseUrl });
  try {
    await client.connect();
    await client.query("SELECT 1");
  } catch (error) {
    if (process.env.CI) throw error;
    process.env.TEST_DB_AVAILABLE = "false";
    writeFileSync(DB_STATUS_FILE, "false", "utf8");
    console.warn(
      `\n[tests] ⚠️  Test database is not reachable — integration tests will be SKIPPED.\n` +
        `        Reason: ${(error as Error).message}\n` +
        `        Provision it with: npm run test:db:setup   (see README)\n`,
    );
    await client.end().catch(() => undefined);
    return;
  }

  await client.end();
  process.env.TEST_DB_AVAILABLE = "true";
  writeFileSync(DB_STATUS_FILE, "true", "utf8");

  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: databaseUrl },
    shell: process.platform === "win32",
  });
}
