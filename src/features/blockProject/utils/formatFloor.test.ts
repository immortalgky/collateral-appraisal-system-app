import { describe, expect, it } from 'vitest';

import { formatFloor } from './formatFloor';

describe('formatFloor', () => {
  it('prints the name alone when there is no level or it equals the name', () => {
    expect(formatFloor('12', 12)).toBe('12');
    expect(formatFloor('12A', null)).toBe('12A');
    expect(formatFloor('12A', undefined)).toBe('12A');
  });

  it('adds the level in brackets when it differs from the name', () => {
    expect(formatFloor('12A', 13)).toBe('12A (13)');
    expect(formatFloor('14', 13)).toBe('14 (13)');
  });

  it('is null without a name', () => {
    expect(formatFloor(null, 13)).toBeNull();
    expect(formatFloor('', 13)).toBeNull();
  });
});
