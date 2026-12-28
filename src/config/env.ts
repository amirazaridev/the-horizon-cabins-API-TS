import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(3000),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60 * 1000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  OTP_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60 * 1000),
  OTP_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  DATABASE_URL: z.string(),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(9).max(15).default(10),
  MAX_LOGIN_ATTEMPTS: z.coerce.number().int().positive().default(5),
  LOCK_DURATION_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(2 * 60 * 1000),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.coerce
    .number()
    .int()
    .positive()
    .default(2 * 60 * 60),
  JWT_COOKIE_EXPIRES_IN_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(2 * 60 * 60 * 1000),

  // Supabase Storage
  SUPABASE_URL: z
    .string()
    .url({ message: "SUPABASE_URL must be a valid URL (https://xxxxx.supabase.co)" }),
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .min(1, { message: "SUPABASE_SERVICE_ROLE_KEY is required" }),
  SUPABASE_BUCKET_CABINS: z.string().default("cabins"),

  SMTP_HOST: z.string().default("smtp.gmail.com"),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((value) => value !== "false"),
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  SMTP_FROM: z.string().default("Horizon <no-reply@example.com>"),
  OTP_LENGTH: z.coerce.number().int().min(6).max(10).default(6),
  OTP_TTL_SECONDS: z.coerce.number().int().positive().default(120),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().positive().default(60),
  OTP_MAX_SENDS_PER_WINDOW: z.coerce.number().int().positive().default(5),
  OTP_RATE_LIMIT_WINDOW_HOURS: z.coerce.number().int().positive().default(1),
  OTP_VERIFICATION_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(600),
});

const env = envSchema.parse(process.env);

export default env;
