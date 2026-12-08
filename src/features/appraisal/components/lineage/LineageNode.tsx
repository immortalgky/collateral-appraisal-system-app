import { Handle, Position, type NodeProps } from '@xyflow/react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import Icon from '@/shared/components/Icon';
import { useDateFormatter } from '@/shared/hooks/useFormatters';
import type { LineageCardNode } from './flowElements';
import LineageStatus from './LineageStatus';
import LineageTag from './LineageTag';
import { dateOf, SHORT_DATE, valueIsPending } from './lineageModel';
import { cardClass, tagsOf } from './lineageStyles';

// Edges attach here; the handles are invisible and never connectable (the canvas is read-only).
const HANDLE = 'opacity-0! pointer-events-none!';

/**
 * One appraisal on the lineage canvas, three lines: the number and its status (the AS400 tag stands in for the
 * status of a Legacy Book); what kind of appraisal it is; its date and its value, or a lock while the value is
 * withheld. The tags (this appraisal, lineage root, latest) sit on the top edge.
 * It fills the box the layout gave it (rem sized). Colours come from `cardClass`.
 */
function LineageNode({ data }: NodeProps<LineageCardNode>) {
  const { t } = useTranslation('appraisal');
  const { item, onPick, labels, dimmed } = data;
  const { node, selected, viewing } = item;
  const formatDate = useDateFormatter(SHORT_DATE);
  const iso = dateOf(node);
  const date = iso ? formatDate.format(new Date(iso)) : null;

  const type = labels.kind(node) ?? '';
  const tags = tagsOf(item);

  return (
    <>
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
        aria-pressed={viewing}
        aria-current={selected ? 'true' : undefined}
        title={[node.appraisalNumber, type, labels.purpose(node.purpose)]
          .filter(Boolean)
          .join(' · ')}
        className={clsx(
          'nodrag relative flex size-full cursor-pointer flex-col justify-center gap-0.5 rounded-xl px-3 py-2.5 text-left transition-[box-shadow,opacity] motion-reduce:transition-none',
          cardClass(item),
          dimmed && 'opacity-30',
        )}
      >
        {tags.length > 0 && (
          <span className="absolute -top-2.5 left-2.5 flex gap-1">
            {tags.map(kind => (
              <LineageTag key={kind} kind={kind} />
            ))}
          </span>
        )}
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            className="min-w-0 truncate text-sm font-semibold text-(--palette-ink) tabular-nums"
            title={node.appraisalNumber ?? undefined}
          >
            {node.appraisalNumber ?? '—'}
          </span>
          {node.isLegacyBook && (
            <span className="shrink-0 rounded border border-(--palette-line-strong) bg-(--palette-surface) px-1 text-xs text-(--palette-ink-2)">
              {t('activityTracking.lineage.legacyTag')}
            </span>
          )}
          <LineageStatus
            status={node.status}
            size="sm"
            className="ml-auto shrink-0 px-0! whitespace-nowrap"
          />
        </span>
        <span className="truncate text-xs text-(--palette-ink-2)">{type}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-xs whitespace-nowrap">
          <span className="shrink-0 text-(--palette-ink-2) tabular-nums">{date}</span>
          {valueIsPending(node) ? (
            <span className="ml-auto inline-flex min-w-0 items-center gap-1 text-(--palette-ink-2)">
              <Icon name="lock" style="solid" className="shrink-0 text-xs" />
              <span className="truncate">{t('activityTracking.lineage.awaitingApproval')}</span>
            </span>
          ) : (
            (node.appraisalValue != null || node.valueWithheld) && (
              <span className="ml-auto min-w-0 truncate font-semibold text-(--palette-ink) tabular-nums">
                {node.appraisalValue != null
                  ? Math.round(node.appraisalValue).toLocaleString('en-US')
                  : '—'}
              </span>
            )
          )}
        </span>
      </button>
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
