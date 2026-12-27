import env from "../config/env.js";

export const OTP_POLICY = {
  length: env.OTP_LENGTH,
  ttlSeconds: env.OTP_TTL_SECONDS,
  maxAttempts: env.OTP_MAX_ATTEMPTS,
  resendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
  maxSendsPerWindow: env.OTP_MAX_SENDS_PER_WINDOW,
  rateLimitWindowHours: env.OTP_RATE_LIMIT_WINDOW_HOURS,
  verificationTokenTtlSeconds: env.OTP_VERIFICATION_TOKEN_TTL_SECONDS,
} as const;

export const OTP_HARD_LIMITS = {
  minLength: 6,
  minTtlSeconds: 60,
  maxAttemptsCeiling: 10,
} as const;

export const OTP_PURPOSES = ["signup", "passwordReset", "login"] as const;
export type OtpPurposeType = (typeof OTP_PURPOSES)[number];

export const OTP_PURPOSE_LABELS: Record<OtpPurposeType, string> = {
  signup: "تایید ایمیل",
  passwordReset: "بازیابی رمز عبور",
  login: "ورود به حساب",
};
