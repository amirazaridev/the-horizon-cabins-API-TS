import type { BookingStatus } from "../generated/prisma/enums.js";
import type { PaymentStatus } from "../types/dashboard.types.js";

export const DASHBOARD_ACTIVE_STATUSES: readonly BookingStatus[] = [
  "pending",
  "confirmed",
  "checkedIn",
];

export const PAYMENT_STATUS_BOOKING_STATUSES: Record<PaymentStatus, readonly BookingStatus[]> = {
  paid: ["confirmed", "checkedIn", "checkedOut"],
  unpaid: ["pending", "cancelled"],
};

export const FORWARD_HORIZON_DAYS = 90;

export const MAX_DASHBOARD_RANGE_DAYS = 1095;
