import type { BookingStatus, UserRole } from "../generated/prisma/client.js";
import { VALID_STATUS_TRANSITIONS } from "../constants/booking.constants.js";
import { ADMIN_ROLES } from "../constants/role.constants.js";

export function isValidStatusTransition(current: BookingStatus, target: BookingStatus): boolean {
  return VALID_STATUS_TRANSITIONS[current]?.includes(target) ?? false;
}

export function hasFullBookingAccess(role: UserRole): boolean {
  return ADMIN_ROLES.includes(role);
}
