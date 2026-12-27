import type {
  PriceRule as PrismaPriceRule,
  PriceRuleKind as PrismaPriceRuleKind,
  PriceRuleType as PrismaPriceRuleType,
} from "../generated/prisma/client.js";

export type RuleType = PrismaPriceRuleType;

export type RuleKind = PrismaPriceRuleKind;

export type PricingRule = Pick<
  PrismaPriceRule,
  "id" | "type" | "kind" | "percent" | "startDate" | "endDate" | "weekdays" | "isActive" | "label"
>;

export interface AppliedRule {
  id: number;
  type: RuleType;
  kind: RuleKind;
  percent: number;
  label: string | null;
}

export interface NightPriceBreakdown {
  basePrice: number;
  discountPercent: number;
  surchargePercent: number;
  finalPrice: number;
  appliedRules: AppliedRule[];
  limitsExceeded: boolean;
}

export interface StayNightPrice extends NightPriceBreakdown {
  date: Date;
}

export interface PricingLimits {
  maxDiscountsPerNight: number;
  maxSurchargesPerNight: number;
  maxTotalDiscountPercent: number;
  maxTotalSurchargePercent: number;
  maxNightlyPrice: number;
  minRegularPrice: number;
  maxRegularPrice: number;
  priceCalendarHorizonDays: number;
  startingPriceWindowDays: number;
  priceRuleMaxFutureDays: number;
}

export type RuleLimitViolationReason = "MAX_COUNT" | "MAX_PERCENT";

export interface RuleLimitViolation {
  type: RuleType;
  reason: RuleLimitViolationReason;
  from: Date;
  to: Date;
  found: number;
  limit: number;
}
