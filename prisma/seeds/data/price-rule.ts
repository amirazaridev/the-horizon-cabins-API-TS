import { addDaysUtc } from "../../../src/utils/date.util.js";
import type { PriceRuleKind, PriceRuleType } from "../../../src/generated/prisma/enums.js";

export interface SamplePriceRule {
  cabinId: number;
  type: PriceRuleType;
  kind: PriceRuleKind;
  percent: number;
  startDate?: Date;
  endDate?: Date;
  weekdays?: number[];
  label: string;
}

export function buildSamplePriceRules(today: Date): SamplePriceRule[] {
  return [
    {
      cabinId: 1,
      type: "discount",
      kind: "dateRange",
      percent: 20,
      startDate: addDaysUtc(today, 5),
      endDate: addDaysUtc(today, 10),
      label: "تخفیف هفته‌ی ویژه",
    },
    {
      cabinId: 2,
      type: "surcharge",
      kind: "weekday",
      percent: 15,
      weekdays: [3, 4, 5],
      label: "افزایش آخر هفته",
    },
    {
      cabinId: 3,
      type: "surcharge",
      kind: "dateRange",
      percent: 25,
      startDate: addDaysUtc(today, 20),
      endDate: addDaysUtc(today, 20),
      label: "تعطیلات رسمی",
    },
    {
      cabinId: 4,
      type: "discount",
      kind: "dateRange",
      percent: 25,
      startDate: today,
      endDate: addDaysUtc(today, 1),
      label: "تخفیف لحظه آخر",
    },
    {
      cabinId: 5,
      type: "discount",
      kind: "dateRange",
      percent: 30,
      startDate: today,
      endDate: addDaysUtc(today, 1),
      label: "تخفیف لحظه آخر",
    },
    {
      cabinId: 6,
      type: "discount",
      kind: "dateRange",
      percent: 15,
      startDate: today,
      endDate: addDaysUtc(today, 1),
      label: "تخفیف لحظه آخر",
    },
  ];
}
