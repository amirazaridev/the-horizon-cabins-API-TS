import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import * as authService from "../../../src/services/auth.service.js";
import * as userRepository from "../../../src/repositories/user.repository.js";
import { hashPassword } from "../../../src/utils/password.utils.js";
import { signToken, verifyToken } from "../../../src/utils/jwt.utils.js";
import { ErrorCode } from "../../../src/constants/errorCodes.js";
import { HTTP_STATUS } from "../../../src/constants/httpStatus.js";
import env from "../../../src/config/env.js";

vi.mock("../../../src/repositories/user.repository.js");
vi.mock("../../../src/repositories/guest.repository.js");
vi.mock("../../../src/services/otp.service.js");

const USER_ID = 7;
const EMAIL = "guest@test.local";
const PASSWORD = "CorrectPassword123!";

type FakeUser = {
  id: number;
  email: string;
  role: "guest" | "admin" | "owner";
  active: boolean;
  password: string;
  lastPasswordChange: Date;
  loginAttempts: number;
  lastLoginAttempt: Date | null;
  lockedUntil: Date | null;
};

let hashedPassword: string;

function makeUser(overrides: Partial<FakeUser> = {}): FakeUser {
  return {
    id: USER_ID,
    email: EMAIL,
    role: "guest",
    active: true,
    password: hashedPassword,
    lastPasswordChange: new Date("2020-01-01T00:00:00.000Z"),
    loginAttempts: 0,
    lastLoginAttempt: null,
    lockedUntil: null,
    ...overrides,
  };
}

describe("auth.service — login", () => {
  beforeAll(async () => {
    hashedPassword = await hashPassword(PASSWORD);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(userRepository.resetLoginAttempts).mockResolvedValue({} as never);
    vi.mocked(userRepository.reserveLoginAttempt).mockResolvedValue({
      allowed: true,
      attempts: 1,
      lockedUntil: null,
    });
  });

  it("returns the safe user (without password) and a valid token on success", async () => {
    const user = makeUser();
    vi.mocked(userRepository.findUserByEmail).mockResolvedValue(user as never);

    const result = await authService.login(EMAIL, PASSWORD);

    expect(result.user).toMatchObject({ id: USER_ID, email: EMAIL, role: "guest", active: true });
    expect(result.user).not.toHaveProperty("password");

    const decoded = await verifyToken(result.token);
    expect(decoded).toMatchObject({ id: USER_ID, role: "guest" });

    expect(userRepository.resetLoginAttempts).toHaveBeenCalledWith(USER_ID);
    expect(userRepository.reserveLoginAttempt).toHaveBeenCalledTimes(1);
    expect(userRepository.reserveLoginAttempt).toHaveBeenCalledWith(
      USER_ID,
      env.MAX_LOGIN_ATTEMPTS,
      env.LOCK_DURATION_MS,
    );
  });

  it("rejects an unknown email with 401 and does not touch login attempts", async () => {
    vi.mocked(userRepository.findUserByEmail).mockResolvedValue(null);

    await expect(authService.login(EMAIL, PASSWORD)).rejects.toMatchObject({
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ErrorCode.UNAUTHORIZED,
      message: "Incorrect email or password",
    });
    expect(userRepository.reserveLoginAttempt).not.toHaveBeenCalled();
    expect(userRepository.resetLoginAttempts).not.toHaveBeenCalled();
  });

  it("rejects a wrong password with 401 without resetting the reserved attempt", async () => {
    vi.mocked(userRepository.findUserByEmail).mockResolvedValue(makeUser() as never);

    await expect(authService.login(EMAIL, "WrongPassword!")).rejects.toMatchObject({
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ErrorCode.UNAUTHORIZED,
      message: "Incorrect email or password",
    });

    expect(userRepository.reserveLoginAttempt).toHaveBeenCalledTimes(1);
    expect(userRepository.reserveLoginAttempt).toHaveBeenCalledWith(
      USER_ID,
      env.MAX_LOGIN_ATTEMPTS,
      env.LOCK_DURATION_MS,
    );
    expect(userRepository.resetLoginAttempts).not.toHaveBeenCalled();
  });

  it("locks the account after MAX_LOGIN_ATTEMPTS failed attempts and rejects the next login with the same generic 401", async () => {
    const current = makeUser();

    vi.mocked(userRepository.findUserByEmail).mockImplementation(async () => ({ ...current }) as never);
    vi.mocked(userRepository.reserveLoginAttempt).mockImplementation(
      async (_userId, maxAttempts, lockDurationMs) => {
        const now = new Date();
        if (current.lockedUntil && current.lockedUntil > now) {
          return { allowed: false, attempts: current.loginAttempts, lockedUntil: current.lockedUntil };
        }
        if (current.lockedUntil && current.lockedUntil <= now) {
          current.loginAttempts = 0;
          current.lockedUntil = null;
        }
        if (current.loginAttempts >= maxAttempts) {
          return { allowed: false, attempts: current.loginAttempts, lockedUntil: current.lockedUntil };
        }
        current.loginAttempts += 1;
        if (current.loginAttempts >= maxAttempts) {
          current.lockedUntil = new Date(now.getTime() + lockDurationMs);
        }
        return {
          allowed: true,
          attempts: current.loginAttempts,
          lockedUntil: current.lockedUntil,
        };
      },
    );

    for (let attempt = 0; attempt < env.MAX_LOGIN_ATTEMPTS; attempt += 1) {
      await expect(authService.login(EMAIL, "WrongPassword!")).rejects.toMatchObject({
        statusCode: HTTP_STATUS.UNAUTHORIZED,
        code: ErrorCode.UNAUTHORIZED,
      });
    }

    expect(userRepository.reserveLoginAttempt).toHaveBeenCalledTimes(env.MAX_LOGIN_ATTEMPTS);
    expect(current.loginAttempts).toBe(env.MAX_LOGIN_ATTEMPTS);
    expect(current.lockedUntil).not.toBeNull();
    expect(current.lockedUntil!.getTime()).toBeGreaterThan(Date.now());

    // Even the correct password gets the same generic 401 as a wrong password
    // so the response does not reveal that the account exists (or is locked).
    await expect(authService.login(EMAIL, PASSWORD)).rejects.toMatchObject({
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ErrorCode.UNAUTHORIZED,
      message: "Incorrect email or password",
    });
    expect(userRepository.reserveLoginAttempt).toHaveBeenCalledTimes(
      env.MAX_LOGIN_ATTEMPTS + 1,
    );
    expect(userRepository.resetLoginAttempts).not.toHaveBeenCalled();
  });

  it("allows login when the lock has expired and the reservation succeeds", async () => {
    const lockedUntil = new Date(Date.now() - 1000);
    vi.mocked(userRepository.findUserByEmail).mockResolvedValue(
      makeUser({ loginAttempts: env.MAX_LOGIN_ATTEMPTS, lockedUntil }) as never,
    );

    const result = await authService.login(EMAIL, PASSWORD);

    expect(result.user).toMatchObject({ id: USER_ID, email: EMAIL });
    expect(userRepository.resetLoginAttempts).toHaveBeenCalledWith(USER_ID);
  });

  it("rejects a deactivated account with 403 even when the password is correct", async () => {
    vi.mocked(userRepository.findUserByEmail).mockResolvedValue(
      makeUser({ active: false }) as never,
    );

    await expect(authService.login(EMAIL, PASSWORD)).rejects.toMatchObject({
      statusCode: HTTP_STATUS.FORBIDDEN,
      code: ErrorCode.FORBIDDEN,
      message: "Your account has been deactivated. Please contact support.",
    });
    expect(userRepository.resetLoginAttempts).not.toHaveBeenCalled();
    expect(userRepository.reserveLoginAttempt).toHaveBeenCalledTimes(1);
  });

  it("returns the generic 401 (not the deactivated message) for a deactivated account with a wrong password", async () => {
    vi.mocked(userRepository.findUserByEmail).mockResolvedValue(
      makeUser({ active: false }) as never,
    );

    await expect(authService.login(EMAIL, "WrongPassword!")).rejects.toMatchObject({
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ErrorCode.UNAUTHORIZED,
      message: "Incorrect email or password",
    });
  });
});

