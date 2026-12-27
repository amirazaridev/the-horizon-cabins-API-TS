import { BookingStatus } from "../generated/prisma/enums.js";

export interface BookingFilters {
  status?: BookingStatus;
  statuses?: BookingStatus[];
  cabinId?: number;
  cityId?: number;
  guestId?: number;
  guestUserId?: number;
  guestQuery?: string;
  startDateFrom?: Date;
  startDateTo?: Date;
}

export interface FindAllBookingsParams {
  skip: number;
  limit: number;
  filters: BookingFilters;
}

export interface BookedDatesQuery {
  from?: Date;
  to?: Date;
}
