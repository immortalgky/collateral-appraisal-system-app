import { describe, expect, it } from 'vitest';
import { residualLife } from './residualLife';

describe('residualLife', () => {
  it('is N - n while that is 5 or more', () => {
    expect(residualLife(20, 7, '01')).toBe(13);
    expect(residualLife(20, 15, '01')).toBe(5);
  });

  it('floors to 5 below that', () => {
    expect(residualLife(20, 17, '01')).toBe(5);
    expect(residualLife(20, 40, '01')).toBe(5);
    expect(residualLife(10, 6, null)).toBe(5);
  });

  it('never goes above N: a life span under 5 years floors to N', () => {
    expect(residualLife(3, 10, '01')).toBe(3);
    expect(residualLife(1, 0, '01')).toBe(1);
    expect(residualLife(4, 0, '01')).toBe(4);
    // N = 5 is unchanged.
    expect(residualLife(5, 10, '01')).toBe(5);
  });

  it('does not floor a machine the survey did not find', () => {
    expect(residualLife(20, 25, '03')).toBe(-5);
    expect(residualLife(3, 10, '03')).toBe(-7);
  });

  it('is 0 for no life span, and so gives P = 0 for the caller', () => {
    expect(residualLife(0, 12, '01')).toBe(0);
  });
});
