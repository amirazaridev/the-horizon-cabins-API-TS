import { prisma, type PrismaTransactionClient } from "../config/database.js";
import { Prisma, User } from "../generated/prisma/client.js";
import type { UserRole } from "../generated/prisma/enums.js";
import { adminUserSelect, type AdminUser, type UserFilters } from "../types/user.types.js";
import type { SafeUser } from "../types/user.types.js";

export interface LoginAttemptReservation {
  allowed: boolean;
  attempts: number;
  lockedUntil: Date | null;
}

type Db = typeof prisma | PrismaTransactionClient;

export async function reserveLoginAttempt(
  userId: number,
  maxAttempts: number,
  lockDurationMs: number,
): Promise<LoginAttemptReservation> {
  const now = new Date();
  const lockUntil = new Date(now.getTime() + lockDurationMs);

  // Single atomic UPDATE: resets an expired lock, reserves one attempt only
  // while under the limit, and sets the lock when the limit is reached.
  const rows = await prisma.$queryRaw<Array<{ loginAttempts: number; lockedUntil: Date | null }>>`
    UPDATE "users"
    SET
      "login_attempts" = CASE
        WHEN "locked_until" IS NOT NULL AND "locked_until" <= ${now} THEN 1
        ELSE "login_attempts" + 1
      END,
      "last_login_attempt" = ${now},
      "locked_until" = CASE
        WHEN "locked_until" IS NOT NULL AND "locked_until" <= ${now} THEN NULL
        WHEN "login_attempts" + 1 >= ${maxAttempts} THEN CAST(${lockUntil} AS TIMESTAMPTZ)
        ELSE "locked_until"
      END
    WHERE "id" = ${userId}
      AND (
        ("locked_until" IS NOT NULL AND "locked_until" <= ${now})
        OR ("locked_until" IS NULL AND "login_attempts" < ${maxAttempts})
      )
    RETURNING "login_attempts" AS "loginAttempts", "locked_until" AS "lockedUntil"
  `;

  const row = rows[0];
  if (!row) {
    return { allowed: false, attempts: 0, lockedUntil: null };
  }

  return { allowed: true, attempts: row.loginAttempts, lockedUntil: row.lockedUntil };
}

export async function resetLoginAttempts(userId: number): Promise<SafeUser> {
  return await prisma.user.update({
    where: { id: userId },
    data: {
      loginAttempts: 0,
      lastLoginAttempt: null,
      lockedUntil: null,
    },
  });
}

export async function findUserByEmail(email: string): Promise<User | null> {
  return prisma.user.findUnique({
    where: { email },
    omit: { password: false },
  });
}

export async function findUserById(id: number): Promise<SafeUser | null> {
  return prisma.user.findUnique({ where: { id } });
}

export async function createUser(
  data: Prisma.UserCreateInput,
  db: Db = prisma,
): Promise<SafeUser> {
  return db.user.create({ data });
}

function buildUserWhereClause(filters: UserFilters): Prisma.UserWhereInput {
  const roles = filters.roles && filters.roles.length > 0 ? filters.roles : (["guest"] as const);

  const where: Prisma.UserWhereInput = { role: { in: [...roles] } };

  if (filters.active !== undefined) where.active = filters.active;

  if (filters.q) {
    where.OR = [
      { email: { contains: filters.q, mode: "insensitive" } },
      { guest: { is: { fullName: { contains: filters.q, mode: "insensitive" } } } },
      { guest: { is: { phoneNumber: { contains: filters.q } } } },
    ];
  }

  return where;
}

export async function findManyUsers({
  skip,
  limit,
  filters,
}: {
  skip: number;
  limit: number;
  filters: UserFilters;
}): Promise<{ data: AdminUser[]; total: number }> {
  const where = buildUserWhereClause(filters);

  const [data, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: adminUserSelect,
    }),
    prisma.user.count({ where }),
  ]);

  return { data, total };
}

export async function findManagedUserById(id: number): Promise<AdminUser | null> {
  return prisma.user.findFirst({
    where: { id },
    select: adminUserSelect,
  });
}

export async function countOwners(): Promise<number> {
  return prisma.user.count({ where: { role: "owner" } });
}

export async function countUserDependencies(
  id: number,
): Promise<{ bookings: number; priceRules: number }> {
  const [bookings, priceRules] = await Promise.all([
    prisma.booking.count({ where: { guest: { userId: id } } }),
    prisma.priceRule.count({ where: { OR: [{ createdById: id }, { updatedById: id }] } }),
  ]);

  return { bookings, priceRules };
}

export async function updateUserStatus(id: number, active: boolean): Promise<AdminUser> {
  return prisma.user.update({
    where: { id },
    data: { active },
    select: adminUserSelect,
  });
}

export async function updateUserRole(id: number, role: UserRole): Promise<AdminUser> {
  return prisma.user.update({
    where: { id },
    data: { role },
    select: adminUserSelect,
  });
}

export async function deleteUserById(id: number): Promise<void> {
  await prisma.user.delete({ where: { id } });
}
