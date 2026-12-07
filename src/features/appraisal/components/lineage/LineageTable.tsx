import { useMemo } from 'react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { useDateFormatter } from '@/shared/hooks/useFormatters';
import LineageStatus from './LineageStatus';
import LineageTag from './LineageTag';
import {
  approvalOf,
  dateOf,
  matchesQuery,
  SHORT_DATE,
  valueIsPending,
  tableRows,
  type LineageLabels,
  type LineageModel,
  type TableSort,
} from './lineageModel';
import { tagsOf } from './lineageStyles';

const TH = 'px-4 py-2.5 text-left text-xs font-semibold text-(--palette-gray-600)';
const TD = 'border-b border-(--palette-line-soft) px-4 py-2';

interface LineageTableProps {
  model: LineageModel;
  labels: LineageLabels;
  sort: TableSort;
  query: string;
  selectedKey: string;
  /** The node the panel shows; its row gets a light fill. */
  shownKey: string;
  onPick: (key: string) => void;
}

/**
 * The lineage as a table. In lineage order a row is indented under its parent, so the table reads like the tree;
 * sorted by date each row says which appraisal it continues from. A row picks its node, like a card.
 */
function LineageTable({
  model,
  labels,
  sort,
  query,
  selectedKey,
  shownKey,
  onPick,
}: LineageTableProps) {
  const { t } = useTranslation('appraisal');
  const formatDate = useDateFormatter(SHORT_DATE);
  const rows = useMemo(
    () => tableRows(model, sort).filter(r => matchesQuery(r.node, query)),
    [model, sort, query],
  );
  // Filtered rows are no longer under their parents, so the indent and elbow would lie.
  const nested = sort === 'lineage' && query.trim() === '';
  const dash = <span className="text-(--palette-ink-3)">—</span>;
  const short = (iso: string | null | undefined) => (iso ? formatDate.format(new Date(iso)) : dash);

  return (
    <div className="absolute inset-0 overflow-auto">
      <table className="w-full text-table">
        <thead className="sticky top-0 z-10 bg-(--palette-surface-2)">
          <tr>
            <th className={TH}>{t('activityTracking.lineage.detail.number')}</th>
            <th className={TH}>{t('activityTracking.lineage.table.typePurpose')}</th>
            <th className={TH}>{t('activityTracking.lineage.detail.date')}</th>
            <th className={TH}>{t('activityTracking.lineage.detail.approvalDate')}</th>
            <th className={TH}>{t('activityTracking.lineage.detail.status')}</th>
            <th className={clsx(TH, 'text-right')}>{t('activityTracking.lineage.table.value')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="px-4 py-6 text-sm text-(--palette-ink-2)">
                {t('activityTracking.lineage.toolbar.noMatch')}
              </td>
            </tr>
          )}
          {rows.map(({ key, node, depth, parent }) => {
            const tags = tagsOf({
              selected: key === selectedKey,
              isRoot: model.rootKeys.has(key),
              isLatest: key === model.latestKey,
            });
            const approval = approvalOf(node);
            const number = node.appraisalNumber ?? t('activityTracking.lineage.legacyBook');
            const type = labels.kind(node) ?? '';
            const purpose = labels.purpose(node.purpose);
            return (
              <tr
                key={key}
                onClick={() => onPick(key)}
                className={clsx(
                  'cursor-pointer hover:bg-(--palette-surface-2)',
                  key === shownKey && 'bg-(--palette-primary-wash)',
                  node.status === 'Cancelled' && 'text-(--palette-ink-2)',
                )}
              >
                <td className={TD}>
                  <span
                    className="inline-flex items-center gap-1.5"
                    // Under its parent in lineage order: one step per generation below the first.
                    style={{
                      paddingLeft: nested ? `${Math.max(0, depth - 1) * 1.2857}rem` : undefined,
                    }}
                  >
                    {nested && depth > 0 && (
                      <span
                        aria-hidden
                        className="-mt-2 h-3 w-2.5 shrink-0 border-b border-l border-(--palette-line-strong)"
                      />
                    )}
                    <button
                      type="button"
                      className="cursor-pointer font-semibold text-(--palette-ink) tabular-nums"
                    >
                      {number}
                    </button>
                    {tags.map(kind => (
                      <LineageTag key={kind} kind={kind} />
                    ))}
                  </span>
                  {sort === 'date' && parent && (
                    <div className="text-xs text-(--palette-ink-2) tabular-nums">
                      {t('activityTracking.lineage.table.continues', {
                        number: parent.appraisalNumber ?? t('activityTracking.lineage.legacyBook'),
                      })}
                    </div>
                  )}
                </td>
                <td className={clsx(TD, 'text-(--palette-ink)')}>
                  {type}
                  {purpose && <span className="text-(--palette-ink-2)"> · {purpose}</span>}
                </td>
                <td className={clsx(TD, 'whitespace-nowrap tabular-nums')}>
                  {short(dateOf(node))}
                </td>
                <td className={clsx(TD, 'whitespace-nowrap tabular-nums')}>
                  {approval.state === 'approved'
                    ? short(approval.date)
                    : approval.state === 'awaiting'
                      ? t('activityTracking.lineage.awaitingApproval')
                      : dash}
                </td>
                <td className={clsx(TD, 'whitespace-nowrap')}>
                  <LineageStatus status={node.status} isLegacyBook={node.isLegacyBook} size="sm" />
                </td>
                <td
                  className={clsx(
                    TD,
                    'text-right font-semibold whitespace-nowrap text-(--palette-ink) tabular-nums',
                  )}
                >
                  {valueIsPending(node) ? (
                    <span className="font-normal text-(--palette-ink-2)">
                      {t('activityTracking.lineage.awaitingApproval')}
                    </span>
                  ) : node.appraisalValue != null ? (
                    Math.round(node.appraisalValue).toLocaleString('en-US')
                  ) : (
                    dash
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default LineageTable;
