import multer from "multer";
import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
// import { Prisma } from "../generated/prisma/client";
import jwt from "jsonwebtoken";
import { AppError } from "../utils/AppError.js";
import logger from "../config/logger.js";
import env from "../config/env.js";
import { ErrorCode, ErrorCodeType } from "../constants/errorCodes.js";
import { HTTP_STATUS, HttpStatusCode } from "../constants/httpStatus.js";
import { Prisma } from "../generated/prisma/client.js";

const { TokenExpiredError, JsonWebTokenError } = jwt;

interface MappedPrismaError {
  statusCode: HttpStatusCode;
  code: ErrorCodeType;
  message: string;
  params?: Record<string, unknown>;
}

const prismaErrorMap: Record<string, MappedPrismaError> = {
  P2002: {
    statusCode: HTTP_STATUS.CONFLICT,
    code: ErrorCode.DUPLICATE_ENTRY,
    message: "This value already exists",
  },
  P2003: {
    statusCode: HTTP_STATUS.BAD_REQUEST,
    code: ErrorCode.INVALID_RELATION,
    message: "Invalid reference to related record",
  },
  P2014: {
    statusCode: HTTP_STATUS.BAD_REQUEST,
    code: ErrorCode.RELATION_VIOLATION,
    message: "This change conflicts with an existing relation",
  },
  P2034: {
    statusCode: HTTP_STATUS.CONFLICT,
    code: ErrorCode.TRANSACTION_CONFLICT,
    message: "The request conflicted with another operation, please try again",
  },
  P2039: {
    statusCode: HTTP_STATUS.CONFLICT,
    code: ErrorCode.TRANSACTION_CONFLICT,
    message: "The request conflicted with another operation, please try again",
  },
};

/** نگاشت P2025 (رکورد یافت نشد) بر اساس مدل Prisma به کد ۴۰۴ اختصاصی آن موجودیت. */
const modelNotFoundMap: Record<string, { code: ErrorCodeType; message: string }> = {
  Cabin: { code: ErrorCode.CABIN_NOT_FOUND, message: "Cabin not found" },
  Category: { code: ErrorCode.CATEGORY_NOT_FOUND, message: "Category not found" },
  City: { code: ErrorCode.CITY_NOT_FOUND, message: "City not found" },
  Region: { code: ErrorCode.REGION_NOT_FOUND, message: "Region not found" },
  Booking: { code: ErrorCode.BOOKING_NOT_FOUND, message: "Booking not found" },
  User: { code: ErrorCode.USER_NOT_FOUND, message: "User not found" },
  PriceRule: { code: ErrorCode.PRICE_RULE_NOT_FOUND, message: "Price rule not found" },
};

function mapPrismaKnownError(err: Prisma.PrismaClientKnownRequestError): MappedPrismaError {
  if (err.code === "P2025") {
    const modelName = (err.meta as { modelName?: unknown } | undefined)?.modelName;
    const specific =
      typeof modelName === "string" ? modelNotFoundMap[modelName] : undefined;

    if (specific) {
      return {
        statusCode: HTTP_STATUS.NOT_FOUND,
        code: specific.code,
        message: specific.message,
      };
    }

    // مدل ناشناخته یا بدون meta: دیگر کد عمومی NOT_FOUND نداریم؛ به ۵۰۰ دیتابیس برمی‌گردانیم.
    return {
      statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
      code: ErrorCode.DATABASE_ERROR,
      message: "A database error occurred",
      params: typeof modelName === "string" ? { modelName } : undefined,
    };
  }

  const mapped = prismaErrorMap[err.code];
  if (mapped) return mapped;

  return {
    statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
    code: ErrorCode.DATABASE_ERROR,
    message: "A database error occurred",
  };
}

export const errorHandler = (err: unknown, req: Request, res: Response, _next: NextFunction) => {
  let statusCode: HttpStatusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR;
  let code: ErrorCodeType = ErrorCode.INTERNAL_ERROR;
  let message = "An internal server error occurred";
  let params: Record<string, unknown> | undefined = undefined;
  let isOperational = false;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    isOperational = err.isOperational;
    params = err.params;
  } else if (err instanceof ZodError) {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    code = ErrorCode.VALIDATION_ERROR;
    message = "Validation failed for the submitted data";
    isOperational = true;
    params = {
      fieldErrors: err.issues.map((issue) => ({
        field: issue.path.join("."),
        code: issue.code,
        message: issue.message,
      })),
    };
    logger.info(err.issues);
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const mapped = mapPrismaKnownError(err);
    statusCode = mapped.statusCode;
    code = mapped.code;
    message = mapped.message;
    params = mapped.params;
    isOperational = statusCode < HTTP_STATUS.INTERNAL_SERVER_ERROR;
  } else if (
    err instanceof Error &&
    err.name === "DriverAdapterError" &&
    (err.cause as { kind?: string } | undefined)?.kind === "TransactionWriteConflict"
  ) {
    statusCode = HTTP_STATUS.CONFLICT;
    code = ErrorCode.TRANSACTION_CONFLICT;
    message = "The request conflicted with another operation, please try again";
    isOperational = true;
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    statusCode = 400;
    code = ErrorCode.DATABASE_VALIDATION_ERROR;
    message = "Submitted data does not match the expected database structure";
    isOperational = true;
  } else if (err instanceof TokenExpiredError) {
    statusCode = HTTP_STATUS.UNAUTHORIZED;
    code = ErrorCode.SESSION_EXPIRED;
    message = "Your session has expired";
    isOperational = true;
  } else if (err instanceof JsonWebTokenError) {
    statusCode = HTTP_STATUS.UNAUTHORIZED;
    code = ErrorCode.UNAUTHENTICATED;
    message = "Invalid authentication token";
    isOperational = true;
  } else if (err instanceof SyntaxError && "body" in err) {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    code = ErrorCode.INVALID_JSON;
    message = "Malformed JSON in request body";
    isOperational = true;
  } else if (err instanceof multer.MulterError) {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    code = ErrorCode.VALIDATION_ERROR;
    message = err.message;
    isOperational = true;
  } else if (err instanceof Error && env.NODE_ENV !== "production") {
    message = err.message;
    isOperational = false;
  }

  logger[isOperational ? "warn" : "error"]("Request error", {
    method: req.method,
    url: req.originalUrl,
    statusCode,
    code,
    stack: err instanceof Error ? err.stack : undefined,
  });

  res.status(statusCode).json({
    status: `${statusCode}`.startsWith("4") ? "fail" : "error",
    code,
    message,
    ...(params ? { params } : {}),
    ...(env.NODE_ENV !== "production" && err instanceof Error ? { stack: err.stack } : {}),
  });
};