describe("auth.service — verifyUserFromToken", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the user when the token was issued after the last password change", async () => {
    const token = signToken(USER_ID, "guest");
    const decoded = await verifyToken(token);
    const user = makeUser({
      lastPasswordChange: new Date((decoded.iat - 60) * 1000),
    });
    vi.mocked(userRepository.findUserById).mockResolvedValue(user as never);

    await expect(authService.verifyUserFromToken(USER_ID, decoded.iat)).resolves.toMatchObject({
      id: USER_ID,
      email: EMAIL,
    });
  });

  it("invalidates a token issued before the password change (401)", async () => {
    const token = signToken(USER_ID, "guest");
    const decoded = await verifyToken(token);
    const user = makeUser({
      lastPasswordChange: new Date((decoded.iat + 1) * 1000),
    });
    vi.mocked(userRepository.findUserById).mockResolvedValue(user as never);

    await expect(authService.verifyUserFromToken(USER_ID, decoded.iat)).rejects.toMatchObject({
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ErrorCode.UNAUTHORIZED,
      message: "User recently changed password! Please log in again.",
    });
  });

  it("rejects a token whose user no longer exists (401)", async () => {
    vi.mocked(userRepository.findUserById).mockResolvedValue(null);

    await expect(authService.verifyUserFromToken(USER_ID, 1)).rejects.toMatchObject({
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ErrorCode.UNAUTHORIZED,
    });
  });

  it("rejects a token for a deactivated account (403)", async () => {
    const user = makeUser({ active: false });
    vi.mocked(userRepository.findUserById).mockResolvedValue(user as never);

    await expect(authService.verifyUserFromToken(USER_ID, 1)).rejects.toMatchObject({
      statusCode: HTTP_STATUS.FORBIDDEN,
      code: ErrorCode.FORBIDDEN,
    });
  });
});
