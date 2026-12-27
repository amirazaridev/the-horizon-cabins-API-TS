import { z } from "zod";
import { Gender, UserRole } from "../generated/prisma/enums.js";
import { safeNumber } from "../utils/safeParseNumber.js";
import { csvToArray, dateOnlySchema, idParamsSchema, safeBoolean } from "./shared.validation.js";

const PHONE_PATTERN = /^09\d{9}$/;
const NATIONAL_ID_PATTERN = /^\d{10}$/;

const optionalClearableText = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  });

const phoneNumberSchema = optionalClearableText.refine(
  (value) => value === undefined || value === null || PHONE_PATTERN.test(value),
  { message: "Phone number must be 11 digits starting with 09" },
);

const nationalIdSchema = optionalClearableText.refine(
  (value) => value === undefined || value === null || NATIONAL_ID_PATTERN.test(value),
  { message: "National ID must be exactly 10 digits" },
);

const dateOfBirthSchema = z
  .union([dateOnlySchema, z.literal(""), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return value;
  });

const updateProfileBodySchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(3, { message: "Full name must be between 3 and 100 characters" })
    .max(100, { message: "Full name must be between 3 and 100 characters" }),
  phoneNumber: phoneNumberSchema,
  nationalId: nationalIdSchema,
  dateOfBirth: dateOfBirthSchema,
  gender: z.enum(Gender).nullable().optional(),
});

export const updateProfileSchema = { body: updateProfileBodySchema };

type UpdateProfileParsed = z.infer<typeof updateProfileBodySchema>;
export type UpdateProfileInput = Omit<
  UpdateProfileParsed,
  "phoneNumber" | "nationalId" | "dateOfBirth"
> &
  Partial<Pick<UpdateProfileParsed, "phoneNumber" | "nationalId" | "dateOfBirth">>;

const listUsersQuerySchema = z.object({
  page: z.preprocess(safeNumber, z.number().int().min(1).default(1)),
  limit: z.preprocess(safeNumber, z.number().int().min(1).max(100).default(10)),
  q: z.string().trim().min(2).max(100).optional(),
  active: z.preprocess(safeBoolean, z.boolean().optional()),
  roles: z.preprocess(csvToArray, z.array(z.enum(UserRole)).optional()),
});

export const listUsersQueryValidation = { query: listUsersQuerySchema };

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const deleteUserSchema = { params: idParamsSchema };

const updateUserStatusBodySchema = z.object({
  active: z.boolean(),
});

export const updateUserStatusSchema = {
  params: idParamsSchema,
  body: updateUserStatusBodySchema,
};

export type UpdateUserStatusInput = z.infer<typeof updateUserStatusBodySchema>;

const updateUserRoleBodySchema = z.object({
  role: z.enum(UserRole),
});

export const updateUserRoleSchema = {
  params: idParamsSchema,
  body: updateUserRoleBodySchema,
};

export type UpdateUserRoleInput = z.infer<typeof updateUserRoleBodySchema>;
