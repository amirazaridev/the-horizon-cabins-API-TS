import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import * as otpService from "../../../src/services/otp.service.js";
import * as otpRepository from "../../../src/repositories/otp.repository.js";
import * as userRepository from "../../../src/repositories/user.repository.js";
import * as mailService from "../../../src/services/mail.service.js";
import { OTP_POLICY } from "../../../src/constants/otp.constants.js";
import { compareCode, hashCode, hashToken } from "../../../src/utils/otp.utils.js";
import { ErrorCode } from "../../../src/constants/errorCodes.js";
import { HTTP_STATUS } from "../../../src/constants/httpStatus.js";

vi.mock("../../../src/repositories/otp.repository.js");
vi.mock("../../../src/repositories/user.repository.js");
vi.mock("../../../src/services/mail.service.js");
vi.mock("../../../src/utils/otp.utils.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../src/utils/otp.utils.js")>();
  const length = Number(process.env.OTP_LENGTH ?? 6);
  return {
    ...actual,
    generateNumericCode: vi.fn(() => "1234567890".slice(0, length)),
  };
});

const EMAIL = "guest@test.local";
const TEST_CODE = "1234567890".slice(0, OTP_POLICY.length);
const WRONG_CODE = TEST_CODE === "000000" ? "111111" : "000000";

let testCodeHash: string;

