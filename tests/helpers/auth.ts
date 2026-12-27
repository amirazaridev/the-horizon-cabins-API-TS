import { signToken } from "../../src/utils/jwt.utils.js";
import type { UserRole } from "../../src/generated/prisma/enums.js";

export function tokenFor(user: { id: number; role: UserRole }): string {
  return signToken(user.id, user.role);
}

export function cookieFor(user: { id: number; role: UserRole }): string {
  return `jwt=${tokenFor(user)}`;
}

export function authCookieHeader(user: { id: number; role: UserRole }): [string, string] {
  return ["Cookie", cookieFor(user)];
}

export function bearerToken(user: { id: number; role: UserRole }): string {
  return `Bearer ${tokenFor(user)}`;
}
