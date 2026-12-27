export function deriveMaxRegularPrice(maxNightlyPrice: number, surchargePercent: number): number {
  return Math.floor((maxNightlyPrice * 100) / (100 + surchargePercent));
}
