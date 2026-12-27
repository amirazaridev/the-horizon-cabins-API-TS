import type { Setting } from "../generated/prisma/client.js";

export type SettingsColumns = Omit<Setting, "id" | "createdAt" | "updatedAt">;

export interface AppSettings extends SettingsColumns {
  priceCalendarHorizonDays: number;
  bookedDatesMaxRangeDays: number;
}
