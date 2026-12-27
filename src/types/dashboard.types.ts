import type { BookingStatus } from "../generated/prisma/enums.js";

export type CompareMode = "prev-period" | "prev-year" | "none";

export type PaymentStatus = "paid" | "unpaid";

export interface DateRange {
  from: Date;
  to: Date;
}

export interface DashboardFilters {
  cityIds: number[];
  cabinIds: number[];
  statuses?: BookingStatus[];
}

export interface DashboardSnapshotQuery {
  from: Date;
  to: Date;
  compare: CompareMode;
  cityIds?: number[];
  cabinIds?: number[];
  statuses?: BookingStatus[];
  paymentStatuses?: PaymentStatus[];
}
