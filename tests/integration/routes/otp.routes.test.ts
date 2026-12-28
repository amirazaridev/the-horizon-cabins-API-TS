import { describe, it, expect, beforeEach, afterAll, beforeAll, vi } from "vitest";
import request from "supertest";
import { useIntegrationDb, isIntegrationDbAvailable } from "../../helpers/integration.js";
import { resetDatabase } from "../../helpers/db.js";
import { createUser } from "../../helpers/factories.js";
import { getTestApp, API_BASE } from "../../helpers/app.js";
import { prisma } from "../../../src/config/database.js";
import { OTP_POLICY } from "../../../src/constants/otp.constants.js";
import { hashCode, hashToken } from "../../../src/utils/otp.utils.js";
import { ErrorCode } from "../../../src/constants/errorCodes.js";
import * as mailService from "../../../src/services/mail.service.js";

vi.mock("../../../src/services/mail.service.js", () => ({
  sendEmail: vi.fn(async () => ({ id: "test-message" })),
}));

const ctx = useIntegrationDb();
void ctx;
const app = getTestApp();

// OTP routes are mounted at /api/v1/otp (verify endpoint: POST /api/v1/otp/verify).
const REQUEST_PATH = `${API_BASE}/otp/request`;
const VERIFY_PATH = `${API_BASE}/otp/verify`;
const EMAIL = "otp.guest@test.local";
const CODE = "1234567890".slice(0, OTP_POLICY.length);
const WRONG_CODE = CODE === "000000" ? "111111" : "000000";

