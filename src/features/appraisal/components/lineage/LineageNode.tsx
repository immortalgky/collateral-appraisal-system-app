import { Handle, Position, type NodeProps } from '@xyflow/react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { useDateFormatter } from '@/shared/hooks/useFormatters';
import Badge from '@/shared/components/Badge';
import Icon from '@/shared/components/Icon';
import { CARD_SIZE } from './layoutTree';
import type { LineageCardNode } from './flowElements';
import { timelineDateOf } from './lineageModel';
import { cardClass } from './lineageStyles';

// Edges attach here; the handles are invisible and never connectable (the canvas is read-only).
const HANDLE = 'opacity-0! pointer-events-none!';

/**
 * The calendar day of an API date as UTC midnight. API dates carry no offset ("2026-03-01T00:00:00"); `new Date`
 * would read them as local time and, formatted in UTC, show the day before, outside the card's own column.
 */
const calendarDate = (iso: string) =>
  new Date(
    Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))),
  );

// Module scope: useDateFormatter memoises on the options object. UTC, like the month a column is chosen by, so
// the date on a card always falls in its column.
const CARD_DATE: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
};

/**
 * One appraisal on the lineage canvas. Row 1: the Lineage Root crown, the Latest in Lineage
 * star, the number and the status; row 2: what the appraisal is, or "This appraisal" on the selected one, after
 * its date in the timeline view.
 * Rendered at exactly CARD_SIZE, which the layout spaces the cards by. Colours come from `cardClass`.
 */
function LineageNode({ data }: NodeProps<LineageCardNode>) {
  const { t } = useTranslation('appraisal');
  const { item, onPick, labels, timelineDate } = data;
  const { node, selected, viewing, isRoot, isLatest } = item;
  const formatDate = useDateFormatter(CARD_DATE);
  const iso = timelineDate ? timelineDateOf(node, timelineDate) : null;
  const date = iso ? formatDate.format(calendarDate(iso)) : null;

  const subtitle = node.isLegacyBook
    ? t('activityTracking.lineage.legacyBook')
    : node.inspectionNumber != null
      ? t('activityTracking.lineage.inspection', { number: node.inspectionNumber })
      : (labels.purpose(node.purpose) ?? labels.type(node.appraisalType) ?? '');

  return (
    <>
      {/* Path focus joins bottom to top, the timeline right to left (`toFlowEdges` picks by id). */}
      <Handle
        id="top"
        type="target"
        position={Position.Top}
        isConnectable={false}
        className={HANDLE}
      />
      <Handle
        id="left"
        type="target"
        position={Position.Left}
        isConnectable={false}
        className={HANDLE}
      />
      <button
        type="button"
        onClick={() => onPick(item.key)}
        style={{ width: CARD_SIZE.width, height: CARD_SIZE.height }}
        aria-pressed={viewing}
        aria-current={selected ? 'true' : undefined}
        className={clsx(
          'nodrag flex cursor-pointer flex-col justify-center gap-1 rounded-lg px-3 text-left shadow-sm',
          cardClass(item),
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {/* The icons are decoration; the hidden text names them for screen readers. */}
          {isRoot && (
            <>
              <Icon
                name="crown"
                style="solid"
                className="shrink-0 text-xs text-amber-600 dark:text-amber-400"
              />
              <span className="sr-only">{t('activityTracking.lineage.badge.root')}</span>
            </>
          )}
          {isLatest && (
            <>
              <Icon
                name="star"
                style="solid"
                className="shrink-0 text-xs text-sky-600 dark:text-sky-400"
              />
              <span className="sr-only">{t('activityTracking.lineage.badge.latest')}</span>
            </>
          )}
          <span
            className="min-w-0 truncate text-sm font-semibold text-(--palette-ink)"
            title={node.appraisalNumber ?? undefined}
          >
            {node.appraisalNumber ?? '—'}
          </span>
          {node.isLegacyBook && (
            <span className="shrink-0 rounded bg-(--palette-surface) px-1 text-xs font-medium text-(--palette-ink-2)">
              {t('activityTracking.lineage.legacyTag')}
            </span>
          )}
          {node.status && (
            <Badge
              type="status"
              value={node.status}
              size="xs"
              className="ml-auto shrink-0 whitespace-nowrap"
            />
          )}
        </span>
        {selected ? (
          <span className="flex min-w-0 items-center gap-1.5">
            {date && (
              <span className="shrink-0 text-xs text-(--palette-ink-2) tabular-nums">{date}</span>
            )}
            <Badge tone="teal" size="xs" dot={false} className="whitespace-nowrap">
              {t('activityTracking.lineage.thisAppraisal')}
            </Badge>
          </span>
        ) : (
          <span
            className="truncate text-xs text-(--palette-ink-2)"
            title={date ? `${date} · ${subtitle}` : subtitle}
          >
            {date && <span className="tabular-nums">{date}</span>}
            {date && subtitle && ' · '}
            {subtitle}
          </span>
        )}
      </button>
      <Handle
        id="bottom"
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className={HANDLE}
      />
      <Handle
        id="right"
        type="source"
        position={Position.Right}
        isConnectable={false}
        className={HANDLE}
      />
    </>
  );
}

export default LineageNode;
