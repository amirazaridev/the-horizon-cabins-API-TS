import { existsSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, afterAll, describe, onTestFinished } from "vitest";
import { prisma } from "../../src/config/database.js";
import { resetDatabase, disconnectDatabase } from "./db.js";

const DB_STATUS_FILE = resolve(process.cwd(), "tests/setup/.db-available");

export function isIntegrationDbAvailable(): boolean {
  try {
    if (!existsSync(DB_STATUS_FILE)) {
      return false;
    }
    return readFileSync(DB_STATUS_FILE, "utf8").trim() === "true";
  } catch {
    return false;
  }
}

export interface IntegrationHooks {
  db: typeof prisma;
  available: boolean;
}

export function useIntegrationDb(): IntegrationHooks {
  const available = isIntegrationDbAvailable();

  beforeAll(async () => {
    if (available) await resetDatabase();
  });

  afterAll(async () => {
    if (available) await disconnectDatabase().catch(() => undefined);
  });

  return { db: prisma, available };
}

export function clearDbStatusFile(): void {
  rmSync(DB_STATUS_FILE, { force: true });
}

export { describe, onTestFinished };
