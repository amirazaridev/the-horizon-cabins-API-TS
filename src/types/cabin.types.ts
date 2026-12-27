import { Prisma } from "../generated/prisma/client.js";

export type CabinWithCity = Prisma.CabinGetPayload<{
  omit: { cityId: true };
  include: { city: { select: { id: true; name: true } } };
}>;

export interface PriceRange {
  min: number;
  max: number;
}

export type CabinSort = "price_asc" | "price_desc" | "newest" | "most_booked" | "rating_desc";

export interface CabinFilters {
  guests?: number;
  bedrooms?: number;
  amenities?: string[];
  price?: PriceRange;
  totalPrice?: PriceRange;
  cityId?: number;
  regionId?: number;
  startDate?: Date;
  endDate?: Date;
  sort?: CabinSort;
}

export type CabinPricing =
  | { mode: "stay"; nights: number; totalPrice: number; avgNightlyPrice: number }
  | { mode: "startingFrom"; startingPrice: number | null; windowDays: number };

export type CabinWithPricing = CabinWithCity & { pricing: CabinPricing };

export type LastMinuteCabin = CabinWithCity & {
  finalPrice: number;
  originalPrice: number;
  discountPercent: number;
  expiresAt: string;
};
