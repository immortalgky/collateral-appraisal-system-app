import { useCallback, useEffect, useMemo, useRef, type DragEvent } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  ControlButton,
  MiniMap,
  type EdgeTypes,
  type Node,
  type Edge,
  type Connection,
  type DefaultEdgeOptions,
  useReactFlow,
  useStoreApi,
  getNodesBounds,
  getViewportForBounds,
  useNodesInitialized,
  ConnectionLineType,
  MarkerType,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';

import { protectedStarts } from '../../adapters/toReactFlow';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { DraggableEdge } from './edges/DraggableEdge';
import { nodeTypes } from './nodeTypes';
import { hasOverlappingNodes, isBackEdge } from '../../utils/autoLayout';
import { EDGE_COLORS } from '../../utils/edgeStyle';
import { ACCENT_CLASSES, getActivityVisual } from '../../utils/activityIcons';

const edgeTypes: EdgeTypes = {
  draggable: DraggableEdge,
};

const defaultEdgeOptions: DefaultEdgeOptions = {
  type: 'draggable',
  markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLORS.forward },
};

/** Opening frame: the first stretch of the flow, at a zoom where full cards render. */
const OPENING_FRAME_ZOOM = { min: 0.6, max: 0.85 };

const minimapNodeColor = (node: Node) =>
  ACCENT_CLASSES[getActivityVisual(node.type ?? '').accentColor].hex;

interface WorkflowCanvasProps {
  /**
   * Published version: view only — no node drag, connect, palette drop or delete key here;
   * DraggableEdge reads the same flag from the store (no ×, no waypoint edits) and the
   * PropertyPanel disables its forms. Selection stays enabled so properties can be read.
   */
  readOnly?: boolean;
}

