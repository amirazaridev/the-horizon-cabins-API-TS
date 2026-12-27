const NUMERIC_STRING = /^[+-]?\d+(\.\d+)?$/;

export function safeNumber(value: unknown): unknown {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (NUMERIC_STRING.test(trimmed)) return Number(trimmed);
  }
  return value;
}
