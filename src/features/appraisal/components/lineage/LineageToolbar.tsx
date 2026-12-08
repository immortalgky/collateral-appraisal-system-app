import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '@/shared/components/Button';
import ConfirmDialog from '@/shared/components/ConfirmDialog';
import Icon from '@/shared/components/Icon';
import Input from '@/shared/components/Input';
import type { TableSort } from './lineageModel';
import type { LineageDisplay } from './useLineageView';

/** Above this many nodes, turning the full tree on asks first: the layout of every node takes a while. */
const FULL_TREE_ASK_ABOVE = 500;

// The look of the Activity / Lineage switch in the slide-over header, so one kind of control looks one way.
const TAB_ON = 'h-8 rounded-full bg-primary-700 px-4 text-sm font-medium text-white';
const TAB_OFF =
  'h-8 rounded-full px-4 text-sm font-medium text-(--palette-ink) hover:bg-(--palette-surface-2)';
// The quieter switch for the sort order: a white pill on the grey track.
const SEG_ON =
  'h-7 rounded-full bg-(--palette-surface) px-3 text-xs font-medium text-(--palette-primary-text) shadow-sm';
const SEG_OFF =
  'h-7 rounded-full px-3 text-xs font-medium text-(--palette-ink) hover:bg-(--palette-surface-2)';

const DISPLAYS: LineageDisplay[] = ['tree', 'table'];
const SORTS: TableSort[] = ['lineage', 'date'];

interface LineageToolbarProps {
  display: LineageDisplay;
  tableSort: TableSort;
  query: string;
  fullTree: boolean;
  /** Nodes in the whole lineage, for the full-tree label and confirmation. */
  nodeCount: number;
  onDisplayChange: (display: LineageDisplay) => void;
  onTableSortChange: (sort: TableSort) => void;
  onQueryChange: (query: string) => void;
  /** Enter in the search box: go to the first match. */
  onQuerySubmit: () => void;
  onFullTreeChange: (on: boolean) => void;
}

/**
 * View controls of the lineage: tree or table, the search box (dims cards in the tree, filters rows in the table),
 * in the table the sort order, in the tree the switch that shows every appraisal.
 */
function LineageToolbar({
  display,
  tableSort,
  query,
  fullTree,
  nodeCount,
  onDisplayChange,
  onTableSortChange,
  onQueryChange,
  onQuerySubmit,
  onFullTreeChange,
}: LineageToolbarProps) {
  const { t } = useTranslation('appraisal');
  const [confirming, setConfirming] = useState(false);
  const sortById = useId();

  const toggleFullTree = () => {
    if (!fullTree && nodeCount > FULL_TREE_ASK_ABOVE) setConfirming(true);
    else onFullTreeChange(!fullTree);
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        role="tablist"
        aria-label={t('activityTracking.lineage.toolbar.display')}
        className="inline-flex rounded-full bg-(--palette-surface-3) p-1"
      >
        {DISPLAYS.map(d => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={display === d}
            onClick={() => onDisplayChange(d)}
            className={`cursor-pointer ${display === d ? TAB_ON : TAB_OFF}`}
          >
            {t(`activityTracking.lineage.toolbar.${d}`)}
          </button>
        ))}
      </div>

      <div className="w-56">
        <Input
          value={query}
          onChange={e => onQueryChange(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') onQuerySubmit();
          }}
          placeholder={t('activityTracking.lineage.toolbar.search')}
          aria-label={t('activityTracking.lineage.toolbar.search')}
          leftIcon={<Icon name="magnifying-glass" style="regular" className="text-sm" />}
        />
      </div>

      {display === 'table' && (
        <div className="flex items-center gap-2">
          <span id={sortById} className="text-xs text-(--palette-ink-2)">
            {t('activityTracking.lineage.toolbar.sortBy')}
          </span>
          <div
            role="radiogroup"
            aria-labelledby={sortById}
            className="inline-flex rounded-full bg-(--palette-surface-3) p-1"
          >
            {SORTS.map(s => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={tableSort === s}
                onClick={() => onTableSortChange(s)}
                className={`cursor-pointer ${tableSort === s ? SEG_ON : SEG_OFF}`}
              >
                {t(`activityTracking.lineage.toolbar.sort.${s}`)}
              </button>
            ))}
          </div>
        </div>
      )}

      {display === 'tree' && (
        <Button
          variant="outline"
          size="sm"
          aria-pressed={fullTree}
          onClick={toggleFullTree}
          className="ml-auto cursor-pointer"
        >
          {fullTree
            ? t('activityTracking.lineage.toolbar.hideOthers')
            : t('activityTracking.lineage.toolbar.showAll', { count: nodeCount })}
        </Button>
      )}

      <ConfirmDialog
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          onFullTreeChange(true);
        }}
        variant="primary"
        title={t('activityTracking.lineage.toolbar.confirmFullTree.title')}
        message={t('activityTracking.lineage.toolbar.confirmFullTree.message', {
          count: nodeCount,
        })}
        confirmText={t('activityTracking.lineage.toolbar.confirmFullTree.confirm')}
      />
    </div>
  );
}

export default LineageToolbar;
