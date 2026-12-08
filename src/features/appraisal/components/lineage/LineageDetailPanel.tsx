import type { ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import Button from '@/shared/components/Button';
import Icon from '@/shared/components/Icon';
import { useDateFormatter } from '@/shared/hooks/useFormatters';
import type { AppraisalLineageNode } from '../../api/appraisal';
import LineageStatus from './LineageStatus';
import LineageTag from './LineageTag';
import {
  approvalOf,
  dateOf,
  nodeKey,
  pathTo,
  SHORT_DATE,
  valueIsPending,
  type LineageLabels,
  type LineageModel,
} from './lineageModel';
import { tagsOf } from './lineageStyles';

interface LineageDetailPanelProps {
  /** The node the panel shows: the viewing node, else the selected appraisal. */
  node: AppraisalLineageNode;
  model: LineageModel;
  /** True when the node is the selected appraisal: no "open" button then, it is already open. */
  isSelected: boolean;
  /** Steps to another node, like clicking it on the canvas. */
  onPick: (key: string) => void;
  onOpenActivity: (appraisalId: string) => void;
  labels: LineageLabels;
}

/**
 * The lineage detail panel, always shown, starting on the selected appraisal. Top to bottom: who it is (number,
 * tags, status, why it was cancelled, its value, the button that opens its tracking), the dates and kind, the path
 * from the Lineage Root as steps, and the appraisals that continue from it. Steps and rows pick that node.
 */
function LineageDetailPanel({
  node,
  model,
  isSelected,
  onPick,
  onOpenActivity,
  labels,
}: LineageDetailPanelProps) {
  const { t } = useTranslation('appraisal');
  const formatDate = useDateFormatter(SHORT_DATE);
  const key = nodeKey(node);
  const path = pathTo(model, key);
  const children = model.childrenOf.get(key) ?? [];
  const approval = approvalOf(node);
  const dash = <span className="text-(--palette-ink-3)">—</span>;
  const short = (iso: string | null | undefined) => (iso ? formatDate.format(new Date(iso)) : dash);
  const tags = tagsOf({
    selected: isSelected,
    isRoot: model.rootKeys.has(key),
    isLatest: key === model.latestKey,
  });

  const rows: [string, ReactNode][] = [
    [t('activityTracking.lineage.detail.date'), short(dateOf(node))],
    [
      t('activityTracking.lineage.detail.approvalDate'),
      approval.state === 'approved'
        ? short(approval.date)
        : approval.state === 'awaiting'
          ? t('activityTracking.lineage.awaitingApproval')
          : dash,
    ],
    [t('activityTracking.lineage.detail.type'), labels.kind(node) ?? dash],
    [t('activityTracking.lineage.detail.purpose'), labels.purpose(node.purpose) ?? dash],
  ];

  return (
    <aside
      aria-label={t('activityTracking.lineage.detail.title')}
      className="flex w-[23.5rem] shrink-0 flex-col overflow-y-auto border-l border-(--palette-line-soft) bg-(--palette-surface)"
    >
      <div className="flex flex-col gap-2 border-b border-(--palette-line-soft) px-4 pt-4 pb-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-semibold text-(--palette-ink) tabular-nums">
            {node.appraisalNumber ?? t('activityTracking.lineage.legacyBook')}
          </span>
          {tags.map(kind => (
            <LineageTag key={kind} kind={kind} />
          ))}
        </div>
        <LineageStatus
          status={node.status}
          isLegacyBook={node.isLegacyBook}
          size="sm"
          className="self-start"
        />
        {node.cancelReason && (
          <div className="rounded-lg border border-(--palette-line) bg-(--palette-surface-2) px-2.5 py-1.5 text-xs text-(--palette-ink) break-words whitespace-pre-line">
            {t('activityTracking.lineage.detail.cancelReason')}: {node.cancelReason}
          </div>
        )}
        <div className="mt-1">
          <div className="text-xs text-(--palette-ink-2)">
            {t('activityTracking.lineage.detail.value')}
          </div>
          {valueIsPending(node) ? (
            <div className="mt-0.5 flex items-center gap-1.5 text-sm text-(--palette-ink-2)">
              <Icon name="lock" style="solid" className="text-xs" />
              {t('activityTracking.lineage.detail.withheld')}
            </div>
          ) : node.appraisalValue != null ? (
            <div className="text-2xl font-semibold text-(--palette-ink) tabular-nums">
              {Math.round(node.appraisalValue).toLocaleString('en-US')}{' '}
              <span className="text-sm font-normal text-(--palette-ink-2)">
                {t('activityTracking.lineage.detail.baht')}
              </span>
            </div>
          ) : (
            <div className="text-2xl">{dash}</div>
          )}
        </div>
        {node.isLegacyBook ? (
          <p className="text-xs text-(--palette-ink-2)">
            {t('activityTracking.lineage.detail.legacyNote')}
          </p>
        ) : (
          node.appraisalId &&
          !isSelected && (
            <Button
              fullWidth
              onClick={() => onOpenActivity(node.appraisalId!)}
              className="mt-1 cursor-pointer"
            >
              {t('activityTracking.lineage.detail.openActivity')}
            </Button>
          )
        )}
      </div>

      <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1.5 border-b border-(--palette-line-soft) px-4 py-3 text-sm">
        {rows.map(([label, content]) => (
          <div key={label} className="col-span-2 grid grid-cols-subgrid">
            <dt className="text-(--palette-ink-2)">{label}</dt>
            <dd className="min-w-0 break-words text-(--palette-ink) tabular-nums">{content}</dd>
          </div>
        ))}
      </dl>

      <section className="border-b border-(--palette-line-soft) px-4 py-3.5">
        <h3 className="mb-2.5 text-sm font-semibold text-(--palette-ink)">
          {t('activityTracking.lineage.detail.path')}
        </h3>
        <ol className="flex flex-col">
          {path.map((step, i) => {
            const last = i === path.length - 1;
            const stepDate = dateOf(step);
            const number = step.appraisalNumber ?? t('activityTracking.lineage.legacyBook');
            const type = labels.kind(step);
            return (
              <li key={nodeKey(step)} className="flex items-stretch gap-2.5">
                <span aria-hidden className="flex w-2.5 flex-col items-center">
                  <span
                    className={clsx(
                      'mt-1.5 size-2.5 shrink-0 rounded-full',
                      last ? 'bg-primary-700' : 'bg-primary-300',
                    )}
                  />
                  {!last && <span className="min-h-3.5 w-[1.5px] flex-1 bg-primary-200" />}
                </span>
                <button
                  type="button"
                  onClick={() => onPick(nodeKey(step))}
                  aria-label={t('activityTracking.lineage.detail.goTo', { number })}
                  aria-current={last ? 'step' : undefined}
                  className="flex min-w-0 cursor-pointer flex-col pb-2.5 text-left"
                >
                  <span
                    className={clsx(
                      'text-sm tabular-nums',
                      last
                        ? 'font-semibold text-(--palette-primary-text)'
                        : 'font-medium text-(--palette-ink)',
                    )}
                  >
                    {number}
                  </span>
                  <span className="truncate text-xs text-(--palette-ink-2)">
                    {[type, stepDate && formatDate.format(new Date(stepDate))]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="px-4 py-3.5">
        <h3 className="mb-2 text-sm font-semibold text-(--palette-ink)">
          {t('activityTracking.lineage.detail.next')}{' '}
          <span className="font-normal text-(--palette-ink-2) tabular-nums">
            ({children.length})
          </span>
        </h3>
        {children.length === 0 ? (
          <p className="text-xs text-(--palette-ink-2)">
            {t('activityTracking.lineage.detail.noNext')}
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {children.map(child => {
              const number = child.appraisalNumber ?? '';
              const childDate = dateOf(child);
              return (
                <li key={nodeKey(child)}>
                  <button
                    type="button"
                    onClick={() => onPick(nodeKey(child))}
                    aria-label={t('activityTracking.lineage.detail.goTo', { number })}
                    className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-(--palette-surface-2)"
                  >
                    <LineageStatus status={child.status} dotOnly className="shrink-0 px-0!" />
                    <span className="text-sm font-semibold text-(--palette-ink) tabular-nums">
                      {number}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-(--palette-ink-2)">
                      {labels.kind(child)}
                    </span>
                    <span className="text-xs text-(--palette-ink-2) tabular-nums">
                      {childDate && formatDate.format(new Date(childDate))}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </aside>
  );
}

export default LineageDetailPanel;
