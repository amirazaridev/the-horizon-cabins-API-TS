// src/types/user.types.ts
import type { Prisma } from "../generated/prisma/client.js";
import type { UserRole } from "../generated/prisma/enums.js";

export type SafeUser = Prisma.UserGetPayload<{ omit: { password: true } }>;

export const adminUserSelect = {
  id: true,
  email: true,
  role: true,
  active: true,
  lastLoginAttempt: true,
  lockedUntil: true,
  createdAt: true,
  guest: {
    select: {
      id: true,
      fullName: true,
      phoneNumber: true,
      nationalId: true,
      dateOfBirth: true,
      gender: true,
    },
  },
} satisfies Prisma.UserSelect;

export type AdminUser = Prisma.UserGetPayload<{ select: typeof adminUserSelect }>;

export interface UserFilters {
  q?: string;
  active?: boolean;
  roles?: UserRole[];
}

export interface UserActor {
  id: number;
  role: UserRole;
}