/** Must render inside a `ReactFlowProvider` (the page owns it so toolbar/palette/problems can use `useReactFlow`). */
export function WorkflowCanvas({ readOnly = false }: WorkflowCanvasProps) {
  const { t } = useTranslation('workflowBuilder');
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, fitView, getNodes, setViewport } = useReactFlow();
  const storeApi = useStoreApi();

  const storeNodes = useWorkflowStore(s => s.nodes);
  // React Flow then leaves the only Start, and the edges on it, out of a Delete
  const nodes = useMemo(() => {
    const keep = protectedStarts(storeNodes);
    return keep.size
      ? storeNodes.map(n => (keep.has(n.id) ? { ...n, deletable: false } : n))
      : storeNodes;
  }, [storeNodes]);
  const edges = useWorkflowStore(s => s.edges);
  const hideBackEdges = useWorkflowStore(s => s.hideBackEdges);
  const selectedEdgeId = useWorkflowStore(s => s.selectedEdgeId);
  const onNodesChange = useWorkflowStore(s => s.onNodesChange);
  const onEdgesChange = useWorkflowStore(s => s.onEdgesChange);
  const selectNode = useWorkflowStore(s => s.selectNode);
  const selectEdge = useWorkflowStore(s => s.selectEdge);
  const clearSelection = useWorkflowStore(s => s.clearSelection);
  const requestActivity = useWorkflowStore(s => s.requestActivity);
  const addTransition = useWorkflowStore(s => s.addTransition);
  const reconnectTransition = useWorkflowStore(s => s.reconnectTransition);
  const removeElements = useWorkflowStore(s => s.removeElements);
  const layoutVersion = useWorkflowStore(s => s.layoutVersion);
  const loadVersion = useWorkflowStore(s => s.loadVersion);

  // Fit the whole graph when it is readable at full-card zoom. A graph too wide for that (the live
  // Collateral workflow is 18 ranks) opens at the readable zoom with Start on the left instead of
  // shrinking until the cards are unreadable or centring the middle of the flow.
  const fitReadable = useCallback(() => {
    const all = getNodes();
    if (all.length === 0) return;
    const { width, height } = storeApi.getState();
    const { min, max } = OPENING_FRAME_ZOOM;
    const bounds = getNodesBounds(all);
    const fitsX = bounds.width * min <= width * 0.85;
    const fitsY = bounds.height * min <= height * 0.85;
    if (fitsX && fitsY) {
      void setViewport(getViewportForBounds(bounds, width, height, min, max, 0.15), {
        duration: 400,
      });
      return;
    }
    // Too big for the readable zoom: centre along an axis that fits, pin Start along the one that
    // does not (Start on the left; vertically on Start's own centre).
    const start =
      all.find(n => n.type === 'StartActivity') ??
      all.reduce((a, b) => (b.position.x < a.position.x ? b : a));
    const startMidY = start.position.y + (start.measured?.height ?? 30) / 2;
    void setViewport(
      {
        x: fitsX ? (width - bounds.width * min) / 2 - bounds.x * min : 40 - start.position.x * min,
        y: fitsY
          ? (height - bounds.height * min) / 2 - bounds.y * min
          : height / 2 - startMidY * min,
        zoom: min,
      },
      { duration: 400 },
    );
  }, [getNodes, setViewport, storeApi]);

  // Opening frame after load / Auto layout: readable, not fit-all. Frame the selected card if
  // there is one, otherwise `fitReadable`. Wait for measurement: fitting unmeasured nodes clamps
  // the zoom to maxZoom.
  const nodesInitialized = useNodesInitialized();
  // fit once per layoutVersion: nodesInitialized flips again after an undo or a delete, and the
  // view must not jump then
  const fittedLayout = useRef(useWorkflowStore.getState().layoutVersion);
  useEffect(() => {
    if (layoutVersion === 0 || !nodesInitialized || fittedLayout.current === layoutVersion) return;
    // a reload hands over new node objects first; wait until the nodes themselves are measured
    if (!getNodes().every(n => n.measured?.width && n.measured?.height)) return;
    fittedLayout.current = layoutVersion;
    const { selectedNodeId } = useWorkflowStore.getState();
    const selected = selectedNodeId ? getNodes().filter(n => n.id === selectedNodeId) : [];
    if (selected.length === 0) {
      fitReadable();
      return;
    }
    void fitView({
      nodes: selected,
      minZoom: OPENING_FRAME_ZOOM.min,
      maxZoom: OPENING_FRAME_ZOOM.max,
      padding: 0.15,
      duration: 400,
    });
  }, [layoutVersion, nodesInitialized, nodes, fitView, getNodes, fitReadable]);

  // Once per load: stored positions sized for the old 72px tiles make 240px cards overlap.
  // Read-only → arrange for readability (view-only, never saved). Draft → the author owns the
  // positions and the document stays clean on open: only suggest Auto layout in a toast; the
  // click is a normal undoable edit. Starts at the store's current loadVersion so the previous
  // workflow's load is never checked, and waits until the loaded nodes themselves are measured.
  // a suggestion belongs to one load: drop it when another load arrives or the canvas goes away
  useEffect(() => {
    toast.dismiss('wb-overlap');
    return () => {
      toast.dismiss('wb-overlap');
    };
  }, [loadVersion]);
  const checkedLoad = useRef(useWorkflowStore.getState().loadVersion);
  useEffect(() => {
    if (!nodesInitialized || loadVersion === 0 || checkedLoad.current === loadVersion) return;
    const loaded = getNodes();
    if (!loaded.every(n => n.measured?.width && n.measured?.height)) return;
    checkedLoad.current = loadVersion;
    if (!hasOverlappingNodes(loaded)) return;
    const shownFor = loadVersion;
    if (readOnly) {
      useWorkflowStore.getState().autoLayout();
      toast(t('toasts.arrangedReadOnly'), { icon: 'ℹ️', id: 'wb-overlap' });
    } else {
      toast(
        tst => (
          <span className="flex items-center gap-3">
            {t('toasts.overlapDraft')}
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={() => {
                // only for the load that showed this toast
                if (useWorkflowStore.getState().loadVersion === shownFor) {
                  useWorkflowStore.getState().autoLayout();
                }
                toast.dismiss(tst.id);
              }}
            >
              {t('toolbar.autoLayout')}
            </button>
          </span>
        ),
        { icon: 'ℹ️', id: 'wb-overlap', duration: 8000 },
      );
    }
  }, [loadVersion, nodesInitialized, nodes, readOnly, getNodes, t]);

  // Route-backs toggle: only the `hidden` flag is derived here, and only while hiding, so edge
  // identities stay stable during a node drag (DraggableEdge derives `back` + colour itself).
  // `selected` follows the store's selection, so picking a transition from the Transitions tab
  // highlights it here too (a canvas click already set it through React Flow).
  const posNodes = hideBackEdges ? nodes : null;
  const displayEdges = useMemo(() => {
    const pos = posNodes ? new Map(posNodes.map(n => [n.id, n.position])) : null;
    return edges.map(e => {
      const selected = e.id === selectedEdgeId;
      const hidden = !!pos && isBackEdge(pos.get(e.source), pos.get(e.target));
      if (!!e.selected === selected && !hidden) return e;
      return { ...e, selected, ...(hidden ? { hidden: true } : {}) };
    });
  }, [edges, posNodes, selectedEdgeId]);

  // Keyboard delete: React Flow would dispatch edge removals and the node removal as separate
  // change batches (two undo steps). Do it ourselves in one store action and veto RF's.
  const onBeforeDelete = useCallback(
    async ({ nodes: ns, edges: es }: { nodes: Node[]; edges: Edge[] }) => {
      removeElements(
        ns.map(n => n.id),
        es.map(e => e.id),
      );
      return false;
    },
    [removeElements],
  );

  const onConnect = useCallback(
    (connection: Connection) => addTransition(connection),
    [addTransition],
  );

  const onReconnect = useCallback(
    (oldEdge: Edge, connection: Connection) => reconnectTransition(oldEdge, connection),
    [reconnectTransition],
  );

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => selectNode(node.id),
    [selectNode],
  );

  const onEdgeClick = useCallback(
    (_: React.MouseEvent, edge: Edge) => selectEdge(edge.id),
    [selectEdge],
  );

  const onPaneClick = useCallback(() => clearSelection(), [clearSelection]);

  const onDragOver = useCallback((event: DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: DragEvent) => {
      event.preventDefault();
      if (readOnly) return;

      const type = event.dataTransfer.getData('application/workflow-activity-type');
      if (!type) return;

      const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      requestActivity(type, position);
    },
    [screenToFlowPosition, requestActivity, readOnly],
  );

  return (
    <div ref={reactFlowWrapper} className="workflow-canvas h-full w-full bg-base-200/40">
      <ReactFlow
        nodes={nodes}
        edges={displayEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onReconnect={onReconnect}
        onBeforeDelete={onBeforeDelete}
        onNodeClick={onNodeClick}
        onEdgeClick={onEdgeClick}
        onPaneClick={onPaneClick}
        onDragOver={onDragOver}
        onDrop={onDrop}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={defaultEdgeOptions}
        connectionLineType={ConnectionLineType.Bezier}
        connectionLineStyle={{ stroke: EDGE_COLORS.forward, strokeWidth: 2 }}
        minZoom={0.1}
        maxZoom={1.6}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        edgesReconnectable={!readOnly}
        elementsSelectable
        deleteKeyCode={readOnly ? null : ['Backspace', 'Delete']}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="#CBD5E1" />
        <Controls
          className="!rounded-lg !border !border-base-300 !bg-base-100 !shadow-md overflow-hidden [&>button]:!border-base-300 [&>button]:!bg-base-100 [&>button]:!text-base-content [&>button:hover]:!bg-base-200"
          showInteractive={false}
          showFitView={false}
        >
          {/* Controls runs its own fitView(fitViewOptions) before onFitView, so the built-in
              button always shrinks to the 0.1 minimum zoom; this one uses fitReadable. */}
          <ControlButton
            onClick={fitReadable}
            title={t('toolbarV2.fitView')}
            aria-label={t('toolbarV2.fitView')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 30">
              <path d="M3.692 4.63c0-.53.4-.938.939-.938h5.215V0H4.708C2.13 0 0 2.054 0 4.63v5.216h3.692V4.631zM27.354 0h-5.2v3.692h5.17c.53 0 .984.4.984.939v5.215H32V4.631A4.624 4.624 0 0027.354 0zm.954 24.83c0 .532-.4.94-.939.94h-5.215v3.768h5.215c2.577 0 4.631-2.13 4.631-4.707v-5.139h-3.692v5.139zm-23.677.94c-.531 0-.939-.4-.939-.94v-5.138H0v5.139c0 2.577 2.13 4.707 4.708 4.707h5.138V25.77H4.631z" />
            </svg>
          </ControlButton>
        </Controls>
        <MiniMap
          className="!rounded-lg !border !border-base-300 !bg-base-100 !shadow-md overflow-hidden"
          nodeStrokeWidth={2}
          nodeColor={minimapNodeColor}
          nodeStrokeColor="transparent"
          maskColor="rgba(148,163,184,0.18)"
          pannable
          zoomable
        />
      </ReactFlow>
    </div>
  );
}
