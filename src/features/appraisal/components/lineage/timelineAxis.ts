import type { TimelineColumn } from './layoutTree';

/**
 * On-screen widths a month label needs, in CSS pixels at the 14px root. A full Thai month ("กันยายน 2569") is
 * about 100px and a short one ("ก.ย. 2569") about 64px, plus the label's 12px padding on each side.
 */
const FULL_LABEL_MIN_PX = 132;
const SHORT_LABEL_MIN_PX = 88;
/** A year alone ("2569") with its padding. */
const YEAR_LABEL_PX = 56;

const LABEL_PX: Record<Exclude<AxisLabelSize, 'none'>, number> = {
  full: FULL_LABEL_MIN_PX,
  short: SHORT_LABEL_MIN_PX,
  year: YEAR_LABEL_PX,
};

/**
 * The pinned axis bar's height, and the top of what sits below it on the canvas (the search box): one pair, so
 * the two never overlap.
 */
export const AXIS_BAR_HEIGHT_CLASS = 'h-9';
export const BELOW_AXIS_TOP_CLASS = 'top-12';

/** How much of a month label fits its column; `none` leaves the column unlabelled. */
export type AxisLabelSize = 'full' | 'short' | 'year' | 'none';

export interface AxisColumn {
  /** `YYYY-MM`. */
  month: string;
  /** On-screen left edge and width of the column's band, in pixels from the canvas's left edge. */
  left: number;
  width: number;
  label: AxisLabelSize;
  /** Where the label starts: the band's left edge, held at the canvas's edge while the band runs off it. */
  labelLeft: number;
}

export interface TimelineAxis {
  /** Only the columns at least partly in view. */
  columns: AxisColumn[];
  /** First and last month in view, and of the whole lineage; null when there is no dated column. */
  inView: { first: string; last: string } | null;
  lineage: { first: string; last: string } | null;
  /** Where the label of the no-approval-date column starts; null when that column is absent or out of view. */
  noDateLeft: number | null;
}

/** React Flow's viewport: the flow-space origin's on-screen `x`, the `zoom`, and the canvas `width`. */
export interface AxisViewport {
  x: number;
  zoom: number;
  width: number;
}

/** The label widths above are at the 14px root; labels are rem, so they grow with the root size. */
const rootScale = () =>
  typeof document === 'undefined'
    ? 1
    : (parseFloat(getComputedStyle(document.documentElement).fontSize) || 14) / 14;

const yearOf = (month: string) => month.slice(0, 4);

/**
 * The pinned time axis of the timeline view: where each month column is on screen, how much of
 * its label fits, and which months are in view. Pure; the component formats and draws the labels.
 *
 * A label is full, then short, as the column narrows; below that only a column that starts a year is labelled,
 * with the year, so the axis still reads at a glance. The first column in view always counts as starting a
 * year: without it, the year in view would be unnamed until the next January. A label that would run into the
 * one before it is left out, so labels never overlap however far the user zooms out.
 */
export function timelineAxis(
  columns: readonly TimelineColumn[],
  viewport: AxisViewport,
): TimelineAxis {
  const dated = columns.filter(c => c.month !== '');
  const lineage = dated.length > 0 ? { first: dated[0].month, last: dated.at(-1)!.month } : null;

  const scale = rootScale();
  const fullMin = FULL_LABEL_MIN_PX * scale;
  const shortMin = SHORT_LABEL_MIN_PX * scale;
  const shown: AxisColumn[] = [];
  let previous: string | null = null;
  // The on-screen x where the last drawn label ends; the next label must start at or after it.
  let freeFrom = -Infinity;
  for (const column of dated) {
    const left = column.x * viewport.zoom + viewport.x;
    const width = column.width * viewport.zoom;
    const visible = left + width > 0 && left < viewport.width;
    if (visible) {
      const startsYear =
        shown.length === 0 || (previous !== null && yearOf(previous) !== yearOf(column.month));
      const fits: AxisLabelSize =
        width >= fullMin ? 'full' : width >= shortMin ? 'short' : startsYear ? 'year' : 'none';
      const labelLeft = Math.max(left, 0);
      const label = fits !== 'none' && labelLeft >= freeFrom ? fits : 'none';
      if (label !== 'none') freeFrom = labelLeft + LABEL_PX[label] * scale;
      shown.push({
        month: column.month,
        left,
        width,
        label,
        labelLeft,
      });
    }
    previous = column.month;
  }

  const noDate = columns.find(c => c.noDate);
  const noDateLeft = noDate ? noDate.x * viewport.zoom + viewport.x : null;
  const noDateInView =
    noDateLeft !== null &&
    noDateLeft + noDate!.width * viewport.zoom > 0 &&
    noDateLeft < viewport.width;

  const inView = shown.length > 0 ? { first: shown[0].month, last: shown.at(-1)!.month } : null;
  return {
    columns: shown,
    inView,
    lineage,
    noDateLeft: noDateInView ? Math.max(noDateLeft, 0) : null,
  };
}
