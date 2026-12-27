import { Prisma } from "../generated/prisma/client.js";
import type { CabinSort } from "../types/cabin.types.js";

export const CABIN_SORT_VALUES = [
  "price_asc",
  "price_desc",
  "newest",
  "most_booked",
  "rating_desc",
] as const satisfies readonly CabinSort[];

export function isPriceBasedSort(sort?: CabinSort): boolean {
  return sort === "price_asc" || sort === "price_desc";
}

export function isBookingCountSort(sort?: CabinSort): boolean {
  return sort === "most_booked";
}

export function needsRawSortPath(sort?: CabinSort): boolean {
  return isPriceBasedSort(sort) || isBookingCountSort(sort);
}

export function cabinOrderBy(sort?: CabinSort): Prisma.CabinOrderByWithRelationInput[] {
  switch (sort) {
    case "newest":
      return [{ createdAt: "desc" }, { id: "desc" }];
    case "rating_desc":
      return [{ rating: "desc" }, { id: "asc" }];
    default:
      return [{ id: "asc" }];
  }
}

export function cabinOrderBySql(sort?: CabinSort): Prisma.Sql {
  switch (sort) {
    case "price_asc":
      return Prisma.sql`ORDER BY "sortPrice" ASC NULLS LAST, c."id" ASC`;
    case "price_desc":
      return Prisma.sql`ORDER BY "sortPrice" DESC NULLS LAST, c."id" ASC`;
    case "most_booked":
      return Prisma.sql`ORDER BY "bookingCount" DESC NULLS LAST, c."id" ASC`;
    case "newest":
      return Prisma.sql`ORDER BY c."created_at" DESC, c."id" DESC`;
    case "rating_desc":
      return Prisma.sql`ORDER BY c."rating" DESC, c."id" ASC`;
    default:
      return Prisma.sql`ORDER BY c."id" ASC`;
  }
}
