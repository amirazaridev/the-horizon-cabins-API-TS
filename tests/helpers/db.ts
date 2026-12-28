import { prisma } from "../../src/config/database.js";
import { resetSettingsCache } from "../../src/cache/setting.store.js";

const TRUNCATABLE_TABLES = [
  "booking_nights",
  "bookings",
  "guests",
  "price_rule_audits",
  "price_rules",
  "cabin_daily_prices",
  "users",
  "cabins",
  "cabin_categories",
  "categories",
  "cities",
  "regions",
  "settings",
  "verification_codes",
] as const;

export async function resetDatabase(): Promise<void> {
  const tableList = TRUNCATABLE_TABLES.map((t) => `"${t}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tableList} RESTART IDENTITY CASCADE`);
  resetSettingsCache();
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
