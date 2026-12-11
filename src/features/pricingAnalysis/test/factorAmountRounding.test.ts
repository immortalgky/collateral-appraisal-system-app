import { describe, it, expect } from 'vitest';
import { buildSaleGridAdjustmentFactorAmountRules } from '../adapters/buildSaleAdjustmentGridDerivedRules';
import { buildDirectComparisonAdjustmentFactorAmountRules } from '../adapters/buildDirectComparisonDerivedRules';
import { round2 as roundSale } from '../domain/calculateSaleAdjustmentGrid';
import { round2 as roundDirect } from '../domain/calculateDirectComparison';
import { round2 as roundWqs } from '../domain/calculateWQS';

// total x percent -> amount, as the API's Math.Round(x, 2, AwayFromZero) returns it.
const cases: [number, number, number][] = [
  [92442.5, 1, 924.43],
  [92442.1, 5, 4622.11],
  [92442.5, -1, -924.43],
  [4978600.5, -1, -49786.01],
  [5065997.5, 1, 50659.98],
];

const builders = {
  saleGrid: buildSaleGridAdjustmentFactorAmountRules,
  directComparison: buildDirectComparisonAdjustmentFactorAmountRules,
};

describe.each(Object.entries(builders))('%s factor amount', (_name, build) => {
  it.each(cases)('%s x %s%% = %s', (total, pct, expected) => {
    const [rule] = build({ surveys: [{}] as never, qualitativeRows: [{}] as never });
    // deps = [adjustPercent path, totalSecondRevision path]
    const values: Record<string, number> = { [rule.deps[0]]: pct, [rule.deps[1]]: total };
    const amount = rule.compute({ getValues: (p: string) => values[p] } as never);
    expect(amount).toBe(expected);
  });
});

describe.each([
  ['sale', roundSale],
  ['direct', roundDirect],
  ['wqs', roundWqs],
])('%s round2', (_n, round2) => {
  it('rounds half-cents away from zero', () => {
    expect(round2(924.425)).toBe(924.43);
    expect(round2(-924.425)).toBe(-924.43);
    expect(round2(4622.105)).toBe(4622.11);
  });
  it('maps non-finite to 0', () => {
    expect(round2(NaN)).toBe(0);
    expect(round2('x')).toBe(0);
    expect(round2(Infinity)).toBe(0);
  });
});
