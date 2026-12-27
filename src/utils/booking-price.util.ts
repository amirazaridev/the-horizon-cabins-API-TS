export const MAX_INT32 = 2_147_483_647;

export function sumNightPrices(nightlyPrices: number[]): number | null {
  let total = 0;
  for (const price of nightlyPrices) {
    total += price;
    if (total > MAX_INT32) return null;
  }
  return total;
}

export function fitsInt32(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_INT32;
}
