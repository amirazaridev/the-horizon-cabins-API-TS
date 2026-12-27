import cron from "node-cron";
import { cleanupExpiredOtpRecords } from "../services/otp.service.js";
import logger from "../config/logger.js";

const CLEANUP_CRON = "0 4 * * *";

export function startOtpCleanupJob(): void {
  cron.schedule(CLEANUP_CRON, async () => {
    try {
      const removed = await cleanupExpiredOtpRecords();
      if (removed > 0) {
        logger.info(`Cleaned up ${removed} expired OTP record(s)`);
      }
    } catch (error) {
      logger.error("Failed to clean up expired OTP records", { error });
    }
  });
}
