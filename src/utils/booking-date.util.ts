import { isAfter, isBefore } from "date-fns";
import { AppError } from "./AppError.js";
import { ErrorCode } from "../constants/errorCodes.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { TIMEZONE } from "../constants/booking.constants.js";
import { addDaysUtc, nightsBetween, todayInTimezone } from "./date.util.js";
import type { AppSettings } from "../types/setting.types.js";

export interface StayRange {
  startDate: Date;
  endDate: Date;
}

export interface ValidatedStayRange extends StayRange {
  numNights: number;
  today: Date;
}

export function validateStayRange(
  range: StayRange,
  settings: AppSettings,
  now: Date = new Date(),
): ValidatedStayRange {
  const today = todayInTimezone(TIMEZONE, now);

  if (isBefore(range.startDate, today)) {
    throw new AppError(
      "Start date cannot be in the past",
      HTTP_STATUS.BAD_REQUEST,
      ErrorCode.BOOKING_INVALID_DATE_RANGE,
    );
  }

  if (isAfter(range.startDate, addDaysUtc(today, settings.maxAdvanceBookingDays))) {
    throw new AppError(
      `Start date cannot be more than ${settings.maxAdvanceBookingDays} days in the future`,
      HTTP_STATUS.BAD_REQUEST,
      ErrorCode.BOOKING_INVALID_DATE_RANGE,
      true,
      { maxAdvanceBookingDays: settings.maxAdvanceBookingDays },
    );
  }

  if (!isAfter(range.endDate, range.startDate)) {
    throw new AppError(
      "End date must be after start date",
      HTTP_STATUS.BAD_REQUEST,
      ErrorCode.BOOKING_INVALID_DATE_RANGE,
    );
  }

  if (isAfter(range.endDate, addDaysUtc(today, settings.maxAdvanceBookingDays))) {
    throw new AppError(
      `End date cannot be more than ${settings.maxAdvanceBookingDays} days in the future`,
      HTTP_STATUS.BAD_REQUEST,
      ErrorCode.BOOKING_INVALID_DATE_RANGE,
      true,
      { maxAdvanceBookingDays: settings.maxAdvanceBookingDays },
    );
  }

  const numNights = nightsBetween(range.startDate, range.endDate);

  if (numNights < settings.minBookingLength || numNights > settings.maxBookingLength) {
    throw new AppError(
      `Booking must be between ${settings.minBookingLength} and ${settings.maxBookingLength} nights`,
      HTTP_STATUS.BAD_REQUEST,
      ErrorCode.BOOKING_INVALID_DATE_RANGE,
      true,
      { minNights: settings.minBookingLength, maxNights: settings.maxBookingLength },
    );
  }

  return { startDate: range.startDate, endDate: range.endDate, numNights, today };
}
