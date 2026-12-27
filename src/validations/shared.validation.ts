import { z } from "zod";

import { safeNumber } from "../utils/safeParseNumber.js";

export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00.000Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "Invalid calendar date")
  .transform((s) => new Date(`${s}T00:00:00.000Z`));

export const idParamsSchema = z.object({
  id: z.string().regex(/^\d+$/, { message: "ID must be a number" }).transform(Number),
});

export const cabinIdParamsSchema = z.object({
  cabinId: z.string().regex(/^\d+$/, { message: "ID must be a number" }).transform(Number),
});

export function limitQuerySchema(defaultLimit: number, maxLimit = 50) {
  return z.object({
    limit: z.preprocess(safeNumber, z.number().int().min(1).max(maxLimit).default(defaultLimit)),
  });
}

export function safeBoolean(value: unknown): unknown {
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return value;
}

export function csvToArray(raw: unknown): unknown {
  if (raw === undefined || raw === null) return undefined;

  const parts = Array.isArray(raw) ? raw : [raw];
  const items = parts
    .flatMap((part) => (typeof part === "string" ? part.split(",") : part))
    .map((item) => String(item).trim())
    .filter(Boolean);

  return items.length ? items : undefined;
}
