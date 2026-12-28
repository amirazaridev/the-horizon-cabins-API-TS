import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";
import { createRateLimiter } from "../../../src/middlewares/rateLimit.middleware.js";
import { ErrorCode } from "../../../src/constants/errorCodes.js";
import { HTTP_STATUS } from "../../../src/constants/httpStatus.js";

function buildApp(options: Parameters<typeof createRateLimiter>[0]) {
  const app = express();
  app.use(createRateLimiter(options));
  app.get("/test", (_req, res) => {
    res.status(200).json({ status: "success" });
  });
  return app;
}

describe("createRateLimiter", () => {
  it("allows requests up to the limit and rejects the next one with 429", async () => {
    const app = buildApp({
      windowMs: 60_000,
      limit: 2,
      code: ErrorCode.RATE_LIMITED,
      message: "Too many requests",
    });

    expect((await request(app).get("/test")).status).toBe(200);
    expect((await request(app).get("/test")).status).toBe(200);

    const blocked = await request(app).get("/test");
    expect(blocked.status).toBe(HTTP_STATUS.TOO_MANY_REQUESTS);
    expect(blocked.body).toEqual({
      status: "fail",
      code: ErrorCode.RATE_LIMITED,
      message: "Too many requests",
    });
  });

  it("uses the provided OTP error code and default message when message is omitted", async () => {
    const app = buildApp({
      windowMs: 60_000,
      limit: 1,
      code: ErrorCode.OTP_RATE_LIMITED,
    });

    expect((await request(app).get("/test")).status).toBe(200);

    const blocked = await request(app).get("/test");
    expect(blocked.status).toBe(HTTP_STATUS.TOO_MANY_REQUESTS);
    expect(blocked.body).toMatchObject({
      status: "fail",
      code: ErrorCode.OTP_RATE_LIMITED,
      message: "Too many requests. Please try again later.",
    });
  });

  it("tracks clients separately by IP when trust proxy is configured", async () => {
    const app = express();
    app.set("trust proxy", 1);
    app.use(
      createRateLimiter({
        windowMs: 60_000,
        limit: 1,
        code: ErrorCode.RATE_LIMITED,
        message: "Too many requests",
      }),
    );
    app.get("/test", (_req, res) => {
      res.status(200).json({ status: "success" });
    });

    expect((await request(app).get("/test").set("X-Forwarded-For", "203.0.113.1")).status).toBe(
      200,
    );
    expect((await request(app).get("/test").set("X-Forwarded-For", "203.0.113.1")).status).toBe(
      429,
    );
    expect((await request(app).get("/test").set("X-Forwarded-For", "203.0.113.2")).status).toBe(
      200,
    );
  });
});
