import { config } from "dotenv";
import { resolve } from "node:path";
import { assertTestDatabase, parseDatabaseName } from "./db-guard.js";

config({ path: resolve(process.cwd(), ".env.test"), quiet: true });
process.env.NODE_ENV = "test";

export const TEST_DB_NAME = parseDatabaseName(process.env.DATABASE_URL);

assertTestDatabase(process.env.DATABASE_URL);
