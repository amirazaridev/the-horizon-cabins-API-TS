import { prisma } from "../../src/config/database.js";

let cached: boolean | null = null;

export async function isDatabaseReachable(): Promise<boolean> {
  if (cached !== null) return cached;
  try {
    await prisma.$queryRaw`SELECT 1`;
    cached = true;
  } catch {
    cached = false;
  }
  return cached;
}

export function resetDatabaseReachabilityCache(): void {
  cached = null;
}
