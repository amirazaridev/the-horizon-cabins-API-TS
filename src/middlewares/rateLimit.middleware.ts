import { rateLimit } from "express-rate-limit";
import env from "../config/env.js";
import { ErrorCode, type ErrorCodeType } from "../constants/errorCodes.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";

export interface RateLimiterOptions {
  windowMs: number;
  limit: number;
  code?: ErrorCodeType;
  message?: string;
}

export function createRateLimiter(options: RateLimiterOptions) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json({
        status: "fail",
        code: options.code ?? ErrorCode.RATE_LIMITED,
        message: options.message ?? "Too many requests. Please try again later.",
      });
    },
  });
}

export const authRateLimiter = createRateLimiter({
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  limit: env.AUTH_RATE_LIMIT_MAX,
  code: ErrorCode.RATE_LIMITED,
  message: "Too many authentication requests. Please try again later.",
});

export const otpRateLimiter = createRateLimiter({
  windowMs: env.OTP_RATE_LIMIT_WINDOW_MS,
  limit: env.OTP_RATE_LIMIT_MAX,
  code: ErrorCode.OTP_RATE_LIMITED,
  message: "Too many verification code requests. Please try again later.",
});
