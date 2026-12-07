import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '@/shared/components/Button';
import ConfirmDialog from '@/shared/components/ConfirmDialog';
import type { TimelineDate } from './lineageModel';
import type { LineageMode } from './useLineageView';

/** Above this many nodes, turning the full tree on asks first: the layout of every node takes a while. */
const FULL_TREE_ASK_ABOVE = 500;

// The look of the Activity / Lineage switch in ActivityTrackingContent, so one kind of control looks one way.
const TAB_ON = 'h-8 rounded-full bg-primary-700 px-4 text-sm font-medium text-white';
const TAB_OFF =
  'h-8 rounded-full px-4 text-sm font-medium text-(--palette-ink) hover:bg-(--palette-surface-2)';

const MODES: LineageMode[] = ['path', 'timeline'];
const TIMELINE_DATES: TimelineDate[] = ['appraisal', 'approval'];

interface LineageToolbarProps {
  mode: LineageMode;
  timelineDate: TimelineDate;
  fullTree: boolean;
  /** Nodes in the whole lineage, for the full-tree confirmation. */
  nodeCount: number;
  onModeChange: (mode: LineageMode) => void;
  onTimelineDateChange: (by: TimelineDate) => void;
  onFullTreeChange: (on: boolean) => void;
  onReset: () => void;
}

/**
 * View controls of the lineage canvas: path focus / timeline, and in the timeline which date it orders by (an
 * appraisal is often approved weeks after it was appraised, so the two orders can differ), full tree, reset view.
 */
function LineageToolbar({
  mode,
  timelineDate,
  fullTree,
  nodeCount,
  onModeChange,
  onTimelineDateChange,
  onFullTreeChange,
  onReset,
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
        aria-label={t('activityTracking.lineage.toolbar.mode')}
        className="inline-flex rounded-full bg-(--palette-surface-3) p-1"
      >
        {MODES.map(m => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => onModeChange(m)}
            className={`cursor-pointer ${mode === m ? TAB_ON : TAB_OFF}`}
          >
            {t(`activityTracking.lineage.toolbar.${m}`)}
          </button>
        ))}
      </div>

      {mode === 'timeline' && (
        <div className="flex items-center gap-2">
          <span id={sortById} className="text-xs text-(--palette-ink-2)">
            {t('activityTracking.lineage.toolbar.sortBy')}
          </span>
          <div
            role="radiogroup"
            aria-labelledby={sortById}
            className="inline-flex rounded-full bg-(--palette-surface-3) p-1"
          >
            {TIMELINE_DATES.map(by => (
              <button
                key={by}
                type="button"
                role="radio"
                aria-checked={timelineDate === by}
                onClick={() => onTimelineDateChange(by)}
                className={`cursor-pointer ${timelineDate === by ? TAB_ON : TAB_OFF}`}
              >
                {t(`activityTracking.lineage.toolbar.${by}Date`)}
              </button>
            ))}
          </div>
        </div>
      )}

      <Button
        variant={fullTree ? 'primary' : 'outline'}
        size="sm"
        aria-pressed={fullTree}
        onClick={toggleFullTree}
        className="cursor-pointer"
      >
        {t('activityTracking.lineage.toolbar.fullTree')}
      </Button>

      <Button variant="ghost" size="sm" onClick={onReset} className="cursor-pointer">
        {t('activityTracking.lineage.toolbar.reset')}
      </Button>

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