type FakeCodeRecord = {
  id: number;
  email: string;
  purpose: "signup" | "passwordReset" | "login";
  codeHash: string;
  status: "pending" | "consumed" | "revoked";
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  verificationTokenHash: string | null;
  verificationExpiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

function makeRecord(overrides: Partial<FakeCodeRecord> = {}): FakeCodeRecord {
  const now = new Date();
  return {
    id: 1,
    email: EMAIL,
    purpose: "signup",
    codeHash: testCodeHash,
    status: "pending",
    attempts: 0,
    maxAttempts: OTP_POLICY.maxAttempts,
    expiresAt: new Date(now.getTime() + OTP_POLICY.ttlSeconds * 1000),
    consumedAt: null,
    verificationTokenHash: null,
    verificationExpiresAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("otp.service — requestOtp", () => {
  beforeAll(async () => {
    testCodeHash = await hashCode(TEST_CODE);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(otpRepository.countVerificationCodesSince).mockResolvedValue(0);
    vi.mocked(otpRepository.findLatestVerificationCode).mockResolvedValue(null);
    vi.mocked(otpRepository.revokePendingVerificationCodes).mockResolvedValue(0);
    vi.mocked(otpRepository.createVerificationCode).mockImplementation(
      async (data) => makeRecord({ ...data }) as never,
    );
    vi.mocked(otpRepository.revokeVerificationCode).mockResolvedValue(undefined);
    vi.mocked(userRepository.findUserByEmail).mockResolvedValue(null);
    vi.mocked(mailService.sendEmail).mockResolvedValue({ id: "message-1" });
  });

  it("stores a bcrypt hash of the code (not the plain code) and emails the plain code", async () => {
    const before = Date.now();
    const result = await otpService.requestOtp(EMAIL, "signup");
    const after = Date.now();

    expect(result).toEqual({
      expiresInSeconds: OTP_POLICY.ttlSeconds,
      resendAfterSeconds: OTP_POLICY.resendCooldownSeconds,
    });

    expect(otpRepository.revokePendingVerificationCodes).toHaveBeenCalledWith(EMAIL, "signup");
    expect(otpRepository.createVerificationCode).toHaveBeenCalledTimes(1);

    const data = vi.mocked(otpRepository.createVerificationCode).mock.calls[0][0];
    expect(data).toMatchObject({
      email: EMAIL,
      purpose: "signup",
      maxAttempts: OTP_POLICY.maxAttempts,
    });
    expect(data.codeHash).not.toBe(TEST_CODE);
    expect(data.codeHash).not.toContain(TEST_CODE);
    expect(await compareCode(TEST_CODE, data.codeHash)).toBe(true);
    expect(await compareCode(WRONG_CODE, data.codeHash)).toBe(false);

    expect(data.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + OTP_POLICY.ttlSeconds * 1000,
    );
    expect(data.expiresAt.getTime()).toBeLessThanOrEqual(after + OTP_POLICY.ttlSeconds * 1000);

    expect(mailService.sendEmail).toHaveBeenCalledTimes(1);
    expect(mailService.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: EMAIL, subject: expect.any(String), html: expect.any(String) }),
    );
  });

  it("enforces the send cap per rate-limit window (429 OTP_RATE_LIMITED)", async () => {
    vi.mocked(otpRepository.countVerificationCodesSince).mockResolvedValue(
      OTP_POLICY.maxSendsPerWindow,
    );

    await expect(otpService.requestOtp(EMAIL, "signup")).rejects.toMatchObject({
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: ErrorCode.OTP_RATE_LIMITED,
    });

    expect(otpRepository.createVerificationCode).not.toHaveBeenCalled();
    expect(mailService.sendEmail).not.toHaveBeenCalled();
  });

  it("enforces the resend cooldown (429 OTP_RESEND_TOO_SOON)", async () => {
    vi.mocked(otpRepository.findLatestVerificationCode).mockResolvedValue(
      makeRecord({
        createdAt: new Date(Date.now() - (OTP_POLICY.resendCooldownSeconds - 5) * 1000),
      }) as never,
    );

    await expect(otpService.requestOtp(EMAIL, "signup")).rejects.toMatchObject({
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: ErrorCode.OTP_RESEND_TOO_SOON,
      params: { waitSeconds: expect.any(Number) },
      message: expect.stringContaining("Please wait"),
    });

    expect(otpRepository.createVerificationCode).not.toHaveBeenCalled();
    expect(mailService.sendEmail).not.toHaveBeenCalled();
  });

  it("allows a new code once the cooldown has elapsed", async () => {
    vi.mocked(otpRepository.findLatestVerificationCode).mockResolvedValue(
      makeRecord({
        createdAt: new Date(Date.now() - (OTP_POLICY.resendCooldownSeconds + 1) * 1000),
      }) as never,
    );

    await expect(otpService.requestOtp(EMAIL, "signup")).resolves.toMatchObject({
      expiresInSeconds: OTP_POLICY.ttlSeconds,
    });
    expect(otpRepository.createVerificationCode).toHaveBeenCalledTimes(1);
  });

  it("revokes the created record and rethrows when sending the email fails", async () => {
    const sendError = new Error("SMTP down");
    vi.mocked(mailService.sendEmail).mockRejectedValue(sendError);

    await expect(otpService.requestOtp(EMAIL, "signup")).rejects.toBe(sendError);
    expect(otpRepository.revokeVerificationCode).toHaveBeenCalledWith(1);
  });

  it("does not email an already-registered signup address but returns the same timing and revokes its code", async () => {
    vi.mocked(userRepository.findUserByEmail).mockResolvedValue({ id: 1 } as never);

    const result = await otpService.requestOtp(EMAIL, "signup");

    expect(result).toEqual({
      expiresInSeconds: OTP_POLICY.ttlSeconds,
      resendAfterSeconds: OTP_POLICY.resendCooldownSeconds,
    });
    expect(otpRepository.createVerificationCode).toHaveBeenCalledTimes(1);
    expect(otpRepository.revokeVerificationCode).toHaveBeenCalledWith(1);
    expect(mailService.sendEmail).not.toHaveBeenCalled();
  });

  it("applies the resend cooldown to already-registered signup addresses as well", async () => {
    vi.mocked(userRepository.findUserByEmail).mockResolvedValue({ id: 1 } as never);
    vi.mocked(otpRepository.findLatestVerificationCode).mockResolvedValue(
      makeRecord({
        createdAt: new Date(Date.now() - (OTP_POLICY.resendCooldownSeconds - 5) * 1000),
      }) as never,
    );

    await expect(otpService.requestOtp(EMAIL, "signup")).rejects.toMatchObject({
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: ErrorCode.OTP_RESEND_TOO_SOON,
      params: { waitSeconds: expect.any(Number) },
    });
    expect(otpRepository.createVerificationCode).not.toHaveBeenCalled();
    expect(mailService.sendEmail).not.toHaveBeenCalled();
  });

  it("applies the send cap to already-registered signup addresses as well", async () => {
    vi.mocked(userRepository.findUserByEmail).mockResolvedValue({ id: 1 } as never);
    vi.mocked(otpRepository.countVerificationCodesSince).mockResolvedValue(
      OTP_POLICY.maxSendsPerWindow,
    );

    await expect(otpService.requestOtp(EMAIL, "signup")).rejects.toMatchObject({
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: ErrorCode.OTP_RATE_LIMITED,
    });
    expect(otpRepository.createVerificationCode).not.toHaveBeenCalled();
    expect(mailService.sendEmail).not.toHaveBeenCalled();
  });
});

describe("otp.service — verifyOtp", () => {
  beforeAll(async () => {
    testCodeHash = await hashCode(TEST_CODE);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(otpRepository.findActiveVerificationCode).mockResolvedValue(null);
    vi.mocked(otpRepository.findLatestVerificationCode).mockResolvedValue(null);
    vi.mocked(otpRepository.revokePendingVerificationCodes).mockResolvedValue(0);
    vi.mocked(otpRepository.reserveVerificationAttempt).mockResolvedValue({ attempts: 1 });
    vi.mocked(otpRepository.revokeVerificationCode).mockResolvedValue(undefined);
    vi.mocked(otpRepository.consumeVerificationCode).mockResolvedValue(makeRecord() as never);
  });

  it("consumes a valid code and returns a raw verification token while storing only its hash", async () => {
    const record = makeRecord({ id: 42 });
    vi.mocked(otpRepository.findActiveVerificationCode).mockResolvedValue(record as never);

    const before = Date.now();
    const result = await otpService.verifyOtp(EMAIL, "signup", TEST_CODE);

    expect(result.verificationToken).toMatch(/^[0-9a-f]{64}$/);
    expect(result.verificationTokenExpiresInSeconds).toBe(
      OTP_POLICY.verificationTokenTtlSeconds,
    );

    expect(otpRepository.reserveVerificationAttempt).toHaveBeenCalledWith(
      42,
      OTP_POLICY.maxAttempts,
    );
    expect(otpRepository.consumeVerificationCode).toHaveBeenCalledTimes(1);
    const [recordId, storedTokenHash, verificationExpiresAt] = vi.mocked(
      otpRepository.consumeVerificationCode,
    ).mock.calls[0];

    expect(recordId).toBe(42);
    expect(storedTokenHash).toBe(hashToken(result.verificationToken));
    expect(storedTokenHash).not.toBe(result.verificationToken);
    expect(verificationExpiresAt.getTime()).toBeGreaterThanOrEqual(
      before + OTP_POLICY.verificationTokenTtlSeconds * 1000,
    );
  });

  it("rejects a wrong code before the attempt limit (400 OTP_INVALID) using the reserved attempt", async () => {
    const record = makeRecord({ id: 42, attempts: 1 });
    vi.mocked(otpRepository.findActiveVerificationCode).mockResolvedValue(record as never);
    vi.mocked(otpRepository.reserveVerificationAttempt).mockResolvedValue({ attempts: 2 });

    await expect(otpService.verifyOtp(EMAIL, "signup", WRONG_CODE)).rejects.toMatchObject({
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ErrorCode.OTP_INVALID,
      message: `Incorrect code. You have ${OTP_POLICY.maxAttempts - 2} attempt(s) remaining.`,
    });

    expect(otpRepository.reserveVerificationAttempt).toHaveBeenCalledWith(
      42,
      OTP_POLICY.maxAttempts,
    );
    expect(otpRepository.revokeVerificationCode).not.toHaveBeenCalled();
    expect(otpRepository.consumeVerificationCode).not.toHaveBeenCalled();
  });

  it("rejects with OTP_MAX_ATTEMPTS and revokes when the reserved attempt reaches maxAttempts", async () => {
    const record = makeRecord({ id: 42, attempts: OTP_POLICY.maxAttempts - 1 });
    vi.mocked(otpRepository.findActiveVerificationCode).mockResolvedValue(record as never);
    vi.mocked(otpRepository.reserveVerificationAttempt).mockResolvedValue({
      attempts: OTP_POLICY.maxAttempts,
    });

    await expect(otpService.verifyOtp(EMAIL, "signup", WRONG_CODE)).rejects.toMatchObject({
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ErrorCode.OTP_MAX_ATTEMPTS,
      message: "Too many incorrect attempts. Please request a new code.",
    });

    expect(otpRepository.revokeVerificationCode).toHaveBeenCalledWith(42);
    expect(otpRepository.consumeVerificationCode).not.toHaveBeenCalled();
  });

  it("rejects with OTP_MAX_ATTEMPTS when no attempt can be reserved", async () => {
    const record = makeRecord({ id: 42, attempts: OTP_POLICY.maxAttempts });
    vi.mocked(otpRepository.findActiveVerificationCode).mockResolvedValue(record as never);
    vi.mocked(otpRepository.reserveVerificationAttempt).mockResolvedValue(null);

    await expect(otpService.verifyOtp(EMAIL, "signup", WRONG_CODE)).rejects.toMatchObject({
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ErrorCode.OTP_MAX_ATTEMPTS,
      message: "Too many incorrect attempts. Please request a new code.",
    });

    expect(otpRepository.consumeVerificationCode).not.toHaveBeenCalled();
  });

  it("rejects an expired pending code (400 OTP_EXPIRED) and marks it revoked", async () => {
    vi.mocked(otpRepository.findActiveVerificationCode).mockResolvedValue(null);
    vi.mocked(otpRepository.findLatestVerificationCode).mockResolvedValue(
      makeRecord({ expiresAt: new Date(Date.now() - 1000), status: "pending" }) as never,
    );

    await expect(otpService.verifyOtp(EMAIL, "signup", TEST_CODE)).rejects.toMatchObject({
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ErrorCode.OTP_EXPIRED,
    });

    expect(otpRepository.revokePendingVerificationCodes).toHaveBeenCalledWith(EMAIL, "signup");
    expect(otpRepository.consumeVerificationCode).not.toHaveBeenCalled();
  });

  it("rejects with OTP_EXPIRED when no code exists for the email/purpose", async () => {
    await expect(otpService.verifyOtp(EMAIL, "signup", TEST_CODE)).rejects.toMatchObject({
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ErrorCode.OTP_EXPIRED,
    });

    expect(otpRepository.revokePendingVerificationCodes).not.toHaveBeenCalled();
  });
});
