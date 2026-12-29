import { prisma, type PrismaTransactionClient } from "../config/database.js";
import type { Guest, Prisma } from "../generated/prisma/client.js";

type Db = typeof prisma | PrismaTransactionClient;

export async function createGuest(
  data: Prisma.GuestUncheckedCreateInput,
  db: Db = prisma,
): Promise<Guest> {
  return await db.guest.create({ data });
}

export async function findGuestByUserId(userId: number) {
  return await prisma.guest.findUnique({
    where: { userId },
    omit: { createdAt: true, updatedAt: true },
  });
}

export async function updateGuestByUserId(
  userId: number,
  data: Prisma.GuestUpdateInput,
): Promise<Guest> {
  return await prisma.guest.update({
    where: { userId },
    data,
  });
}
