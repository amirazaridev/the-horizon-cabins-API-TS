import { prisma } from "../config/database.js";
import type { Prisma, VerificationCode } from "../generated/prisma/client.js";
import { OtpPurpose, OtpStatus } from "../generated/prisma/enums.js";

export type CreateVerificationCodeData = {
  email: string;
  purpose: OtpPurpose;
  codeHash: string;
  maxAttempts: number;
  expiresAt: Date;
};

export async function createVerificationCode(
  data: CreateVerificationCodeData,
): Promise<VerificationCode> {
  return prisma.verificationCode.create({ data });
}

export async function findActiveVerificationCode(
  email: string,
  purpose: OtpPurpose,
  now: Date,
): Promise<VerificationCode | null> {
  return prisma.verificationCode.findFirst({
    where: {
      email,
      purpose,
      status: OtpStatus.pending,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function findLatestVerificationCode(
  email: string,
  purpose: OtpPurpose,
): Promise<VerificationCode | null> {
  return prisma.verificationCode.findFirst({
    where: { email, purpose },
    orderBy: { createdAt: "desc" },
  });
}

export async function countVerificationCodesSince(
  email: string,
  purpose: OtpPurpose,
  since: Date,
): Promise<number> {
  return prisma.verificationCode.count({
    where: { email, purpose, createdAt: { gte: since } },
  });
}

export async function revokePendingVerificationCodes(
  email: string,
  purpose: OtpPurpose,
): Promise<number> {
  const result = await prisma.verificationCode.updateMany({
    where: { email, purpose, status: OtpStatus.pending },
    data: { status: OtpStatus.revoked },
  });
  return result.count;
}

export async function reserveVerificationAttempt(
  id: number,
  maxAttempts: number,
): Promise<{ attempts: number } | null> {
  // Atomic reservation before comparing the code: concurrent guesses cannot
  // read the same attempts count and all get checked.
  const rows = await prisma.$queryRaw<Array<{ attempts: number }>>`
    UPDATE "verification_codes"
    SET "attempts" = "attempts" + 1, "updated_at" = NOW()
    WHERE "id" = ${id}
      AND "status" = 'pending'
      AND "attempts" < ${maxAttempts}
    RETURNING "attempts"
  `;

  return rows[0] ?? null;
}

export async function consumeVerificationCode(
  id: number,
  verificationTokenHash: string,
  verificationExpiresAt: Date,
): Promise<VerificationCode> {
  return prisma.verificationCode.update({
    where: { id },
    data: {
      status: OtpStatus.consumed,
      consumedAt: new Date(),
      verificationTokenHash,
      verificationExpiresAt,
    },
  });
}

export async function findValidVerificationToken(
  tokenHash: string,
  purpose: OtpPurpose,
  now: Date,
): Promise<VerificationCode | null> {
  return prisma.verificationCode.findFirst({
    where: {
      verificationTokenHash: tokenHash,
      purpose,
      status: OtpStatus.consumed,
      verificationExpiresAt: { gt: now },
    },
  });
}

export async function revokeVerificationToken(id: number): Promise<void> {
  await prisma.verificationCode.update({
    where: { id },
    data: { verificationTokenHash: null, verificationExpiresAt: null },
  });
}

export async function revokeVerificationCode(id: number): Promise<void> {
  await prisma.verificationCode.updateMany({
    where: { id, status: OtpStatus.pending },
    data: { status: OtpStatus.revoked },
  });
}

export async function deleteExpiredVerificationCodes(before: Date): Promise<number> {
  const result = await prisma.verificationCode.deleteMany({
    where: {
      OR: [{ expiresAt: { lt: before } }, { createdAt: { lt: before } }],
    },
  });
  return result.count;
}

export type VerificationCodeRecord = VerificationCode;
export type VerificationCodeCreateInput = Prisma.VerificationCodeCreateInput;