describe.skipIf(!isIntegrationDbAvailable())("POST /otp/verify (integration)", () => {
  let codeHash: string;

  beforeAll(async () => {
    codeHash = await hashCode(CODE);
  });

  beforeEach(async () => {
    await resetDatabase();
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await resetDatabase().catch(() => undefined);
  });

  // Seeds a verification code directly in the DB so these tests never touch SMTP/email.
  async function seedCode(
    overrides: Partial<{
      email: string;
      purpose: "signup" | "passwordReset" | "login";
      attempts: number;
      maxAttempts: number;
      expiresAt: Date;
    }> = {},
  ) {
    return prisma.verificationCode.create({
      data: {
        email: overrides.email ?? EMAIL,
        purpose: overrides.purpose ?? "signup",
        codeHash,
        maxAttempts: overrides.maxAttempts ?? OTP_POLICY.maxAttempts,
        attempts: overrides.attempts ?? 0,
        expiresAt: overrides.expiresAt ?? new Date(Date.now() + OTP_POLICY.ttlSeconds * 1000),
      },
    });
  }

  it("verifies a valid code, consumes it, and stores only the hash of the verification token", async () => {
    const record = await seedCode();

    const res = await request(app)
      .post(VERIFY_PATH)
      .send({ email: EMAIL, purpose: "signup", code: CODE });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.data.verificationToken).toMatch(/^[0-9a-f]{64}$/);
    expect(res.body.data.verificationTokenExpiresInSeconds).toBe(
      OTP_POLICY.verificationTokenTtlSeconds,
    );

    const token = res.body.data.verificationToken as string;
    const updated = await prisma.verificationCode.findUnique({ where: { id: record.id } });
    expect(updated?.status).toBe("consumed");
    expect(updated?.consumedAt).not.toBeNull();
    expect(updated?.verificationTokenHash).toBe(hashToken(token));
    expect(updated?.verificationTokenHash).not.toBe(token);
    expect(updated?.verificationExpiresAt).not.toBeNull();
    expect(updated!.verificationExpiresAt!.getTime()).toBeGreaterThan(Date.now());
  });

  it("rejects a wrong code with 400 OTP_INVALID and increments attempts", async () => {
    const record = await seedCode({ attempts: 1 });

    const res = await request(app)
      .post(VERIFY_PATH)
      .send({ email: EMAIL, purpose: "signup", code: WRONG_CODE });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ status: "fail", code: ErrorCode.OTP_INVALID });
    expect(res.body.message).toContain("attempt(s) remaining");

    const updated = await prisma.verificationCode.findUnique({ where: { id: record.id } });
    expect(updated?.attempts).toBe(2);
    expect(updated?.status).toBe("pending");
  });

  it("locks the code after max attempts (400 OTP_MAX_ATTEMPTS) and rejects further attempts", async () => {
    const record = await seedCode({ attempts: OTP_POLICY.maxAttempts - 1 });

    const res = await request(app)
      .post(VERIFY_PATH)
      .send({ email: EMAIL, purpose: "signup", code: WRONG_CODE });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ status: "fail", code: ErrorCode.OTP_MAX_ATTEMPTS });

    const locked = await prisma.verificationCode.findUnique({ where: { id: record.id } });
    expect(locked?.status).toBe("revoked");
    expect(locked?.attempts).toBe(OTP_POLICY.maxAttempts);

    // Even the correct code no longer works once the record is revoked.
    const retry = await request(app)
      .post(VERIFY_PATH)
      .send({ email: EMAIL, purpose: "signup", code: CODE });
    expect(retry.status).toBe(400);
    expect(retry.body).toMatchObject({ code: ErrorCode.OTP_EXPIRED });
  });

  it("allows at most maxAttempts parallel guesses without 500 errors", async () => {
    const record = await seedCode();

    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        request(app)
          .post(VERIFY_PATH)
          .send({ email: EMAIL, purpose: "signup", code: WRONG_CODE }),
      ),
    );

    expect(responses.every((res) => res.status === 400)).toBe(true);
    expect(
      responses.every((res) =>
        [ErrorCode.OTP_INVALID, ErrorCode.OTP_MAX_ATTEMPTS].includes(res.body.code),
      ),
    ).toBe(true);

    const updated = await prisma.verificationCode.findUnique({ where: { id: record.id } });
    expect(updated?.attempts).toBe(OTP_POLICY.maxAttempts);
    expect(updated?.status).toBe("revoked");

    const retry = await request(app)
      .post(VERIFY_PATH)
      .send({ email: EMAIL, purpose: "signup", code: CODE });
    expect(retry.status).toBe(400);
    expect(retry.body).toMatchObject({ code: ErrorCode.OTP_EXPIRED });
  });

  it("rejects an expired code with 400 OTP_EXPIRED and marks the record revoked", async () => {
    const record = await seedCode({ expiresAt: new Date(Date.now() - 60_000) });

    const res = await request(app)
      .post(VERIFY_PATH)
      .send({ email: EMAIL, purpose: "signup", code: CODE });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ status: "fail", code: ErrorCode.OTP_EXPIRED });

    const updated = await prisma.verificationCode.findUnique({ where: { id: record.id } });
    expect(updated?.status).toBe("revoked");
  });

  it("rejects when no code exists for the email/purpose (400 OTP_EXPIRED)", async () => {
    const res = await request(app)
      .post(VERIFY_PATH)
      .send({ email: EMAIL, purpose: "signup", code: CODE });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ status: "fail", code: ErrorCode.OTP_EXPIRED });
  });

  it("rejects a code with an invalid format with 400 VALIDATION_ERROR", async () => {
    await seedCode();

    const res = await request(app)
      .post(VERIFY_PATH)
      .send({ email: EMAIL, purpose: "signup", code: "abc" });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ status: "fail", code: ErrorCode.VALIDATION_ERROR });
  });

  describe("POST /otp/request (signup anti-enumeration)", () => {
    const REGISTERED_EMAIL = "registered.guest@test.local";
    const NEW_EMAIL = "new.guest@test.local";

    it("returns the same generic message for registered and new signup emails", async () => {
      await createUser({ role: "guest", email: REGISTERED_EMAIL, withGuest: true });

      const registeredRes = await request(app)
        .post(REQUEST_PATH)
        .send({ email: REGISTERED_EMAIL, purpose: "signup" });
      const newRes = await request(app)
        .post(REQUEST_PATH)
        .send({ email: NEW_EMAIL, purpose: "signup" });

      expect(registeredRes.status).toBe(200);
      expect(newRes.status).toBe(200);
      expect(registeredRes.body.message).toBe(newRes.body.message);
      expect(registeredRes.body.message).toBe(
        "If the address is eligible, a verification code has been sent.",
      );
      expect(registeredRes.body.data).toEqual(newRes.body.data);
      expect(registeredRes.body.data).toEqual({
        expiresInSeconds: OTP_POLICY.ttlSeconds,
        resendAfterSeconds: OTP_POLICY.resendCooldownSeconds,
      });

      // Only the new address actually receives an email.
      expect(mailService.sendEmail).toHaveBeenCalledTimes(1);
      expect(mailService.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({ to: NEW_EMAIL }),
      );

      const registeredRecord = await prisma.verificationCode.findFirst({
        where: { email: REGISTERED_EMAIL, purpose: "signup" },
        orderBy: { createdAt: "desc" },
      });
      expect(registeredRecord?.status).toBe("revoked");
    });

    it("applies the same resend cooldown to registered and new signup emails", async () => {
      await createUser({ role: "guest", email: REGISTERED_EMAIL, withGuest: true });

      const firstRegistered = await request(app)
        .post(REQUEST_PATH)
        .send({ email: REGISTERED_EMAIL, purpose: "signup" });
      const firstNew = await request(app)
        .post(REQUEST_PATH)
        .send({ email: NEW_EMAIL, purpose: "signup" });
      expect(firstRegistered.status).toBe(200);
      expect(firstNew.status).toBe(200);

      const secondRegistered = await request(app)
        .post(REQUEST_PATH)
        .send({ email: REGISTERED_EMAIL, purpose: "signup" });
      const secondNew = await request(app)
        .post(REQUEST_PATH)
        .send({ email: NEW_EMAIL, purpose: "signup" });

      expect(secondRegistered.status).toBe(429);
      expect(secondRegistered.body).toMatchObject({ code: ErrorCode.OTP_RESEND_TOO_SOON });
      expect(secondNew.status).toBe(429);
      expect(secondNew.body).toMatchObject({ code: ErrorCode.OTP_RESEND_TOO_SOON });
    });
  });
});
