import { roundAwayFromZero } from '@/shared/utils/decimalRounding';

export function round2(n: unknown): number {
  const x = Number(n) || 0;
  if (!Number.isFinite(x)) return 0;
  return roundAwayFromZero(x, 0.01);
}

export function floorToThousands(n: unknown) {
  const x = Number(n) || 0;
  return Math.floor(x / 1000) * 1000;
}

export function floorToTenThousands(n: unknown) {
  const x = Number(n) || 0;
  return Math.floor(x / 10000) * 10000;
}

export function roundToThousand(n: unknown) {
  const x = Number(n) || 0;
  return Math.round(x / 1000) * 1000;
}

/**
 * Picks the dominant price unit from a list of WQS calculation rows.
 * Mirrors BE WqsCalculationService.DetectPriceUnit — per row, prefer the
 * offering unit when offering price is non-zero, else the selling unit;
 * the most frequent wins. Returns null when no usable unit found.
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

// detectPriceUnitMixed moved to domain/detectPriceUnitMixed.ts (shared with SAG/DC
// — it was a byte-identical copy in all three domain files).

export function calcWeightedScore(weight: unknown, score: unknown) {
  const w = Number(weight) || 0;
  const s = Number(score) || 0;
  return round2(w * s);
}

export function calcWeightedScoreByProportion(
  score: unknown,
  weightedIntensity: unknown,
  maxScore: unknown,
) {
  const s = Number(score) || 0;
  const ms = Number(maxScore) || 1; // max score must more than 1, to avoid devided by zero
  const wt = Number(weightedIntensity) || 0;

  if (ms == 0) return 0;

  return round2((wt * s) / ms);
}

export function calcSum(values: unknown): number {
  const nums = (Array.isArray(values) ? values : []).map(v => Number(v) || 0);
  return round2(nums.reduce((acc, n) => acc + n, 0));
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

export const toNumberArray = (arr: unknown[], fallback = 0): number[] =>
  arr.map(v => toFiniteNumber(v, fallback));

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
