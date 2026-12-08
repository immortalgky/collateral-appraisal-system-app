import { useEffect, useRef } from 'react';
import {
  Background,
  BackgroundVariant,
  Panel,
  ReactFlow,
  useReactFlow,
  useStore,
  type Edge,
} from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import Icon from '@/shared/components/Icon';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import ExpandChipNode from './ExpandChipNode';
import type { LineageFlowNode } from './flowElements';
import LineageLegend from './LineageLegend';
import LineageNode from './LineageNode';
import type { CameraRequest } from './useLineageView';

// Outside the component: React Flow re-mounts every node when nodeTypes changes identity.
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const boundsOf = (list: readonly LineageFlowNode[]): Box => {
  const x = Math.min(...list.map(n => n.position.x));
  const y = Math.min(...list.map(n => n.position.y));
  return {
    x,
    y,
    width: Math.max(...list.map(n => n.position.x + (n.width ?? 0))) - x,
    height: Math.max(...list.map(n => n.position.y + (n.height ?? 0))) - y,
  };
};

type View = { x: number; y: number; zoom: number };

/** Whether a box (flow units) lies fully inside the canvas at this view, a small margin in from the edge. */
const isInView = (view: View, box: Box, width: number, height: number) =>
  box.x * view.zoom + view.x >= HOME_PAD / 2 &&
  box.y * view.zoom + view.y >= HOME_PAD / 2 &&
  (box.x + box.width) * view.zoom + view.x <= width - HOME_PAD / 2 &&
  (box.y + box.height) * view.zoom + view.y <= height - HOME_PAD / 2;

/** The view moved just far enough that the box is inside the canvas; unchanged when it already is. */
const shiftToReveal = (view: View, box: Box, width: number, height: number): View => {
  const shift = (start: number, size: number, extent: number, offset: number) => {
    const lo = start * view.zoom + offset;
    const hi = lo + size * view.zoom;
    if (hi > extent - HOME_PAD) return offset - (hi - (extent - HOME_PAD));
    if (lo < HOME_PAD) return offset + (HOME_PAD - lo);
    return offset;
  };
  return {
    zoom: view.zoom,
    x: shift(box.x, box.width, width, view.x),
    y: shift(box.y, box.height, height, view.y),
  };
};

const nodeTypes = { lineageCard: LineageNode, expandChip: ExpandChipNode };

/** Camera move length in ms; the camera jumps instead when the user asks the OS for reduced motion. */
const DURATION = 300;
/** The first view never goes below this zoom, so card text stays readable; the rest of a big lineage is panned to. */
const HOME_MIN_ZOOM = 0.8;
/** Gap between the canvas edge and the top-left card of the first view, and the margin kept around a revealed card. */
const HOME_PAD = 24;
/** Fitting everything never magnifies a small lineage past real size. */
const FIT = { padding: 0.12, maxZoom: 1 } as const;
/** A canvas resize this soon after a camera move (the detail panel folding or unfolding) moves it again. */
const RESIZE_FOLLOW_MS = 1000;

const ZOOM_BUTTON =
  'flex size-8 cursor-pointer items-center justify-center text-(--palette-ink-2) hover:bg-(--palette-surface-2)';

interface LineageFlowProps {
  nodes: LineageFlowNode[];
  edges: Edge[];
  camera: CameraRequest;
}

/** Zoom in, zoom out and fit, bottom right. */
function ZoomControls({ duration }: { duration: number }) {
  const { t } = useTranslation('appraisal');
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  return (
    <Panel position="bottom-right">
      <div className="flex flex-col divide-y divide-(--palette-line-soft) overflow-hidden rounded-lg border border-(--palette-line) bg-(--palette-surface) shadow-sm">
        <button
          type="button"
          aria-label={t('activityTracking.lineage.zoom.in')}
          title={t('activityTracking.lineage.zoom.in')}
          onClick={() => void zoomIn({ duration })}
          className={ZOOM_BUTTON}
        >
          <Icon name="plus" style="solid" className="text-xs" />
        </button>
        <button
          type="button"
          aria-label={t('activityTracking.lineage.zoom.out')}
          title={t('activityTracking.lineage.zoom.out')}
          onClick={() => void zoomOut({ duration })}
          className={ZOOM_BUTTON}
        >
          <Icon name="minus" style="solid" className="text-xs" />
        </button>
        <button
          type="button"
          aria-label={t('activityTracking.lineage.zoom.fit')}
          title={t('activityTracking.lineage.zoom.fit')}
          onClick={() => void fitView({ ...FIT, duration })}
          className={ZOOM_BUTTON}
        >
          <Icon name="expand" style="solid" className="text-xs" />
        </button>
      </div>
    </Panel>
  );
}

