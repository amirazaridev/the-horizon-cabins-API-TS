import { Prisma } from "../generated/prisma/client.js";
import { AppError } from "../utils/AppError.js";
import { ErrorCode } from "../constants/errorCodes.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { prisma, type PrismaTransactionClient } from "../config/database.js";
import logger from "../config/logger.js";
import * as settingRepository from "../repositories/setting.repository.js";
import * as cabinRepository from "../repositories/cabin.repository.js";
import * as priceRuleRepository from "../repositories/price-rule.repository.js";
import * as bookingRepository from "../repositories/booking.repository.js";
import { applySettingsRow, currentSettings, refreshSettings } from "../cache/setting.store.js";
import { PRICING_AFFECTING_SETTINGS, SETTINGS_FIELDS } from "../constants/setting.constants.js";
import { assertConsistent, type UpdateSettingsInput } from "../validations/setting.validation.js";
import { rebuildAllCabinPriceCalendars } from "./price-calendar.service.js";
import { withSerializableRetry } from "../utils/transaction.util.js";
import { pickSettingsColumns } from "../utils/settings.util.js";
import { todayInTimezone } from "../utils/date.util.js";
import { TIMEZONE } from "../constants/booking.constants.js";
import type { AppSettings, SettingsColumns } from "../types/setting.types.js";

export interface SettingsUpdateResult {
  settings: Readonly<AppSettings>;
  calendarRowsRebuilt?: number;
  calendarRebuild?: { status: "failed" };
}

export async function getSettings(): Promise<Readonly<AppSettings>> {
  return refreshSettings();
}

export interface PublicSettings {
  minBookingLength: number;
  maxBookingLength: number;
  maxGuests: number;
  maxAdvanceBookingDays: number;
  paymentDeadlineMinutes: number;
  priceCalendarHorizonDays: number;
}

export function getPublicSettings(): PublicSettings {
  const settings = currentSettings();
  return {
    minBookingLength: settings.minBookingLength,
    maxBookingLength: settings.maxBookingLength,
    maxGuests: settings.maxGuests,
    maxAdvanceBookingDays: settings.maxAdvanceBookingDays,
    paymentDeadlineMinutes: settings.paymentDeadlineMinutes,
    priceCalendarHorizonDays: settings.priceCalendarHorizonDays,
  };
}

function computeChanges(
  input: UpdateSettingsInput,
  current: SettingsColumns,
): Partial<SettingsColumns> {
  const changes: Partial<SettingsColumns> = {};
  for (const field of SETTINGS_FIELDS) {
    const next = input[field];
    if (next !== undefined && next !== current[field]) {
      changes[field] = next;
    }
  }
  return changes;
}

interface OffenderCounts {
  cabinsOutsidePriceRange?: number;
  discountRulesAboveCap?: number;
  surchargeRulesAboveCap?: number;
  upcomingBookingsAboveMaxGuests?: number;
}

async function collectExistingDataOffenders(
  changes: Partial<SettingsColumns>,
  merged: SettingsColumns,
  tx: PrismaTransactionClient,
): Promise<OffenderCounts> {
  const offenders: OffenderCounts = {};

  if (changes.minRegularPrice !== undefined || changes.maxRegularPrice !== undefined) {
    const count = await cabinRepository.countCabinsOutsidePriceRange(
      merged.minRegularPrice,
      merged.maxRegularPrice,
      tx,
    );
    if (count > 0) offenders.cabinsOutsidePriceRange = count;
  }

  if (changes.maxTotalDiscountPercent !== undefined) {
    const count = await priceRuleRepository.countActiveRulesAbovePercent(
      "discount",
      merged.maxTotalDiscountPercent,
      tx,
    );
    if (count > 0) offenders.discountRulesAboveCap = count;
  }

  if (changes.maxTotalSurchargePercent !== undefined) {
    const count = await priceRuleRepository.countActiveRulesAbovePercent(
      "surcharge",
      merged.maxTotalSurchargePercent,
      tx,
    );
    if (count > 0) offenders.surchargeRulesAboveCap = count;
  }

  if (changes.maxGuests !== undefined) {
    const count = await bookingRepository.countUpcomingBookingsAboveGuests(
      merged.maxGuests,
      todayInTimezone(TIMEZONE),
      tx,
    );
    if (count > 0) offenders.upcomingBookingsAboveMaxGuests = count;
  }

  return offenders;
}

let rebuildChain: Promise<unknown> = Promise.resolve();

function scheduleCalendarRebuild(): Promise<number> {
  const run = rebuildChain.then(() => rebuildAllCabinPriceCalendars());
  rebuildChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function updateSettings(input: UpdateSettingsInput): Promise<SettingsUpdateResult> {
  const outcome = await withSerializableRetry(
    () =>
      prisma.$transaction(
        async (tx) => {
          const row = await settingRepository.ensureSettings(tx);
          const current = pickSettingsColumns(row);
          const changes = computeChanges(input, current);

          if (Object.keys(changes).length === 0) {
            return { saved: row, changes, changed: false };
          }

          const merged: SettingsColumns = { ...current, ...changes };
          assertConsistent(merged);

          const offenders = await collectExistingDataOffenders(changes, merged, tx);
          if (Object.keys(offenders).length > 0) {
            throw new AppError(
              "The new settings would invalidate existing data",
              HTTP_STATUS.CONFLICT,
              ErrorCode.SETTINGS_INVALID,
              true,
              { offenders },
            );
          }

          const saved = await settingRepository.updateSettings(changes, tx);
          return { saved, changes, changed: true };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      ),
    3,
  );

  const settings = applySettingsRow(outcome.saved);
  if (!outcome.changed) return { settings };

  const pricingAffectingChanged = PRICING_AFFECTING_SETTINGS.some(
    (field) => field in outcome.changes,
  );
  if (!pricingAffectingChanged) return { settings };

  try {
    const calendarRowsRebuilt = await scheduleCalendarRebuild();
    return { settings, calendarRowsRebuilt };
  } catch (error) {
    logger.error("Settings saved but price calendar rebuild failed", {
      error,
      changedFields: Object.keys(outcome.changes),
    });
    return { settings, calendarRebuild: { status: "failed" } };
  }
}
