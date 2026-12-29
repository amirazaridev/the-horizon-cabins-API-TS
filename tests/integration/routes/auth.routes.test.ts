import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import { useIntegrationDb, isIntegrationDbAvailable } from "../../helpers/integration.js";
import { resetDatabase } from "../../helpers/db.js";
import { createUser } from "../../helpers/factories.js";
import { getTestApp, API_BASE } from "../../helpers/app.js";
import { prisma } from "../../../src/config/database.js";
import { verifyToken } from "../../../src/utils/jwt.utils.js";
import { ErrorCode } from "../../../src/constants/errorCodes.js";
import env from "../../../src/config/env.js";

const ctx = useIntegrationDb();
void ctx;
const app = getTestApp();

const LOGIN_PATH = `${API_BASE}/auth/login`;
const EMAIL = "login.guest@test.local";
const PASSWORD = "CorrectPassword123!";

describe.skipIf(!isIntegrationDbAvailable())("POST /auth/login (integration)", () => {
  let userId: number;

  beforeEach(async () => {
    await resetDatabase();
    const user = await createUser({
      role: "guest",
      email: EMAIL,
      password: PASSWORD,
      withGuest: true,
    });
    userId = user.id;
  });

  afterAll(async () => {
    await resetDatabase().catch(() => undefined);
  });

  it("logs in with valid credentials and sets the jwt cookie", async () => {
    const res = await request(app).post(LOGIN_PATH).send({ email: EMAIL, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.data.user).toMatchObject({
      id: userId,
      email: EMAIL,
      role: "guest",
      active: true,
    });
    expect(res.body.data.user).not.toHaveProperty("password");

    const token = res.body.data.token as string;
    expect(typeof token).toBe("string");
    const decoded = await verifyToken(token);
    expect(decoded).toMatchObject({ id: userId, role: "guest" });

    const setCookie = res.headers["set-cookie"];
    expect(setCookie).toBeDefined();
    expect(String(setCookie)).toContain("jwt=");
    expect(String(setCookie)).toContain("HttpOnly");
  });

  it("rejects a wrong password with 401 and increments loginAttempts", async () => {
    const res = await request(app)
      .post(LOGIN_PATH)
      .send({ email: EMAIL, password: "WrongPassword!" });

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      status: "fail",
      code: ErrorCode.INVALID_CREDENTIALS,
      message: "Incorrect email or password",
    });

    const row = await prisma.user.findUnique({ where: { id: userId } });
    expect(row?.loginAttempts).toBe(1);
    expect(row?.lockedUntil).toBeNull();
  });

  it("rejects an unknown email with 401 and the same generic message", async () => {
    const res = await request(app)
      .post(LOGIN_PATH)
      .send({ email: "nobody@test.local", password: PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      code: ErrorCode.INVALID_CREDENTIALS,
      message: "Incorrect email or password",
    });
  });

  it("locks the account after MAX_LOGIN_ATTEMPTS failed logins (same generic 401 on the next attempt)", async () => {
    for (let attempt = 0; attempt < env.MAX_LOGIN_ATTEMPTS; attempt += 1) {
      const res = await request(app)
        .post(LOGIN_PATH)
        .send({ email: EMAIL, password: "WrongPassword!" });
      expect(res.status).toBe(401);
    }

    const locked = await prisma.user.findUnique({ where: { id: userId } });
    expect(locked?.loginAttempts).toBe(env.MAX_LOGIN_ATTEMPTS);
    expect(locked?.lockedUntil).not.toBeNull();
    expect(locked!.lockedUntil!.getTime()).toBeGreaterThan(Date.now());

    const res = await request(app).post(LOGIN_PATH).send({ email: EMAIL, password: PASSWORD });
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      status: "fail",
      code: ErrorCode.INVALID_CREDENTIALS,
      message: "Incorrect email or password",
    });
  });

  it("caps parallel wrong-password attempts at MAX_LOGIN_ATTEMPTS without DB errors", async () => {
    const responses = await Promise.all(
      Array.from({ length: 25 }, () =>
        request(app).post(LOGIN_PATH).send({ email: EMAIL, password: "WrongPassword!" }),
      ),
    );

    expect(responses.every((res) => res.status === 401)).toBe(true);
    expect(responses.every((res) => res.body.code === ErrorCode.INVALID_CREDENTIALS)).toBe(true);

    const row = await prisma.user.findUnique({ where: { id: userId } });
    expect(row?.loginAttempts).toBe(env.MAX_LOGIN_ATTEMPTS);
    expect(row?.lockedUntil).not.toBeNull();

    const correct = await request(app).post(LOGIN_PATH).send({ email: EMAIL, password: PASSWORD });
    expect(correct.status).toBe(401);
    expect(correct.body).toMatchObject({
      code: ErrorCode.INVALID_CREDENTIALS,
      message: "Incorrect email or password",
    });
  });

  it("rejects a deactivated account with 403 even when the password is correct", async () => {
    const inactiveEmail = "inactive.guest@test.local";
    await createUser({
      role: "guest",
      email: inactiveEmail,
      password: PASSWORD,
      active: false,
      withGuest: true,
    });

    const res = await request(app)
      .post(LOGIN_PATH)
      .send({ email: inactiveEmail, password: PASSWORD });

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({
      status: "fail",
      code: ErrorCode.FORBIDDEN,
      message: "Your account has been deactivated. Please contact support.",
    });
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("rejects an invalid body with 400 VALIDATION_ERROR", async () => {
    const res = await request(app).post(LOGIN_PATH).send({ email: "not-an-email", password: "" });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ status: "fail", code: ErrorCode.VALIDATION_ERROR });
  });
});
