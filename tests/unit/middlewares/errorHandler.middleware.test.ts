import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import jwt from "jsonwebtoken";
import { errorHandler } from "../../../src/middlewares/errorHandler.middleware.js";
import { ErrorCode } from "../../../src/constants/errorCodes.js";
import { HTTP_STATUS } from "../../../src/constants/httpStatus.js";
import { AppError } from "../../../src/utils/AppError.js";
import { Prisma } from "../../../src/generated/prisma/client.js";

vi.mock("../../../src/config/logger.js", () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

function mockRes() {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  return { res: { status, json } as unknown as Response, status, json };
}

function driverAdapterError(cause: { kind?: string }) {
  const error = new Error("driver adapter failure", { cause });
  error.name = "DriverAdapterError";
  return error;
}

function prismaKnownError(code: string, meta?: Record<string, unknown>) {
  return new Prisma.PrismaClientKnownRequestError("database failure", {
    code,
    clientVersion: "7.0.0-test",
    ...(meta ? { meta } : {}),
  });
}

describe("errorHandler middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps DriverAdapterError TransactionWriteConflict to 409 with TRANSACTION_CONFLICT", () => {
    const { res, status, json } = mockRes();
    const err = driverAdapterError({ kind: "TransactionWriteConflict" });

    errorHandler(
      err,
      { method: "POST", originalUrl: "/api/v1/bookings" } as Request,
      res,
      vi.fn() as NextFunction,
    );

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "fail",
        code: ErrorCode.TRANSACTION_CONFLICT,
        message: "The request conflicted with another operation, please try again",
      }),
    );
  });

  it("does NOT map other DriverAdapterError causes to 409", () => {
    const { res, status, json } = mockRes();
    const err = driverAdapterError({ kind: "ConnectionClosed" });

    errorHandler(
      err,
      { method: "POST", originalUrl: "/api/v1/bookings" } as Request,
      res,
      vi.fn() as NextFunction,
    );

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: ErrorCode.INTERNAL_ERROR }));
  });

  it("maps an unmapped Prisma known request error (e.g. P2028) to 500 DATABASE_ERROR", () => {
    const { res, status, json } = mockRes();
    const err = prismaKnownError("P2028");

    errorHandler(
      err,
      { method: "POST", originalUrl: "/api/v1/auth/signup" } as Request,
      res,
      vi.fn() as NextFunction,
    );

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "error",
        code: ErrorCode.DATABASE_ERROR,
        message: "A database error occurred",
      }),
    );
  });

  it("still maps known Prisma errors such as P2002 to their specific status", () => {
    const { res, status, json } = mockRes();
    const err = prismaKnownError("P2002");

    errorHandler(
      err,
      { method: "POST", originalUrl: "/api/v1/auth/signup" } as Request,
      res,
      vi.fn() as NextFunction,
    );

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: ErrorCode.DUPLICATE_ENTRY }),
    );
  });

  it("serializes AppError params at root and never emits legacy errors field", () => {
    const { res, status, json } = mockRes();
    const err = new AppError(
      "Please wait 30 second(s) before requesting a new code.",
      HTTP_STATUS.TOO_MANY_REQUESTS,
      ErrorCode.OTP_RESEND_TOO_SOON,
      true,
      { waitSeconds: 30 },
    );

    errorHandler(
      err,
      { method: "POST", originalUrl: "/api/v1/otp/request" } as Request,
      res,
      vi.fn() as NextFunction,
    );

    expect(status).toHaveBeenCalledWith(429);
    const body = json.mock.calls[0][0];
    expect(body).toMatchObject({
      status: "fail",
      code: ErrorCode.OTP_RESEND_TOO_SOON,
      message: "Please wait 30 second(s) before requesting a new code.",
      params: { waitSeconds: 30 },
    });
    expect(body).not.toHaveProperty("errors");
  });

  it("omits params when AppError has none", () => {
    const { res, json } = mockRes();
    const err = new AppError(
      "Booking not found",
      HTTP_STATUS.NOT_FOUND,
      ErrorCode.BOOKING_NOT_FOUND,
    );

    errorHandler(
      err,
      { method: "GET", originalUrl: "/api/v1/bookings/1" } as Request,
      res,
      vi.fn() as NextFunction,
    );

    const body = json.mock.calls[0][0];
    expect(body).toMatchObject({
      status: "fail",
      code: ErrorCode.BOOKING_NOT_FOUND,
      message: "Booking not found",
    });
    expect(body).not.toHaveProperty("params");
    expect(body).not.toHaveProperty("errors");
  });

  it("puts Zod validation issues inside params.fieldErrors (not errors)", () => {
    const { res, status, json } = mockRes();
    const parsed = z.object({ price: z.number() }).safeParse({ price: "bad" });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;

    errorHandler(
      parsed.error,
      { method: "POST", originalUrl: "/api/v1/cabins" } as Request,
      res,
      vi.fn() as NextFunction,
    );

    expect(status).toHaveBeenCalledWith(400);
    const body = json.mock.calls[0][0];
    expect(body.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(body).not.toHaveProperty("errors");
    expect(Array.isArray(body.params.fieldErrors)).toBe(true);
    expect(body.params.fieldErrors[0]).toMatchObject({ field: "price" });
  });

  it("maps TokenExpiredError to 401 SESSION_EXPIRED", () => {
    const { res, status, json } = mockRes();
    const err = new jwt.TokenExpiredError("jwt expired", new Date(Date.now() - 1000));

    errorHandler(
      err,
      { method: "GET", originalUrl: "/api/v1/user/me" } as Request,
      res,
      vi.fn() as NextFunction,
    );

    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ status: "fail", code: ErrorCode.SESSION_EXPIRED }),
    );
  });

  it("maps JsonWebTokenError to 401 UNAUTHENTICATED", () => {
    const { res, status, json } = mockRes();
    const err = new jwt.JsonWebTokenError("invalid signature");

    errorHandler(
      err,
      { method: "GET", originalUrl: "/api/v1/user/me" } as Request,
      res,
      vi.fn() as NextFunction,
    );

    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ status: "fail", code: ErrorCode.UNAUTHENTICATED }),
    );
  });

  it.each([
    ["Cabin", ErrorCode.CABIN_NOT_FOUND],
    ["Category", ErrorCode.CATEGORY_NOT_FOUND],
    ["City", ErrorCode.CITY_NOT_FOUND],
    ["Region", ErrorCode.REGION_NOT_FOUND],
    ["Booking", ErrorCode.BOOKING_NOT_FOUND],
    ["User", ErrorCode.USER_NOT_FOUND],
    ["PriceRule", ErrorCode.PRICE_RULE_NOT_FOUND],
  ])("maps Prisma P2025 for model %s to 404 %s", (modelName, expectedCode) => {
    const { res, status, json } = mockRes();
    const err = prismaKnownError("P2025", { modelName });

    errorHandler(
      err,
      { method: "GET", originalUrl: "/api/v1/resource/1" } as Request,
      res,
      vi.fn() as NextFunction,
    );

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ status: "fail", code: expectedCode }),
    );
  });

  it("falls back to 500 DATABASE_ERROR for P2025 with unknown model (no generic NOT_FOUND)", () => {
    const { res, status, json } = mockRes();
    const err = prismaKnownError("P2025", { modelName: "Guest" });

    errorHandler(
      err,
      { method: "GET", originalUrl: "/api/v1/resource/1" } as Request,
      res,
      vi.fn() as NextFunction,
    );

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ status: "error", code: ErrorCode.DATABASE_ERROR }),
    );
  });
});
