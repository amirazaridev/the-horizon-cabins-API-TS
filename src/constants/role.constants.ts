import type { UserRole } from "../generated/prisma/enums.js";

export const ADMIN_ROLES: readonly UserRole[] = ["admin", "owner"];

export const OWNER_ROLES: readonly UserRole[] = ["owner"];
