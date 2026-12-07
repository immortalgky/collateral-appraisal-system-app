import { useState } from 'react';

export type TrackingView = 'activity' | 'lineage';

/** What an Activity Tracking panel shows: which tab, and which appraisal. */
export interface TrackingController {
  view: TrackingView;
  setView: (view: TrackingView) => void;
  /** The appraisal shown; another one than `opened` after "open tracking" on a lineage node. */
  shownId: string | null;
  /** Shows that appraisal's activity, as "open tracking" on a lineage node does. */
  showActivityOf: (appraisalId: string) => void;
  /** Back to the appraisal the panel was opened for. */
  backToOpened: () => void;
}

/**
 * The state of an Activity Tracking panel. A host that puts the tabs outside the content (the slide-over header)
 * owns it and passes it down; otherwise the content makes its own. It starts again whenever the panel is opened for
 * another appraisal or on another tab, so switching rows never keeps the last row's lineage.
 *
 * @param opened the appraisal the panel was opened for; null while it is closed.
 */
export function useTrackingController(
  opened: string | null,
  initialView: TrackingView = 'activity',
): TrackingController {
  const seed = `${opened}|${initialView}`;
  const [state, setState] = useState({ seed, view: initialView, other: null as string | null });

  // Adjusting state while rendering, React's way to reset on a changed prop without an effect.
  let current = state;
  if (state.seed !== seed) {
    current = { seed, view: initialView, other: null };
    setState(current);
  }

  return {
    view: current.view,
    setView: view => setState({ ...current, view }),
    shownId: current.other ?? opened,
    showActivityOf: id => setState({ ...current, view: 'activity', other: id }),
    backToOpened: () => setState({ ...current, other: null }),
  };
}
