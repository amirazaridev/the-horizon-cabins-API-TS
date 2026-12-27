import { BookingStatus, UserRole } from "../generated/prisma/enums.js";

export const TIMEZONE = "Asia/Tehran" as const;

export const BOOKING_ADMIN_ROLES: readonly UserRole[] = ["admin", "owner"];

export const BOOKING_EXPIRATION_CRON = "*/1 * * * *";

export const VALID_STATUS_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending: ["cancelled"],
  confirmed: ["checkedIn", "cancelled"],
  checkedIn: ["checkedOut"],
  checkedOut: [],
  cancelled: [],
};

export const OCCUPYING_STATUSES: BookingStatus[] = ["confirmed", "checkedIn"];

export const RANKING_STATUSES: BookingStatus[] = ["confirmed", "checkedIn", "checkedOut"];

export const BOOKING_STATUS_DB: Record<BookingStatus, string> = {
  pending: "pending",
  confirmed: "confirmed",
  cancelled: "cancelled",
  checkedIn: "checked_in",
  checkedOut: "checked_out",
};

export const RANKING_STATUS_SQL_LIST = RANKING_STATUSES.map(
  (status) => `'${BOOKING_STATUS_DB[status]}'`,
).join(", ");
