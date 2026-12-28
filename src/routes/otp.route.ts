import { Router } from "express";
import * as otpController from "../controllers/otp.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { otpRateLimiter } from "../middlewares/rateLimit.middleware.js";
import { requestOtpSchema, verifyOtpSchema } from "../validations/otp.validation.js";

const router = Router();

router.use(otpRateLimiter);

router.post("/request", validate(requestOtpSchema), otpController.requestOtp);
router.post("/verify", validate(verifyOtpSchema), otpController.verifyOtp);

export default router;
