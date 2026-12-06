import { useStore } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import { useDateFormatter } from '@/shared/hooks/useFormatters';
import type { TimelineColumn } from './layoutTree';
import { AXIS_BAR_HEIGHT_CLASS, timelineAxis, type AxisLabelSize } from './timelineAxis';

// Module scope: useDateFormatter memoises on the options object. UTC, because a month is built at UTC midnight.
const FULL: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric', timeZone: 'UTC' };
const SHORT: Intl.DateTimeFormatOptions = { month: 'short', year: 'numeric', timeZone: 'UTC' };
const YEAR: Intl.DateTimeFormatOptions = { year: 'numeric', timeZone: 'UTC' };

const monthDate = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1));

interface TimelineAxisBarProps {
  columns: readonly TimelineColumn[];
}

/**
 * The time axis pinned to the top of the timeline canvas. It follows the canvas sideways from React
 * Flow's viewport but never moves down, and its text keeps one size at any zoom, so the months stay readable on
 * a long lineage. Under it on the right: the months in view and the whole lineage. Rendered inside `ReactFlow`.
 */
function TimelineAxisBar({ columns }: TimelineAxisBarProps) {
  const { t } = useTranslation('appraisal');
  const [x, , zoom] = useStore(s => s.transform);
  const width = useStore(s => s.width);
  const full = useDateFormatter(FULL);
  const short = useDateFormatter(SHORT);
  const year = useDateFormatter(YEAR);

  const axis = timelineAxis(columns, { x, zoom, width });
  const fullOf = (month: string) => full.format(monthDate(month));
  const textOf: Record<Exclude<AxisLabelSize, 'none'>, (month: string) => string> = {
    full: fullOf,
    short: month => short.format(monthDate(month)),
    // The year number alone: Thai would otherwise read "พ.ศ. 2569", too long for a narrow column.
    year: month =>
      year.formatToParts(monthDate(month)).find(part => part.type === 'year')?.value ?? '',
  };

  return (
    // The bar lets the canvas be panned through it; only the labels take the pointer, for their full-date title.
    <div
      role="group"
      aria-label={t('activityTracking.lineage.timeline.axis')}
      className={`pointer-events-none absolute inset-x-0 top-0 z-10 @container border-b border-(--palette-line) bg-(--palette-surface) ${AXIS_BAR_HEIGHT_CLASS}`}
    >
      {axis.columns.map(column =>
        column.label === 'none' ? null : (
          <span
            key={column.month}
            title={fullOf(column.month)}
            className="pointer-events-auto absolute top-0 flex h-full items-center gap-2 px-3 whitespace-nowrap"
            style={{ left: column.labelLeft }}
          >
            <span className="text-sm font-semibold text-(--palette-ink) tabular-nums">
              {textOf[column.label](column.month)}
            </span>
          </span>
        ),
      )}

      {axis.noDateLeft !== null && (
        <span
          className="absolute top-0 flex h-full items-center px-3 text-sm font-semibold whitespace-nowrap text-(--palette-ink-2)"
          style={{ left: axis.noDateLeft }}
        >
          {t('activityTracking.lineage.timeline.noApprovalDate')}
        </span>
      )}

      {axis.inView && axis.lineage && (
        <p className="absolute top-full right-3 mt-2 rounded-full border border-(--palette-line) bg-(--palette-surface) px-3 py-1 text-xs whitespace-nowrap text-(--palette-ink-2) shadow-sm">
          <span className="font-medium text-(--palette-ink)">
            {t('activityTracking.lineage.timeline.range', {
              first: fullOf(axis.inView.first),
              last: fullOf(axis.inView.last),
            })}
          </span>
          {/* Dropped first when the canvas is narrow, so the months in view always fit. */}
          <span className="hidden @min-[48rem]:inline">
            {' · '}
            {t('activityTracking.lineage.timeline.lineage', {
              first: fullOf(axis.lineage.first),
              last: fullOf(axis.lineage.last),
            })}
          </span>
        </p>
      )}
    </div>
  );
}

export default TimelineAxisBar;
