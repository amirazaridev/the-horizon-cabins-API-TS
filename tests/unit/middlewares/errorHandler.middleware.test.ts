import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextFunction, Request, Response } from "express";
import { errorHandler } from "../../../src/middlewares/errorHandler.middleware.js";
import { ErrorCode } from "../../../src/constants/errorCodes.js";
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

function prismaKnownError(code: string) {
  return new Prisma.PrismaClientKnownRequestError("database failure", {
    code,
    clientVersion: "7.0.0-test",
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
});
