import { Router } from "express";
import * as priceRuleController from "../controllers/price-rule.controller.js";
import { protect, restrictTo } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import * as priceRuleValidation from "../validations/price-rule.validation.js";
import { ADMIN_ROLES, OWNER_ROLES } from "../constants/role.constants.js";

const router = Router();

router.use(protect);

router.post(
  "/bulk",
  restrictTo(...OWNER_ROLES),
  validate(priceRuleValidation.bulkCreatePriceRulesSchema),
  priceRuleController.bulkCreate,
);

router.get(
  "/:id/history",
  restrictTo(...ADMIN_ROLES),
  validate(priceRuleValidation.priceRuleIdSchema),
  priceRuleController.history,
);

router
  .route("/:id")
  .patch(
    restrictTo(...ADMIN_ROLES),
    validate(priceRuleValidation.updatePriceRuleSchema),
    priceRuleController.update,
  )
  .delete(
    restrictTo(...OWNER_ROLES),
    validate(priceRuleValidation.priceRuleIdSchema),
    priceRuleController.remove,
  );

export default router;
