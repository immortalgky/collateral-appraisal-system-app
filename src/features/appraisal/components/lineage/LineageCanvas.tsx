import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import Icon from '@/shared/components/Icon';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { useGetAppraisalLineage } from '../../api/appraisal';
import { toFlowEdges, toFlowNodes } from './flowElements';
import LineageDetailPanel from './LineageDetailPanel';
import { LineageFlow } from './LineageFlow';
import LineageSearch from './LineageSearch';
import LineageToolbar from './LineageToolbar';
import { layoutTimeline } from './layoutTimeline';
import { layoutTree } from './layoutTree';
import { buildLineageModel } from './lineageModel';
import { useLineageLabels } from './useLineageLabels';
import { useLineageView } from './useLineageView';

interface LineageCanvasProps {
  /** The selected appraisal: the end of the main path, always drawn and highlighted. */
  appraisalId: string;
  onOpenActivity: (appraisalId: string) => void;
}

/**
 * Read-only canvas of the selected appraisal's Appraisal Lineage. Fetches only while
 * mounted; Activity Tracking mounts it when the user switches to the lineage view. It only fetches and puts
 * the parts together: view state lives in `useLineageView`, the rules in the pure lineage functions.
 */
function LineageCanvas({ appraisalId, onOpenActivity }: LineageCanvasProps) {
  const { t } = useTranslation(['appraisal', 'common']);
  const { data, isLoading, isError } = useGetAppraisalLineage(appraisalId);
  const labels = useLineageLabels();

  const nodes = useMemo(() => data?.nodes ?? [], [data]);
  const model = useMemo(() => buildLineageModel(nodes), [nodes]);
  const byKey = model.byKey;

  // The API's id, not the prop: it is the key the nodes carry, whatever case the URL used.
  const selectedKey = data?.selectedAppraisalId ?? appraisalId;
  const [view, actions] = useLineageView(model, selectedKey);
  const { visible, viewingKey } = view;
  const layout = useMemo(
    () =>
      view.mode === 'timeline' ? layoutTimeline(visible, view.timelineDate) : layoutTree(visible),
    [view.mode, view.timelineDate, visible],
  );

  const flowNodes = useMemo(
    () =>
      toFlowNodes(
        visible,
        layout,
        model,
        { onPick: actions.pick, onOpenChip: actions.openChip, labels },
        view.mode === 'timeline' ? view.timelineDate : null,
      ),
    [visible, layout, model, actions, labels, view.mode, view.timelineDate],
  );
  // The focus path stops moving when the user asks the OS for reduced motion.
  const animate = !useMediaQuery('(prefers-reduced-motion: reduce)');
  const flowEdges = useMemo(
    () => toFlowEdges(visible.edges, animate, view.mode === 'timeline' ? layout.positions : null),
    [visible, animate, view.mode, layout],
  );

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Icon
          name="spinner"
          style="solid"
          className="animate-spin text-3xl text-(--palette-primary-text)"
        />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3">
        <Icon
          name="triangle-exclamation"
          style="solid"
          className="text-4xl text-red-400 dark:text-red-300"
        />
        <p className="text-sm text-(--palette-gray-500)">{t('common:status.failedToLoad')}</p>
      </div>
    );
  }

  // The panel is always open: on the viewing node, else on the selected appraisal.
  const shownKey = viewingKey ?? selectedKey;
  const shown = byKey.get(shownKey);

  return (
    <div className="flex flex-col gap-2">
      {nodes.length > 0 && (
        <LineageToolbar
          mode={view.mode}
          timelineDate={view.timelineDate}
          fullTree={view.fullTree}
          nodeCount={nodes.length}
          onModeChange={actions.setMode}
          onTimelineDateChange={actions.setTimelineDate}
          onFullTreeChange={actions.setFullTree}
          onReset={actions.reset}
        />
      )}

      {data.truncated && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-(--palette-ink) dark:border-amber-500/30 dark:bg-amber-500/10"
        >
          {t('activityTracking.lineage.truncated')}
        </div>
      )}

      <div className="flex h-[calc(100vh-14rem)] min-h-[30rem] overflow-hidden rounded-lg border border-(--palette-line)">
        <div className="relative min-w-0 flex-1">
          {nodes.length === 0 ? (
            <p className="p-6 text-sm text-(--palette-ink-2)">
              {t('activityTracking.lineage.empty')}
            </p>
          ) : (
            <>
              <ReactFlowProvider>
                <LineageFlow
                  nodes={flowNodes}
                  edges={flowEdges}
                  camera={view.camera}
                  columns={layout.columns}
                />
              </ReactFlowProvider>
              <LineageSearch
                model={model}
                labels={labels}
                onPick={actions.pick}
                belowAxis={layout.columns.length > 0}
              />
            </>
          )}
        </div>

        {shown && (
          <LineageDetailPanel
            node={shown}
            model={model}
            isSelected={shownKey === selectedKey}
            childrenOpened={view.openedKeys.has(shownKey)}
            onPick={actions.pick}
            onOpenActivity={onOpenActivity}
            labels={labels}
          />
        )}
      </div>
    </div>
  );
}

export default LineageCanvas;
