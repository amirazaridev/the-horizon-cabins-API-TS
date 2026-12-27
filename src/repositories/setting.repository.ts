import { prisma, type PrismaTransactionClient } from "../config/database.js";
import { DEFAULT_SETTINGS } from "../constants/setting.constants.js";
import type { Setting } from "../generated/prisma/client.js";
import type { SettingsColumns } from "../types/setting.types.js";

type Db = typeof prisma | PrismaTransactionClient;

export const SETTINGS_ID = 1;

export async function findSettings(db: Db = prisma): Promise<Setting | null> {
  return db.setting.findUnique({ where: { id: SETTINGS_ID } });
}

export async function ensureSettings(db: Db = prisma): Promise<Setting> {
  return db.setting.upsert({
    where: { id: SETTINGS_ID },
    create: { id: SETTINGS_ID, ...DEFAULT_SETTINGS },
    update: {},
  });
}

export async function updateSettings(
  data: Partial<SettingsColumns>,
  db: Db = prisma,
): Promise<Setting> {
  return db.setting.update({ where: { id: SETTINGS_ID }, data });
}
