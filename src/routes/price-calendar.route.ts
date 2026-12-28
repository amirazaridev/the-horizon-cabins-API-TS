import { Router } from "express";
import * as priceCalendarController from "../controllers/price-calendar.controller.js";
import { protect, restrictTo } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { rebuildCalendarSchema } from "../validations/price-calendar.validation.js";
import { OWNER_ROLES } from "../constants/role.constants.js";

const router = Router();

router.use(protect);

router.post(
  "/rebuild",
  restrictTo(...OWNER_ROLES),
  validate(rebuildCalendarSchema),
  priceCalendarController.rebuild,
);

export default router;
