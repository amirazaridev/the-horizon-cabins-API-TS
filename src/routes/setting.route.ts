import { Router } from "express";
import * as settingController from "../controllers/setting.controller.js";
import { protect, restrictTo } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { updateSettingsSchema } from "../validations/setting.validation.js";
import { ADMIN_ROLES, OWNER_ROLES } from "../constants/role.constants.js";

const router = Router();

router.get("/public", settingController.getPublicSettings);

router.use(protect);

router.get("/", restrictTo(...ADMIN_ROLES), settingController.getSettings);
router.patch(
  "/",
  restrictTo(...OWNER_ROLES),
  validate(updateSettingsSchema),
  settingController.updateSettings,
);

export default router;
