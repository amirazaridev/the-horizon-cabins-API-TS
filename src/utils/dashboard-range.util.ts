import { addDaysUtc, nightsBetween } from "./date.util.js";
import type { CompareMode, DateRange } from "../types/dashboard.types.js";

export function inclusiveDayCount(from: Date, to: Date): number {
  return nightsBetween(from, to) + 1;
}

export function resolveCompareRange(range: DateRange, mode: CompareMode): DateRange | null {
  if (mode === "none") return null;

  if (mode === "prev-year") {
    return {
      from: addDaysUtc(range.from, -365),
      to: addDaysUtc(range.to, -365),
    };
  }

  const length = inclusiveDayCount(range.from, range.to);
  const prevTo = addDaysUtc(range.from, -1);
  const prevFrom = addDaysUtc(prevTo, -(length - 1));

  return { from: prevFrom, to: prevTo };
}
