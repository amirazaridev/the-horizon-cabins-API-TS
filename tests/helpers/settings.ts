import { DEFAULT_SETTINGS } from "../../src/constants/setting.constants.js";
import { deriveSettings, toPricingLimits } from "../../src/cache/setting.store.js";
import type { PricingLimits } from "../../src/types/pricing.types.js";

export const DEFAULT_PRICING_LIMITS: PricingLimits = toPricingLimits(
  deriveSettings(DEFAULT_SETTINGS),
);
