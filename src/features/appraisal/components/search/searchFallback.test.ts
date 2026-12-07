import { describe, expect, it } from 'vitest';
import { containsGlob, isWrappedGlob, pinnedTerm, searchableLength } from '@shared/api/search';
import { canFallback, fallbackCandidates, pickFallbackField } from './searchFallback';

describe('fallback field selection (#598)', () => {
  it('tries all first, then customer, appraisal no., request no., skipping the selected field', () => {
    expect(fallbackCandidates('all')).toEqual(['customerName', 'appraisalNumber', 'requestNumber']);
    expect(fallbackCandidates('appraisalNumber')).toEqual(['all', 'customerName', 'requestNumber']);
  });

  it('picks the first candidate with rows, in order', () => {
    const counts = { customerName: 0, appraisalNumber: 3, requestNumber: 9 };
    expect(pickFallbackField('all', counts)).toBe('appraisalNumber');
    expect(pickFallbackField('all', { ...counts, customerName: 12 })).toBe('customerName');
    // a specific field selected: all comes first
    expect(pickFallbackField('customerName', { all: 4, appraisalNumber: 3 })).toBe('all');
  });

  it('waits while an earlier count loads, and skips a failed one', () => {
    expect(pickFallbackField('all', { appraisalNumber: 3 })).toBeUndefined();
    expect(pickFallbackField('all', { customerName: null, appraisalNumber: 3 })).toBe(
      'appraisalNumber',
    );
  });

  it('returns null when no field has rows', () => {
    expect(
      pickFallbackField('all', { customerName: 0, appraisalNumber: 0, requestNumber: null }),
    ).toBeNull();
  });

  it('only widens a plain term of at least the minimum length', () => {
    expect(canFallback('ทดสอบ', 'all')).toBe(true);
    expect(canFallback('*ทดสอบ', 'all')).toBe(false);
    expect(canFallback('ทด*บ', 'all')).toBe(false);
    expect(canFallback(' ab ', 'all')).toBe(false);
  });

  it('lets a pinned selected field fall back on a starred term, since stars change nothing there', () => {
    expect(canFallback('*ทดสอบ*', 'customerName')).toBe(true);
    expect(canFallback('*ab*', 'customerName')).toBe(false);
  });
});

describe('containsGlob (#597)', () => {
  it('wraps the trimmed term in * so the server matches it anywhere', () => {
    expect(containsGlob(' ทดสอบ ')).toBe('*ทดสอบ*');
  });

  it('completes a half-wrapped glob instead of doubling its stars', () => {
    expect(containsGlob('john*')).toBe('*john*');
    expect(containsGlob('*john')).toBe('*john*');
    expect(containsGlob('*john*')).toBe('*john*');
    expect(containsGlob('* john *')).toBe('*john*');
  });

  it('sends a pinned field the bare term: the server matches anywhere and escapes a trailing *', () => {
    expect(pinnedTerm('*john*')).toBe('john');
    expect(pinnedTerm('john*')).toBe('john');
    expect(pinnedTerm('*john')).toBe('john');
    expect(pinnedTerm('jo*hn')).toBe('jo*hn');
    expect(pinnedTerm('abc* ')).toBe('abc');
    expect(pinnedTerm('* *abc')).toBe('abc');
  });

  it('measures the minimum length without stars and spaces', () => {
    expect(searchableLength('*ab*')).toBe(2);
    expect(searchableLength('***')).toBe(0);
    expect(searchableLength(' *abc* ')).toBe(3);
    expect(searchableLength('jo*hn')).toBe(5);
  });

  it('offers the widen suggestion unless the term is already wrapped', () => {
    expect(isWrappedGlob('*john*')).toBe(true);
    expect(isWrappedGlob('john*')).toBe(false);
    expect(isWrappedGlob('*john')).toBe(false);
    expect(isWrappedGlob('john')).toBe(false);
  });
});
