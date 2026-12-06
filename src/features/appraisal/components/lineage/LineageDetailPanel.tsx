import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Badge from '@/shared/components/Badge';
import Button from '@/shared/components/Button';
import Icon from '@/shared/components/Icon';
import { useDateFormatter } from '@/shared/hooks/useFormatters';
import type { AppraisalLineageNode } from '../../api/appraisal';
import LineageLegend from './LineageLegend';
import { nodeKey, panelSections, type LineageLabels, type LineageModel } from './lineageModel';

/** Children chips shown before "show more", unless the node was opened with its chip. */
const CHILDREN_SHOWN = 6;

// Module scope: useDateFormatter memoises on the options object. Thai gets the Buddhist year.
const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
};

interface LineageDetailPanelProps {
  /** The node the panel shows: the viewing node, else the selected appraisal. */
  node: AppraisalLineageNode;
  model: LineageModel;
  /** True when the node is the selected appraisal: no "Open activity" then, it is already open. */
  isSelected: boolean;
  /** True when the node's "+N" chip was clicked: its children are listed in full. */
  childrenOpened: boolean;
  /** A number chip acts like clicking that node on the canvas: it becomes the viewing node. */
  onPick: (key: string) => void;
  onOpenActivity: (appraisalId: string) => void;
  labels: LineageLabels;
}

/**
 * The lineage detail panel. Always shown, starting on the selected appraisal; a button
 * folds it to a thin rail. Top to bottom: details, then the Children, Lineage Root and Parent sections as
 * number chips (empty sections are left out), then the legend pinned at the bottom.
 */
function LineageDetailPanel({
  node,
  model,
  isSelected,
  childrenOpened,
  onPick,
  onOpenActivity,
  labels,
}: LineageDetailPanelProps) {
  const { t } = useTranslation('appraisal');
  const [collapsed, setCollapsed] = useState(false);
  const formatDate = useDateFormatter(DATE_FORMAT);

  if (collapsed) {
    return (
      <aside
        aria-label={t('activityTracking.lineage.detail.title')}
        className="flex w-10 shrink-0 flex-col items-center border-l border-(--palette-line-soft) bg-(--palette-surface) py-2"
      >
        <PanelToggle
          icon="chevron-left"
          label={t('activityTracking.lineage.detail.expand')}
          expanded={false}
          onClick={() => setCollapsed(false)}
        />
      </aside>
    );
  }

  const key = nodeKey(node);
  const { children, roots, parent } = panelSections(model, key);

  const empty = <span className="text-(--palette-ink-3)">—</span>;
  const value: ReactNode = node.valueWithheld ? (
    <span className="inline-flex items-center gap-1.5 text-(--palette-ink-2)">
      <Icon name="lock" style="solid" className="text-xs" />
      {t('activityTracking.lineage.detail.withheld')}
    </span>
  ) : node.appraisalValue != null ? (
    <span className="tabular-nums">
      {Math.round(node.appraisalValue).toLocaleString('en-US')}{' '}
      {t('activityTracking.lineage.detail.baht')}
    </span>
  ) : (
    empty
  );

  // Not for a cancelled appraisal (never approved) or the Legacy Book (the old system gives no approval date).
  const approvalRow: [string, ReactNode][] =
    node.isLegacyBook || node.status === 'Cancelled'
      ? []
      : [
          [
            t('activityTracking.lineage.detail.approvalDate'),
            node.completedAt ? (
              formatDate.format(new Date(node.completedAt))
            ) : (
              <span className="text-(--palette-ink-2)">
                {t('activityTracking.lineage.detail.awaitingApproval')}
              </span>
            ),
          ],
        ];
  const cancelRow: [string, ReactNode][] = node.cancelReason
    ? [[t('activityTracking.lineage.detail.cancelReason'), node.cancelReason]]
    : [];
  const rows: [string, ReactNode][] = [
    [t('activityTracking.lineage.detail.number'), node.appraisalNumber ?? empty],
    [
      t('activityTracking.lineage.detail.status'),
      node.status ? (
        <Badge type="status" value={node.status} size="sm" className="whitespace-nowrap" />
      ) : (
        empty
      ),
    ],
    // Right under the status, so a cancelled appraisal says why without opening it.
    ...cancelRow,
    [
      t('activityTracking.lineage.detail.date'),
      node.appraisalDate ? formatDate.format(new Date(node.appraisalDate)) : empty,
    ],
    ...approvalRow,
    [t('activityTracking.lineage.detail.value'), value],
    [t('activityTracking.lineage.detail.purpose'), labels.purpose(node.purpose) ?? empty],
    [t('activityTracking.lineage.detail.type'), labels.type(node.appraisalType) ?? empty],
    [t('activityTracking.lineage.detail.inspection'), node.inspectionNumber ?? empty],
  ];

  return (
    <aside
      aria-label={t('activityTracking.lineage.detail.title')}
      className="flex w-72 shrink-0 flex-col border-l border-(--palette-line-soft) bg-(--palette-surface)"
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
        <h3 className="text-sm font-semibold text-(--palette-ink)">
          {t('activityTracking.lineage.detail.title')}
        </h3>
        <PanelToggle
          icon="chevron-right"
          label={t('activityTracking.lineage.detail.collapse')}
          expanded
          onClick={() => setCollapsed(true)}
        />
      </div>

      {/* Only this part scrolls, so the legend stays pinned at the bottom. */}
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4">
        <dl className="grid gap-3">
          {rows.map(([label, content]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-(--palette-ink-2)">{label}</dt>
              <dd className="mt-0.5 text-sm break-words whitespace-pre-line text-(--palette-ink)">
                {content}
              </dd>
            </div>
          ))}
        </dl>

        {node.isLegacyBook ? (
          <p className="text-xs text-(--palette-ink-2)">
            {t('activityTracking.lineage.detail.legacyNote')}
          </p>
        ) : (
          node.appraisalId &&
          !isSelected && (
            <Button
              size="sm"
              onClick={() => onOpenActivity(node.appraisalId!)}
              className="cursor-pointer"
            >
              {t('activityTracking.lineage.detail.openActivity')}
            </Button>
          )
        )}

        {children.length > 0 && (
          <ChipSection
            // A new node, or the same one opened with its chip, starts again from its own fold.
            key={`${key}:${childrenOpened}`}
            title={t('activityTracking.lineage.detail.children', { count: children.length })}
            nodes={children}
            limit={childrenOpened ? undefined : CHILDREN_SHOWN}
            onPick={onPick}
          />
        )}
        {roots.length > 0 && (
          <ChipSection
            title={t('activityTracking.lineage.detail.roots', { count: roots.length })}
            nodes={roots}
            onPick={onPick}
          />
        )}
        {parent && (
          <ChipSection
            title={t('activityTracking.lineage.detail.parent')}
            nodes={[parent]}
            onPick={onPick}
          />
        )}
      </div>

      <LineageLegend />
    </aside>
  );
}

