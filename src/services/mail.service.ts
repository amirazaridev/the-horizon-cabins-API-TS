import nodemailer, { type Transporter, type SentMessageInfo } from "nodemailer";
import env from "../config/env.js";
import logger from "../config/logger.js";
import { AppError } from "../utils/AppError.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { ErrorCode } from "../constants/errorCodes.js";

let cachedTransporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (cachedTransporter) return cachedTransporter;

  cachedTransporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
    pool: true,
    maxConnections: 3,
    maxMessages: 100,
  });

  return cachedTransporter;
}

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type SendEmailResult = {
  id: string;
};

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  let info: SentMessageInfo;

  try {
    info = await getTransporter().sendMail({
      from: env.SMTP_FROM,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    logger.error(`SMTP failed to send email to ${input.to}: ${detail}`, {
      to: input.to,
      smtpHost: env.SMTP_HOST,
      smtpPort: env.SMTP_PORT,
      error,
    });
    throw new AppError(
      "Failed to send the verification email. Please try again.",
      HTTP_STATUS.BAD_GATEWAY,
      ErrorCode.OTP_EMAIL_SEND_FAILED,
    );
  }

  const messageId = info.messageId;

  if (!messageId) {
    logger.error("SMTP returned no message id", { to: input.to });
    throw new AppError(
      "Failed to send the verification email. Please try again.",
      HTTP_STATUS.BAD_GATEWAY,
      ErrorCode.OTP_EMAIL_SEND_FAILED,
    );
  }

  logger.info("Verification email sent", { to: input.to, messageId });
  return { id: messageId };
}
