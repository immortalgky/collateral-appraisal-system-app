import { MIN_SEARCH_LENGTH, searchableLength } from '@shared/api/search';

/**
 * Where to look when the selected search field finds nothing (#598): `all` first (it is a candidate
 * only when a specific field is selected), then a fixed order. The selected field is skipped.
 */
export const FALLBACK_ORDER = ['all', 'customerName', 'appraisalNumber', 'requestNumber'] as const;

export const fallbackCandidates = <F extends string>(selected: F): F[] =>
  (FALLBACK_ORDER as readonly string[]).filter(f => f !== selected) as F[];

/**
 * A term the fallback may widen: long enough, and (for All fields) not already a glob the user
 * wrote. A pinned field strips the stars from the query anyway, so they change nothing there.
 */
export const canFallback = (term: string, searchField: string) =>
  searchField === 'all'
    ? !term.includes('*') && term.trim().length >= MIN_SEARCH_LENGTH
    : searchableLength(term) >= MIN_SEARCH_LENGTH;

/**
 * The first candidate with rows. `undefined` while a count ahead of it is still loading (so a later
 * field never shows and then gets replaced), `null` when none has rows. A failed count (null) is
 * skipped.
 */
export function pickFallbackField<F extends string>(
  selected: F,
  counts: Record<string, number | null | undefined>,
): F | null | undefined {
  for (const f of fallbackCandidates(selected)) {
    const c = counts[f];
    if (c === undefined) return undefined;
    if (c !== null && c > 0) return f;
  }
  return null;
}