function PanelToggle({
  icon,
  label,
  expanded,
  onClick,
}: {
  icon: string;
  label: string;
  expanded: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={expanded}
      title={label}
      className="flex size-7 cursor-pointer items-center justify-center rounded-md text-(--palette-ink-2) hover:bg-(--palette-surface-3)"
    >
      <Icon name={icon} style="solid" className="text-xs" />
    </button>
  );
}

/** One panel section of number chips; with a `limit`, the rest unfold in place under "show more". */
function ChipSection({
  title,
  nodes,
  limit,
  onPick,
}: {
  title: string;
  nodes: readonly AppraisalLineageNode[];
  limit?: number;
  onPick: (key: string) => void;
}) {
  const { t } = useTranslation('appraisal');
  const [showAll, setShowAll] = useState(false);
  const shown = showAll || limit === undefined ? nodes : nodes.slice(0, limit);
  const rest = nodes.length - shown.length;

  return (
    <section className="grid gap-2">
      <h4 className="text-xs font-semibold text-(--palette-ink-2)">{title}</h4>
      <div className="flex flex-wrap gap-1.5">
        {shown.map(n => {
          const number = n.appraisalNumber ?? t('activityTracking.lineage.legacyBook');
          return (
            <button
              key={nodeKey(n)}
              type="button"
              onClick={() => onPick(nodeKey(n))}
              aria-label={t('activityTracking.lineage.detail.goTo', { number })}
              title={number}
              className="inline-flex h-chip max-w-full cursor-pointer items-center rounded-full border border-(--palette-input-edge) bg-(--form-input-bg) px-3 text-xs font-medium text-(--palette-ink) tabular-nums hover:border-(--palette-input-edge-hover)"
            >
              <span className="truncate">{number}</span>
            </button>
          );
        })}
      </div>
      {rest > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="cursor-pointer justify-self-start text-xs font-medium text-(--palette-primary-text) hover:underline"
        >
          {t('activityTracking.lineage.detail.showMore', { count: rest })}
        </button>
      )}
    </section>
  );
}

export default LineageDetailPanel;
