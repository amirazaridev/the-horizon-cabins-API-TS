import { AppError } from "../utils/AppError.js";
import { signToken } from "../utils/jwt.utils.js";
import { comparePassword, isPasswordChangedAfter } from "../utils/password.utils.js";
import { prisma } from "../config/database.js";
import * as userRepository from "../repositories/user.repository.js";
import * as guestRepository from "../repositories/guest.repository.js";
import * as userService from "./user.service.js";
import * as otpService from "./otp.service.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { ErrorCode } from "../constants/errorCodes.js";
import { SafeUser } from "../types/user.types.js";
import z from "zod";
import { signupSchema } from "../validations/auth.validation.js";

type SignupInput = z.infer<typeof signupSchema.body>;

export async function login(
  email: string,
  password: string,
): Promise<{ user: SafeUser; token: string }> {
  const user = await userRepository.findUserByEmail(email);

  if (!user)
    throw new AppError(
      "Incorrect email or password",
      HTTP_STATUS.UNAUTHORIZED,
      ErrorCode.INVALID_CREDENTIALS,
    );

  const { password: pw, ...safeUser } = user;

  const reservation = await userService.reserveLoginAttempt(user.id);
  if (!reservation.allowed) {
    throw new AppError(
      "Incorrect email or password",
      HTTP_STATUS.UNAUTHORIZED,
      ErrorCode.INVALID_CREDENTIALS,
    );
  }

  const isPasswordValid = await comparePassword(password, pw);

  if (!isPasswordValid) {
    throw new AppError(
      "Incorrect email or password",
      HTTP_STATUS.UNAUTHORIZED,
      ErrorCode.INVALID_CREDENTIALS,
    );
  }

  if (!user.active) {
    throw new AppError(
      "Your account has been deactivated. Please contact support.",
      HTTP_STATUS.FORBIDDEN,
      ErrorCode.FORBIDDEN,
    );
  }

  await userService.resetLoginAttempts(user.id);

  const token = signToken(user.id, user.role);

  return { user: safeUser, token };
}

export async function signup(input: SignupInput): Promise<{ user: SafeUser; token: string }> {
  const { fullName, verificationToken, ...userData } = input;

  const { recordId } = await otpService.consumeVerificationToken(
    userData.email,
    "signup",
    verificationToken,
  );

  const existing = await userRepository.findUserByEmail(userData.email);
  if (existing) {
    throw new AppError(
      "This email is already registered. Please log in instead.",
      HTTP_STATUS.CONFLICT,
      ErrorCode.DUPLICATE_EMAIL,
    );
  }

  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await userRepository.createUser(userData, tx);
    await guestRepository.createGuest({ fullName, userId: createdUser.id }, tx);
    return createdUser;
  });

  await otpService.invalidateVerificationToken(recordId);

  const token = signToken(user.id, user.role);
  return { user, token };
}

export async function verifyUserFromToken(
  userId: number,
  tokenIssuedAt: number,
): Promise<SafeUser> {
  const currentUser = await userRepository.findUserById(userId);

  if (!currentUser) {
    throw new AppError(
      "The user belonging to this token does no longer exist. Please log in again",
      HTTP_STATUS.UNAUTHORIZED,
      ErrorCode.UNAUTHENTICATED,
    );
  }

  if (!currentUser.active) {
    throw new AppError(
      "Your account has been deactivated. Please contact support.",
      HTTP_STATUS.FORBIDDEN,
      ErrorCode.FORBIDDEN,
    );
  }

  if (isPasswordChangedAfter(currentUser.lastPasswordChange, tokenIssuedAt)) {
    throw new AppError(
      "User recently changed password! Please log in again.",
      HTTP_STATUS.UNAUTHORIZED,
      ErrorCode.UNAUTHENTICATED,
    );
  }

  return currentUser;
}
