import { randomInt, randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import env from "../config/env.js";

export function generateNumericCode(length: number): string {
  let code = "";
  for (let i = 0; i < length; i += 1) {
    code += randomInt(0, 10).toString();
  }
  return code;
}

export function generateVerificationToken(): string {
  return randomBytes(32).toString("hex");
}

export async function hashCode(code: string): Promise<string> {
  return bcrypt.hash(code, env.BCRYPT_SALT_ROUNDS);
}

export async function compareCode(code: string, hash: string): Promise<boolean> {
  return bcrypt.compare(code, hash);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
