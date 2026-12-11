import { roundAwayFromZero } from '@/shared/utils/decimalRounding';

export function round2(n: unknown): number {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return roundAwayFromZero(x, 0.01);
}

// Pre-existing implicit-`any` on these three (predates this session's work — not
// touched otherwise). Typed as `number` rather than `unknown` since every current
// caller already passes a coerced number (e.g. `Number(finalValue) || 0` above);
// this is a type annotation only, no behaviour change.
export function floorToTenThousands(num: number) {
  return Math.floor(num / 10000) * 10000;
}

export function floorToThousands(num: number) {
  return Math.floor(num / 1000) * 1000;
}

export function roundToThousand(num: number) {
  return Math.round(num / 1000) * 1000;
}

export const toFiniteNumber = (v: unknown, fallback = 0): number => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;

  if (typeof v === 'string') {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  // If RHF gives you an array (or someone stored a tuple), take the first usable number.
  if (Array.isArray(v)) {
    for (const item of v) {
      const n = toFiniteNumber(item, NaN);
      if (Number.isFinite(n)) return n;
    }
    return fallback;
  }

  return fallback;
};

/**
 * Adjusted value from offering price:
 * - pct > 0 => offeringPrice - offeringPrice * pct/100
 * - else if amt > 0 => offeringPrice - amt
 * - else => offeringPrice
 */
export function calcAdjustedValue(
  offeringPrice: unknown,
  offeringPriceAdjustmentPct: unknown,
  offeringPriceAdjustmentAmt: unknown,
): number {
  const price = Number(offeringPrice);
  if (!Number.isFinite(price) || price === 0) return 0;

  const pct = Number(offeringPriceAdjustmentPct) || 0;
  const amt = Number(offeringPriceAdjustmentAmt) || 0;

  if (pct > 0) return round2(price - (price * pct) / 100);
  if (amt > 0) return round2(amt);
  return round2(price);
}

export function calcAdjustValueFromSellingPrice(
  sellingPriceAdjustmentPct: unknown,
  totalNumberOfYear: unknown,
): number {
  const price = Number(sellingPriceAdjustmentPct);
  if (!Number.isFinite(price) || price === 0) return 0;

  const totalYear = Number(totalNumberOfYear) || 0;

  return round2(price * totalYear);
}

export function calcAdjustedValueFromSellingPrice(
  sellingPrice: unknown,
  numberOfYears: unknown,
  sellingPriceAdjustmentYearPct: unknown,
): number {
  const price = Number(sellingPrice);
  if (!Number.isFinite(price) || price === 0) return 0;

  const years = Number(numberOfYears) || 0;
  const pctPerYear = Number(sellingPriceAdjustmentYearPct) || 0;

  return round2(price + (price * years * pctPerYear) / 100);
}

export function calcDiff(propertyValue: unknown, surveyValue: unknown): number {
  const p = Number(propertyValue) || 0;
  const s = Number(surveyValue) || 0;
  return round2(p - s);
}

export function calcIncreaseDecrease(unitPrice: unknown, diff: unknown): number {
  const price = Number(unitPrice) || 0;
  const d = Number(diff) || 0;
  return round2(price * d);
}

export function calcTotalSecondRevision(
  adjustedValue: unknown,
  buildingValueIncreaseDecrease: unknown,
  landValueIncreaseDecrease: unknown,
): number {
  const a = Number(adjustedValue) || 0;
  const b = Number(buildingValueIncreaseDecrease) || 0;
  const l = Number(landValueIncreaseDecrease) || 0;
  return round2(a + b + l);
}

export function calcSum(values: unknown): number {
  const nums = (Array.isArray(values) ? values : []).map(v => Number(v) || 0);
  return round2(nums.reduce((acc, n) => acc + n, 0));
}

export function calcTotalAdjustValue(totalDiffAmt: unknown, totalSecondRevision: unknown): number {
  const td = Number(totalDiffAmt) || 0;
  const ts = Number(totalSecondRevision) || 0;
  return round2(td + ts);
}

/**
 * NOTE:
 * Weight is percent by input, so no need to (weight / 100).
 */
export function calcWeightedAdjustValue(totalAdjustValue: unknown, weight: unknown): number {
  const v = Number(totalAdjustValue) || 0;
  const w = Number(weight) || 0;
  return round2(v * w);
}

/**
 * Picks the dominant price unit from the calculations.
 * Per row, prefer the offering unit when offering price is set & non-zero,
 * else fall back to the selling unit; the most frequent wins.
 * Mirrors BE PricingCalculationHelper.DetectPriceUnit.
 */
export function detectPriceUnit(calculations: unknown): string | null {
  const rows = Array.isArray(calculations) ? calculations : [];
  if (rows.length === 0) return null;
  const units: string[] = rows
    .map((c: any) =>
      c?.offeringPrice && Number(c.offeringPrice) !== 0
        ? c?.offeringPriceMeasurementUnit
        : c?.sellingPriceMeasurementUnit,
    )
    .filter((u): u is string => typeof u === 'string' && u.length > 0);
  if (units.length === 0) return null;
  const freq = new Map<string, number>();
  for (const u of units) freq.set(u, (freq.get(u) ?? 0) + 1);
  return [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

// detectPriceUnitMixed moved to domain/detectPriceUnitMixed.ts (shared with
// WQS/DC — it was a byte-identical copy in all three domain files).

/**
 * Final-value rounding rule (mirrors BE PricingCalculationHelper.RoundFinalValue):
 *   unit 01/02 (per-Sq.Wa / per-Sq.M) → no rounding (prices are small)
 *   else (e.g. unit 03 total price)   → round to nearest 1,000
 */
export function calcFinalValueRoundedValue(finalValue: unknown, calculations: unknown): number {
  const v = Number(finalValue) || 0;
  const detectedUnit = detectPriceUnit(calculations);
  const isUnitPrice = detectedUnit === 'PerSqWa' || detectedUnit === 'PerSqm';
  return isUnitPrice ? v : roundToThousand(v);
}
