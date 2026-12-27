import { deriveMaxRegularPrice } from "../utils/price-limits.util.js";
import type { SettingsColumns } from "../types/setting.types.js";

export const INT4_MAX = 2_147_483_647;

const DEFAULT_MAX_NIGHTLY_PRICE = 70_000_000;
const DEFAULT_MAX_TOTAL_SURCHARGE_PERCENT = 100;

export const DEFAULT_SETTINGS: Readonly<SettingsColumns> = Object.freeze({
  // Booking
  minBookingLength: 1,
  maxBookingLength: 30,
  maxGuests: 10,
  maxAdvanceBookingDays: 120,
  maxPendingBookingsPerGuest: 3,
  paymentDeadlineMinutes: 30,

  // Pricing
  maxDiscountsPerNight: 2,
  maxSurchargesPerNight: 2,
  maxTotalDiscountPercent: 50,
  maxTotalSurchargePercent: DEFAULT_MAX_TOTAL_SURCHARGE_PERCENT,
  maxNightlyPrice: DEFAULT_MAX_NIGHTLY_PRICE,
  minRegularPrice: 1_000_000,
  maxRegularPrice: deriveMaxRegularPrice(
    DEFAULT_MAX_NIGHTLY_PRICE,
    DEFAULT_MAX_TOTAL_SURCHARGE_PERCENT,
  ),
  startingPriceWindowDays: 30,
  priceRuleMaxFutureDays: 365,
});

export const SETTINGS_FIELDS = Object.keys(DEFAULT_SETTINGS) as (keyof SettingsColumns)[];

export const PRICING_AFFECTING_SETTINGS = [
  "maxAdvanceBookingDays",
  "maxDiscountsPerNight",
  "maxSurchargesPerNight",
  "maxTotalDiscountPercent",
  "maxTotalSurchargePercent",
] as const satisfies readonly (keyof SettingsColumns)[];
