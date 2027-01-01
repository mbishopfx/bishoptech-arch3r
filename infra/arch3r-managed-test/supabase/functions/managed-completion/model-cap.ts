export const MAX_OUTPUT_USD_PER_MILLION = 6.5;

/** OpenRouter `pricing.completion` is USD per token. Allow only prices under $6.50 per million. */
export function completionPriceAllowed(perToken: unknown): boolean {
  const value = typeof perToken === "number" ? perToken : typeof perToken === "string" ? Number(perToken) : Number.NaN;
  return Number.isFinite(value) && value >= 0 && value * 1_000_000 < MAX_OUTPUT_USD_PER_MILLION;
}
