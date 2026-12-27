import * as settingRepository from "../repositories/setting.repository.js";
import { DEFAULT_SETTINGS } from "../constants/setting.constants.js";
import { pickSettingsColumns } from "../utils/settings.util.js";
import type { AppSettings, SettingsColumns } from "../types/setting.types.js";
import type { PricingLimits } from "../types/pricing.types.js";
import type { Setting } from "../generated/prisma/client.js";

export function deriveSettings(columns: SettingsColumns): Readonly<AppSettings> {
  return Object.freeze({
    ...columns,
    priceCalendarHorizonDays: columns.maxAdvanceBookingDays,
    bookedDatesMaxRangeDays: columns.maxAdvanceBookingDays + 1,
  });
}

export function toPricingLimits(settings: AppSettings): Readonly<PricingLimits> {
  return Object.freeze({
    maxDiscountsPerNight: settings.maxDiscountsPerNight,
    maxSurchargesPerNight: settings.maxSurchargesPerNight,
    maxTotalDiscountPercent: settings.maxTotalDiscountPercent,
    maxTotalSurchargePercent: settings.maxTotalSurchargePercent,
    maxNightlyPrice: settings.maxNightlyPrice,
    minRegularPrice: settings.minRegularPrice,
    maxRegularPrice: settings.maxRegularPrice,
    priceCalendarHorizonDays: settings.priceCalendarHorizonDays,
    startingPriceWindowDays: settings.startingPriceWindowDays,
    priceRuleMaxFutureDays: settings.priceRuleMaxFutureDays,
  });
}

interface CacheState {
  settings: Readonly<AppSettings>;
  pricingLimits: Readonly<PricingLimits>;
  rowUpdatedAt: Date | null;
}

function buildState(columns: SettingsColumns, rowUpdatedAt: Date | null): CacheState {
  const settings = deriveSettings(columns);
  return { settings, pricingLimits: toPricingLimits(settings), rowUpdatedAt };
}

let state: CacheState = buildState(DEFAULT_SETTINGS, null);

export function currentSettings(): Readonly<AppSettings> {
  return state.settings;
}

export function getPricingLimits(): Readonly<PricingLimits> {
  return state.pricingLimits;
}

export function applySettingsRow(row: Setting): Readonly<AppSettings> {
  if (state.rowUpdatedAt === null || row.updatedAt.getTime() >= state.rowUpdatedAt.getTime()) {
    state = buildState(pickSettingsColumns(row), row.updatedAt);
  }
  return state.settings;
}

export function resetSettingsCache(): void {
  state = buildState(DEFAULT_SETTINGS, null);
}

export async function refreshSettings(): Promise<Readonly<AppSettings>> {
  return applySettingsRow(await settingRepository.ensureSettings());
}
