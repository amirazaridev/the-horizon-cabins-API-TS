import { Router } from "express";
import * as dashboardController from "../controllers/dashboard.controller.js";
import { protect, restrictTo } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { dashboardSnapshotValidation } from "../validations/dashboard.validation.js";
import { ADMIN_ROLES } from "../constants/role.constants.js";

const router = Router();

router.use(protect, restrictTo(...ADMIN_ROLES));

router.get("/snapshot", validate(dashboardSnapshotValidation), dashboardController.getSnapshot);

export default router;