export function LineageFlow({ nodes, edges, camera }: LineageFlowProps) {
  const { setCenter, setViewport, fitView, getViewport } = useReactFlow();
  const width = useStore(s => s.width);
  const height = useStore(s => s.height);
  const duration = useMediaQuery('(prefers-reduced-motion: reduce)') ? 0 : DURATION;
  const applied = useRef<{ seq: number; at: number; width: number } | null>(null);

  useEffect(() => {
    // Until React Flow has measured the canvas (size 0 on the first render) a camera move would aim at a
    // zero-size viewport; the effect runs again once the size is known.
    if (width === 0 || height === 0) return;
    const last = applied.current;
    const isNew = last?.seq !== camera.seq;
    const resizedJustAfter =
      !!last && !isNew && last.width !== width && Date.now() - last.at < RESIZE_FOLLOW_MS;
    if (!isNew && !resizedJustAfter) return;
    applied.current = { seq: camera.seq, at: isNew ? Date.now() : last!.at, width };

    // Positions come from the nodes this render passes in, not React Flow's store, so a node that has
    // just appeared (a chip opened, a list pick) is already placed.
    const { target } = camera;
    if (target.kind === 'fit' || nodes.length === 0) {
      void fitView({ ...FIT, duration });
      return;
    }

    if (target.kind === 'home') {
      const all = boundsOf(nodes);
      const reveal = nodes.find(n => n.id === target.reveal);
      // Zoom out, down to the floor, until the row from the left edge to the revealed card fits; with no such
      // card, until everything fits. Only below the floor does the view pan to the card instead.
      const span = reveal ? reveal.position.x + (reveal.width ?? 0) - all.x : all.width;
      const fitZoom = reveal
        ? (width - 2 * HOME_PAD) / span
        : Math.min((width - 2 * HOME_PAD) / span, (height - 2 * HOME_PAD) / all.height);
      const zoom = Math.min(1, Math.max(HOME_MIN_ZOOM, fitZoom));
      let view = { x: HOME_PAD - all.x * zoom, y: HOME_PAD - all.y * zoom, zoom };
      if (reveal) view = shiftToReveal(view, boundsOf([reveal]), width, height);
      void setViewport(view, { duration });
      return;
    }

    const ids = new Set([target.key]);
    if (target.withChildren) {
      for (const edge of edges) if (edge.source === target.key) ids.add(edge.target);
    }
    const targets = nodes.filter(n => ids.has(n.id));
    if (targets.length === 0) return;
    const box = boundsOf(targets);
    const view = getViewport();
    // Already fully on screen: the user is looking at it, so nothing moves.
    if (isInView(view, box, width, height)) return;

    if (targets.length === 1) {
      void setCenter(box.x + box.width / 2, box.y + box.height / 2, { zoom: view.zoom, duration });
      return;
    }
    void fitView({ nodes: targets, padding: 0.2, maxZoom: 1, duration });
  }, [camera, nodes, edges, width, height, duration, setCenter, setViewport, fitView, getViewport]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      edgesFocusable={false}
      minZoom={0.1}
      proOptions={{ hideAttribution: true }}
      // Inline: the library's own stylesheet is unlayered, so a utility class could not override its background.
      style={{ backgroundColor: 'var(--palette-surface-2)' }}
    >
      <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="var(--palette-line)" />
      <Panel position="bottom-left">
        <LineageLegend />
      </Panel>
      <ZoomControls duration={duration} />
    </ReactFlow>
  );
}
