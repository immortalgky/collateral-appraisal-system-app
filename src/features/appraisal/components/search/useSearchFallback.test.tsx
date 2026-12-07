import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useSearchFallback } from './useSearchFallback';

type Counts = Record<string, number | null | undefined>;
let counts: Counts = {};
const countsHook = vi.fn(
  (_t: string, _f: readonly string[], _filters: unknown, enabled: boolean) =>
    enabled ? counts : Object.fromEntries(_f.map(f => [f, undefined])),
);
vi.mock('../../api/appraisalSearch', () => ({
  useAppraisalSearchCounts: (...a: [string, readonly string[], unknown, boolean]) =>
    countsHook(...a),
}));

type F = 'all' | 'customerName' | 'appraisalNumber' | 'requestNumber';
const setup = (filters: Record<string, string> = {}, term = 'ทดสอบ') =>
  renderHook(
    (p: { filters: Record<string, string>; term: string }) =>
      useSearchFallback<F>({ searchField: 'all', term: p.term, filters: p.filters }),
    { initialProps: { filters, term } },
  );

beforeEach(() => {
  counts = { customerName: 12, appraisalNumber: 3, requestNumber: 0 };
  countsHook.mockClear();
});

describe('useSearchFallback (#598)', () => {
  it('counts nothing until the selected field has settled at 0', () => {
    const { result } = setup();
    expect(result.current.field).toBeNull();
    expect(result.current.deciding).toBe(false);
    expect(countsHook.mock.calls.every(c => c[3] === false)).toBe(true);
  });

  it('does not fall back when the selected field has rows', () => {
    const { result } = setup();
    act(() => result.current.settle(4));
    expect(result.current.field).toBeNull();
    expect(result.current.deciding).toBe(false);
  });

  it('is deciding while the other counts are pending, then latches the first with rows', () => {
    counts = { customerName: undefined, appraisalNumber: 3, requestNumber: 0 };
    const { result, rerender } = setup();
    act(() => result.current.settle(0));
    expect(result.current.deciding).toBe(true);
    expect(result.current.field).toBeNull();

    counts = { customerName: 12, appraisalNumber: 3, requestNumber: 0 };
    rerender({ filters: {}, term: 'ทดสอบ' });
    expect(result.current.deciding).toBe(false);
    expect(result.current.field).toBe('customerName');

    // refetched counts never change the latched field inside the key
    counts = { customerName: 0, appraisalNumber: 9, requestNumber: 1 };
    rerender({ filters: {}, term: 'ทดสอบ' });
    expect(result.current.field).toBe('customerName');
  });

  it('counts arriving before the list settles decide nothing', () => {
    const { result } = setup();
    expect(result.current.field).toBeNull();
    act(() => result.current.settle(0));
    expect(result.current.field).toBe('customerName');
  });

  it('does not fall back for a glob, and shows no skeleton for it', () => {
    const { result } = setup({}, '*ทดสอบ');
    act(() => result.current.settle(0));
    expect(result.current.field).toBeNull();
    expect(result.current.deciding).toBe(false);
  });

  it('a filter change mid-fallback re-queries the selected field, then ends on rows', () => {
    const { result, rerender } = setup();
    act(() => result.current.settle(0));
    expect(result.current.field).toBe('customerName');

    rerender({ filters: { status: 'Pending' }, term: 'ทดสอบ' });
    expect(result.current.field).toBeNull(); // the table queries the selected field again

    act(() => result.current.settle(5));
    expect(result.current.field).toBeNull();
    expect(result.current.deciding).toBe(false);
  });

  it('a filter change that is still empty falls back again', () => {
    const { result, rerender } = setup();
    act(() => result.current.settle(0));
    rerender({ filters: { status: 'Pending' }, term: 'ทดสอบ' });
    act(() => result.current.settle(0));
    expect(result.current.field).toBe('customerName');
  });

  it('re-applies a chosen chip after a filter change if it still has rows', () => {
    const { result, rerender } = setup();
    act(() => result.current.settle(0));
    act(() => result.current.choose('appraisalNumber'));
    expect(result.current.field).toBe('appraisalNumber');

    rerender({ filters: { status: 'Pending' }, term: 'ทดสอบ' });
    act(() => result.current.settle(0));
    expect(result.current.field).toBe('appraisalNumber');
  });

  it('skips a remembered chip whose count is now 0, and waits while it is unknown', () => {
    const { result, rerender } = setup();
    act(() => result.current.settle(0));
    act(() => result.current.choose('appraisalNumber'));
    counts = { customerName: 12, appraisalNumber: undefined, requestNumber: 0 };
    rerender({ filters: { status: 'Pending' }, term: 'ทดสอบ' });
    act(() => result.current.settle(0));
    expect(result.current.deciding).toBe(true);

    counts = { customerName: 12, appraisalNumber: 0, requestNumber: 0 };
    rerender({ filters: { status: 'Pending' }, term: 'ทดสอบ' });
    expect(result.current.field).toBe('customerName');
  });

  it('Back is remembered for the term: a filter change stays on the empty state, no skeleton', () => {
    const { result, rerender } = setup();
    act(() => result.current.settle(0));
    act(() => result.current.back());
    expect(result.current.field).toBeNull();

    rerender({ filters: { status: 'Pending' }, term: 'ทดสอบ' });
    act(() => result.current.settle(0));
    expect(result.current.field).toBeNull();
    expect(result.current.deciding).toBe(false);
  });

  it('a new term starts fresh, so retyping the old one does not restore its Back', () => {
    const { result, rerender } = setup();
    act(() => result.current.settle(0));
    act(() => result.current.back());
    rerender({ filters: {}, term: 'สมชาย' });
    act(() => result.current.settle(4));
    rerender({ filters: {}, term: 'ทดสอบ' });
    act(() => result.current.settle(0));
    expect(result.current.field).toBe('customerName');
  });

  it('a failed fallback query gives the plain empty state for that key, and a new key retries', () => {
    const { result, rerender } = setup();
    act(() => result.current.settle(0));
    expect(result.current.field).toBe('customerName');
    act(() => result.current.fail());
    expect(result.current.field).toBeNull();
    expect(result.current.deciding).toBe(false);

    rerender({ filters: { status: 'Pending' }, term: 'ทดสอบ' });
    act(() => result.current.settle(0));
    expect(result.current.field).toBe('customerName');
  });

  it('never counts the selected field', () => {
    const { result } = setup();
    act(() => result.current.settle(0));
    expect(countsHook.mock.calls.every(c => !c[1].includes('all'))).toBe(true);
  });

  it('remembers the shown field: a filter change re-applies it while its count is above 0', () => {
    counts = { customerName: 12, appraisalNumber: 3, requestNumber: 0 };
    const { result, rerender } = setup();
    act(() => result.current.settle(0));
    expect(result.current.field).toBe('customerName');
    // a later decision would pick appraisalNumber first if customer were not preferred
    counts = { customerName: 5, appraisalNumber: 9, requestNumber: 0 };
    rerender({ filters: { status: 'Pending' }, term: 'ทดสอบ' });
    act(() => result.current.settle(0));
    expect(result.current.field).toBe('customerName');
  });

  it('drops the remembered field when its count is 0 under the new filter', () => {
    const { result, rerender } = setup();
    act(() => result.current.settle(0));
    counts = { customerName: 0, appraisalNumber: 9, requestNumber: 0 };
    rerender({ filters: { status: 'Pending' }, term: 'ทดสอบ' });
    act(() => result.current.settle(0));
    expect(result.current.field).toBe('appraisalNumber');
  });

  it('falls back from a starred term when the selected field is pinned', () => {
    counts = { all: 7, appraisalNumber: 3, requestNumber: 0 };
    const { result } = renderHook(() =>
      useSearchFallback<F>({ searchField: 'customerName', term: '*ทดสอบ*', filters: {} }),
    );
    act(() => result.current.settle(0));
    expect(result.current.field).toBe('all');
  });
});
