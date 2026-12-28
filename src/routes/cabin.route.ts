import { Router } from "express";
import * as cabinController from "../controllers/cabin.controller.js";
import * as priceRuleController from "../controllers/price-rule.controller.js";
import * as priceCalendarController from "../controllers/price-calendar.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { protect, restrictTo } from "../middlewares/auth.middleware.js";
import * as cabinValidation from "../validations/cabin.validation.js";
import * as categoryValidation from "../validations/category.validation.js";
import * as priceRuleValidation from "../validations/price-rule.validation.js";
import * as priceCalendarValidation from "../validations/price-calendar.validation.js";
import * as bookingValidation from "../validations/booking.validation.js";
import { paginationMiddleware } from "../middlewares/pagination.middleware.js";
import { ADMIN_ROLES } from "../constants/role.constants.js";
import { uploadCabinImages } from "../middlewares/upload.middleware.js";

const router = Router();

const requireCabinAdmin = [protect, restrictTo(...ADMIN_ROLES)];

router
  .route("/")
  .get(
    validate(cabinValidation.listCabinsQueryValidation),
    paginationMiddleware,
    cabinController.getAll,
  )
  .post(
    ...requireCabinAdmin,
    uploadCabinImages,
    validate(cabinValidation.createCabinSchema),
    cabinController.createCabin,
  );
router.route("/amenities").get(cabinController.getAllAmenities);

router.get(
  "/last-minute",
  validate(cabinValidation.lastMinuteQueryValidation),
  cabinController.getLastMinute,
);

router.get(
  "/:cabinId/price-calendar",
  validate(priceCalendarValidation.cabinPriceCalendarSchema),
  priceCalendarController.getCabinCalendar,
);

router.get(
  "/:cabinId/price-quote",
  validate(bookingValidation.priceQuoteSchema),
  cabinController.getPriceQuote,
);

router
  .route("/:cabinId/price-rules")
  .get(
    protect,
    restrictTo(...ADMIN_ROLES),
    validate(priceRuleValidation.listCabinPriceRulesSchema),
    priceRuleController.list,
  )
  .post(
    protect,
    restrictTo(...ADMIN_ROLES),
    validate(priceRuleValidation.createCabinPriceRuleSchema),
    priceRuleController.create,
  );

router
  .route("/:id/categories")
  .get(cabinController.getCabinCategories)
  .post(
    ...requireCabinAdmin,
    validate(categoryValidation.assignCategoriesSchema),
    cabinController.setCabinCategories,
  );

router
  .route("/:id/categories/:categoryId")
  .delete(
    ...requireCabinAdmin,
    validate(categoryValidation.cabinCategoryIdParamsSchema),
    cabinController.removeCabinCategory,
  );

router
  .route("/:id")
  .get(validate(cabinValidation.getCabinSchema), cabinController.getCabin)
  .delete(
    ...requireCabinAdmin,
    validate(cabinValidation.deleteCabinSchema),
    cabinController.deleteCabin,
  )
  .patch(
    ...requireCabinAdmin,
    uploadCabinImages,
    validate(cabinValidation.updateCabinSchema),
    cabinController.updateCabin,
  );

export default router;
