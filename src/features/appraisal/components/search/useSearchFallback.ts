import { useCallback, useEffect, useState } from 'react';
import { useAppraisalSearchCounts } from '../../api/appraisalSearch';
import { canFallback, fallbackCandidates, pickFallbackField } from './searchFallback';

interface Args<F extends string> {
  searchField: F;
  term: string;
  /** Active filters only (no empty values). */
  filters: Record<string, string>;
}

/**
 * #598 as a small state machine, decided once per decisionKey and never re-decided inside it.
 *
 * 1. The table queries the selected field. The page reports its settled result with `settle`;
 *    0 rows (and a term that may widen) marks the key as zero, rows end it.
 * 2. Only then are the OTHER fields counted (never the selected one). Until they answer, `deciding`.
 * 3. The field is picked once and latched for the key: the user's remembered chip for
 *    [field, term] if it still has rows, else the first candidate with rows. Refetched counts
 *    never change it; `choose` / `back` do. "Back" is remembered for [field, term] on purpose, so
 *    a filter change does not bring the fallback back until the term or field changes.
 *
 * A filter change is a new decisionKey: back to step 1.
 */
export function useSearchFallback<F extends string>({ searchField, term, filters }: Args<F>) {
  const choiceKey = JSON.stringify([searchField, term]);
  const decisionKey = JSON.stringify([searchField, term, filters]);
  const [zeroKey, setZeroKey] = useState<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [latch, setLatch] = useState<{ key: string; field: F | null } | null>(null);
  const [choice, setChoice] = useState<{ key: string; field: F | null } | null>(null);

  useEffect(() => {
    setZeroKey(null);
    setFailedKey(null);
  }, [decisionKey]);
  // A new term or field starts fresh: retyping an earlier term must not restore its old pick.
  useEffect(() => {
    setChoice(null);
    setLatch(null);
  }, [choiceKey]);

  const remembered = choice?.key === choiceKey ? choice.field : undefined;
  const latched = latch?.key === decisionKey ? latch.field : undefined;
  const active = zeroKey === decisionKey && failedKey !== decisionKey;

  const counting = active && remembered !== null && Boolean(term);
  const candidates = fallbackCandidates(searchField);
  // Fresh counts decide; the banner chips read last-known ones so they do not blink on a refetch.
  const counts = useAppraisalSearchCounts(term, candidates, filters, counting, true);
  const lastCounts = useAppraisalSearchCounts(term, candidates, filters, counting);

  let computed: F | null | undefined = null;
  if (active) {
    if (remembered === null) computed = null;
    else if (remembered && counts[remembered] === undefined) computed = undefined;
    else if (remembered && (counts[remembered] ?? 0) > 0) computed = remembered;
    else computed = pickFallbackField(searchField, counts);
  }
  const field = active ? (latched !== undefined ? latched : (computed ?? null)) : null;

  useEffect(() => {
    if (active && latched === undefined && computed !== undefined) {
      setLatch({ key: decisionKey, field: computed });
      // What is shown becomes the preferred candidate, so a filter change re-applies it.
      if (computed) setChoice({ key: choiceKey, field: computed });
    }
  }, [active, latched, computed, decisionKey, choiceKey]);

  const settle = useCallback(
    (count: number) => {
      if (count === 0 && canFallback(term, searchField)) {
        setZeroKey(decisionKey);
      } else {
        setZeroKey(null);
        setLatch(null);
      }
    },
    [decisionKey, term, searchField],
  );
  const fail = useCallback(() => setFailedKey(decisionKey), [decisionKey]);
  const choose = useCallback(
    (f: F | null) => {
      setChoice({ key: choiceKey, field: f });
      setLatch({ key: decisionKey, field: f });
    },
    [choiceKey, decisionKey],
  );

  return {
    /** The fallback field the table shows, or null for the selected one. */
    field,
    counts,
    /** Last-known counts (stale ones included), for display only. */
    lastCounts,
    /** The counts are being asked for now, so `counts` is this decision's, not a cached leftover. */
    counting,
    /** Zero for the selected field and the counts have not said where to look yet. */
    deciding: active && latched === undefined && computed === undefined,
    settle,
    fail,
    choose,
    back: useCallback(() => choose(null), [choose]),
  };
}
