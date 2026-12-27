import { Prisma } from "../generated/prisma/client.js";

export type RegionWithCitiesCount = Prisma.RegionGetPayload<{
  include: { _count: { select: { cities: true } } };
}>;

export type CityWithRegion = Prisma.CityGetPayload<{
  include: { region: { select: { id: true; name: true; slug: true } } };
}>;

export type PopularCity = {
  id: number;
  name: string;
  imageUrl: string | null;
  regionId: number;
  region: { id: number; name: string; slug: string } | null;
  cabinsCount: number;
  bookingsCount: number;
};
