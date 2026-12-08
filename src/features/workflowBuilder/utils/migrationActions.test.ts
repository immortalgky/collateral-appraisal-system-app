import { describe, expect, it } from 'vitest';
import { classifyRows, effectiveAction, summarizeActions } from './migrationActions';

describe('effectiveAction', () => {
  it('defaults Safe to bump and Unsafe/unknown to skip', () => {
    expect(effectiveAction(undefined, 'Safe')).toEqual({ kind: 'bump' });
    expect(effectiveAction(undefined, 'Unsafe')).toEqual({ kind: 'skip' });
    expect(effectiveAction(undefined, undefined)).toEqual({ kind: 'skip' });
  });
  it('a stored bump on a row that is no longer Safe counts as skip', () => {
    expect(effectiveAction({ kind: 'bump' }, 'Unsafe')).toEqual({ kind: 'skip' });
    expect(effectiveAction({ kind: 'bump' }, undefined)).toEqual({ kind: 'skip' });
    expect(
      summarizeActions(['a'], { a: 'Unsafe' }, { a: { kind: 'bump' } }).safeInstanceIds,
    ).toEqual([]);
  });

  it('keeps an explicit pick', () => {
    expect(effectiveAction({ kind: 'skip' }, 'Safe')).toEqual({ kind: 'skip' });
  });
});

describe('summarizeActions', () => {
  const classes = { a: 'Safe', b: 'Safe', c: 'Unsafe', d: 'Unsafe' } as const;

  it('counts and sends untouched Safe rows', () => {
    const s = summarizeActions(['a', 'b', 'c', 'd'], classes, {});
    expect(s).toEqual({ bump: 2, skip: 2, safeInstanceIds: ['a', 'b'] });
  });

  it('honours a pin on a Safe row', () => {
    const s = summarizeActions(['a', 'b', 'c'], classes, { a: { kind: 'skip' } });
    expect(s).toEqual({ bump: 1, skip: 2, safeInstanceIds: ['b'] });
  });

  it('never defaults an unclassified row to migrate (sample is capped / report may be absent)', () => {
    expect(summarizeActions(['a', 'x', 'y'], { a: 'Safe' }, {})).toEqual({
      bump: 1,
      skip: 2,
      safeInstanceIds: ['a'],
    });
    expect(summarizeActions(['x', 'y'], {}, {})).toEqual({ bump: 0, skip: 2, safeInstanceIds: [] });
  });
});

describe('classifyRows', () => {
  const sample = [{ instanceId: 's', classification: 'Unsafe' as const }] as never;

  it("prefers the row's impact, falls back to the sample, leaves the rest unclassified", () => {
    const c = classifyRows(
      [
        { id: 'a', impact: 'Safe' },
        { id: 's', impact: null },
        { id: 'u', impact: 'Unsafe' },
        { id: 'x', impact: null },
        { id: 'y' },
      ],
      sample,
    );
    expect(c).toEqual({ a: 'Safe', s: 'Unsafe', u: 'Unsafe' });
  });

  it('a Safe row outside the sample defaults to migrate; an unclassified one stays pinned', () => {
    const rows = [
      { id: 'a', impact: 'Safe' as const },
      { id: 'x', impact: null },
    ];
    const s = summarizeActions(['a', 'x'], classifyRows(rows, []), {});
    expect(s).toEqual({ bump: 1, skip: 1, safeInstanceIds: ['a'] });
  });
});
