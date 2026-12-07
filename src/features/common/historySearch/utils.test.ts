import { describe, expect, it } from 'vitest';
import { paramsToFormValues } from './urlState';
import { parsePeriodYears, resolvePeriod } from './utils';

describe('parsePeriodYears', () => {
  it('accepts whole years 1-99 only', () => {
    expect(parsePeriodYears('5')).toBe(5);
    expect(parsePeriodYears('0')).toBeNull();
    expect(parsePeriodYears('100')).toBeNull();
    expect(parsePeriodYears('1.5')).toBeNull();
    expect(parsePeriodYears('')).toBeNull();
    expect(parsePeriodYears(undefined)).toBeNull();
  });
});

describe('resolvePeriod', () => {
  const today = new Date(2026, 11, 7);

  it('derives dateFrom from the years', () => {
    expect(resolvePeriod({ period: 'Custom', periodYears: '2', dateFrom: '' }, today)).toEqual({
      period: 'Past3y',
      dateFrom: '2024-12-07',
    });
  });

  it('lets an explicit dateFrom win over the years', () => {
    expect(
      resolvePeriod({ period: 'Custom', periodYears: '2', dateFrom: '2000-01-01' }, today),
    ).toEqual({ period: 'Past3y', dateFrom: '2000-01-01' });
  });

  it('passes a preset period through', () => {
    expect(resolvePeriod({ period: 'Past1y', periodYears: '', dateFrom: '' }, today)).toEqual({
      period: 'Past1y',
    });
  });
});

describe('paramsToFormValues', () => {
  it('falls back to Past3y when Custom has no valid years', () => {
    const { values } = paramsToFormValues(new URLSearchParams('period=Custom&periodYears=abc'));
    expect(values.period).toBe('Past3y');
    expect(values.periodYears).toBe('');
    expect(paramsToFormValues(new URLSearchParams('period=Custom')).values.period).toBe('Past3y');
  });

  it('falls back to Past3y for an unknown period', () => {
    expect(paramsToFormValues(new URLSearchParams('period=bogus')).values.period).toBe('Past3y');
    expect(paramsToFormValues(new URLSearchParams('period=Past2y')).values.period).toBe('Past2y');
  });

  it('keeps a valid Custom period', () => {
    const { values } = paramsToFormValues(new URLSearchParams('period=Custom&periodYears=4'));
    expect(values.period).toBe('Custom');
    expect(values.periodYears).toBe('4');
  });
});
