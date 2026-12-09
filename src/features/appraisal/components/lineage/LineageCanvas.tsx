import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import Icon from '@/shared/components/Icon';
import { useGetAppraisalLineage } from '../../api/appraisal';
import { toFlowEdges, toFlowNodes } from './flowElements';
import LineageDetailPanel from './LineageDetailPanel';
import { LineageFlow } from './LineageFlow';
import LineagePathBar from './LineagePathBar';
import LineageTable from './LineageTable';
import LineageToolbar from './LineageToolbar';
import { layoutTree } from './layoutTree';
import { buildLineageModel, matchesQuery, nodeKey } from './lineageModel';
import { useRootFontSize } from './useRootFontSize';
import { useLineageLabels } from './useLineageLabels';
import { useLineageView } from './useLineageView';

interface LineageCanvasProps {
  /** The selected appraisal: the end of the main path, always drawn and highlighted. */
  appraisalId: string;
  /** "Open tracking" on a node other than the selected one; the host decides where that goes. */
  onOpenActivity: (appraisalId: string) => void;
}

/**
 * The selected appraisal's Appraisal Lineage, as a tree or a table, with the detail panel beside it. Fetches only
 * while mounted; the host mounts it when the user opens the lineage. It only fetches and puts the parts together:
 * view state lives in `useLineageView`, the rules in the pure lineage functions.
 */
function LineageCanvas({ appraisalId, onOpenActivity }: LineageCanvasProps) {
  const { t } = useTranslation(['appraisal', 'common']);
  const { data, isLoading, isError } = useGetAppraisalLineage(appraisalId);
  const labels = useLineageLabels();

  const nodes = useMemo(() => data?.nodes ?? [], [data]);
  const model = useMemo(() => buildLineageModel(nodes), [nodes]);

  // The API's id, not the prop: it is the key the nodes carry, whatever case the URL used.
  const selectedKey = data?.selectedAppraisalId ?? appraisalId;
  const [view, actions] = useLineageView(model, selectedKey);
  const { visible, viewingKey } = view;
  const rootPx = useRootFontSize();
  const positions = useMemo(() => layoutTree(visible, rootPx), [visible, rootPx]);
  // A new root size (density, viewport step) rescales the layout under a camera that did not move: go home.
  // Adjusting state while rendering, not an effect, so no frame is drawn with the old camera.
  const [seenRootPx, setSeenRootPx] = useState(rootPx);
  if (seenRootPx !== rootPx) {
    setSeenRootPx(rootPx);
    // Not before the data is in: `selectedKey` is then still the URL's id, which may differ in case from the API's.
    if (data) actions.goHome();
  }

  const flowNodes = useMemo(
    () =>
      toFlowNodes(
        visible,
        positions,
        model,
        { onPick: actions.pick, onOpenChip: actions.openChip, labels },
        view.query,
      ),
    [visible, positions, model, actions, labels, view.query],
  );
  const flowEdges = useMemo(() => toFlowEdges(visible.edges), [visible]);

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
  const shown = model.byKey.get(shownKey);

  return (
    <div className="flex flex-col gap-3">
      {nodes.length > 0 && (
        <>
          <LineagePathBar
            model={model}
            selectedKey={selectedKey}
            shownKey={shownKey}
            onPick={actions.pick}
          />
          <LineageToolbar
            display={view.display}
            tableSort={view.tableSort}
            query={view.query}
            fullTree={view.fullTree}
            nodeCount={nodes.length}
            onDisplayChange={actions.setDisplay}
            onTableSortChange={actions.setTableSort}
            onQueryChange={actions.setQuery}
            onQuerySubmit={() => {
              // Oldest match first; picking reveals its folded branch and brings it into view.
              const first = model.chronological.find(n => matchesQuery(n, view.query));
              if (first && view.query.trim()) actions.pick(nodeKey(first));
            }}
            onFullTreeChange={actions.setFullTree}
          />
        </>
      )}

      {data.truncated && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-(--palette-ink) dark:border-amber-500/30 dark:bg-amber-500/10"
        >
          {t('activityTracking.lineage.truncated')}
        </div>
      )}

      <div className="flex h-[calc(100vh-16rem-var(--app-footer-h))] min-h-[30rem] overflow-hidden rounded-xl border border-(--palette-line)">
        <div className="relative min-w-0 flex-1">
          {nodes.length === 0 ? (
            <p className="p-6 text-sm text-(--palette-ink-2)">
              {t('activityTracking.lineage.empty')}
            </p>
          ) : view.display === 'tree' ? (
            <ReactFlowProvider>
              <LineageFlow nodes={flowNodes} edges={flowEdges} camera={view.camera} />
            </ReactFlowProvider>
          ) : (
            <LineageTable
              model={model}
              labels={labels}
              sort={view.tableSort}
              query={view.query}
              selectedKey={selectedKey}
              shownKey={shownKey}
              onPick={actions.pick}
            />
          )}
        </div>

        {shown && (
          <LineageDetailPanel
            node={shown}
            model={model}
            isSelected={shownKey === selectedKey}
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
