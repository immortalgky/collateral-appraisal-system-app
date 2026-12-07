import { useEffect, useRef } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  useStore,
  type Edge,
} from '@xyflow/react';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import ExpandChipNode from './ExpandChipNode';
import type { LineageFlowNode } from './flowElements';
import type { TimelineColumn } from './layoutTree';
import LineageNode from './LineageNode';
import MonthSeparatorNode from './MonthSeparatorNode';
import TimelineAxisBar from './TimelineAxisBar';
import type { CameraRequest } from './useLineageView';

// Outside the component: React Flow re-mounts every node when nodeTypes changes identity.
const nodeTypes = {
  lineageCard: LineageNode,
  expandChip: ExpandChipNode,
  monthSeparator: MonthSeparatorNode,
};

/** Camera move length in ms; the camera jumps instead when the user asks the OS for reduced motion. */
const DURATION = 300;
const NODE_ZOOM = 1.5;
/** A canvas resize this soon after a camera move (the detail panel folding or unfolding) moves it again. */
const RESIZE_FOLLOW_MS = 1000;

interface LineageFlowProps {
  nodes: LineageFlowNode[];
  edges: Edge[];
  camera: CameraRequest;
  /** Month columns of the timeline view; empty in the path-focus view, which has no time axis. */
  columns: readonly TimelineColumn[];
}

export function LineageFlow({ nodes, edges, camera, columns }: LineageFlowProps) {
  const { setCenter, fitBounds, fitView } = useReactFlow();
  const width = useStore(s => s.width);
  const duration = useMediaQuery('(prefers-reduced-motion: reduce)') ? 0 : DURATION;
  const applied = useRef<{ seq: number; at: number; width: number } | null>(null);

  useEffect(() => {
    // Until React Flow has measured the canvas (width 0 on the first render) a camera move would centre on
    // a zero-size viewport; the effect runs again once the width is known.
    if (width === 0) return;
    const last = applied.current;
    const isNew = last?.seq !== camera.seq;
    const resizedJustAfter =
      !!last && !isNew && last.width !== width && Date.now() - last.at < RESIZE_FOLLOW_MS;
    if (!isNew && !resizedJustAfter) return;
    applied.current = { seq: camera.seq, at: isNew ? Date.now() : last!.at, width };

    // Positions come from the nodes this render passes in, not React Flow's store, so a node that has
    // just appeared (a chip opened, a list pick) is already placed.
    const ids = new Set([camera.key]);
    if (camera.withChildren) {
      for (const edge of edges) if (edge.source === camera.key) ids.add(edge.target);
    }
    const targets = nodes.filter(n => ids.has(n.id));
    if (targets.length === 0) {
      fitView({ duration });
      return;
    }

    if (targets.length === 1) {
      const [n] = targets;
      setCenter(n.position.x + (n.width ?? 0) / 2, n.position.y + (n.height ?? 0) / 2, {
        zoom: NODE_ZOOM,
        duration,
      });
      return;
    }

    const x = Math.min(...targets.map(n => n.position.x));
    const y = Math.min(...targets.map(n => n.position.y));
    const right = Math.max(...targets.map(n => n.position.x + (n.width ?? 0)));
    const bottom = Math.max(...targets.map(n => n.position.y + (n.height ?? 0)));
    fitBounds({ x, y, width: right - x, height: bottom - y }, { padding: 0.2, duration });
  }, [camera, nodes, edges, width, duration, setCenter, fitBounds, fitView]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      edgesFocusable={false}
      minZoom={0.1}
    >
      <Background />
      <Controls showInteractive={false} />
      <MiniMap pannable zoomable />
      {columns.length > 0 && <TimelineAxisBar columns={columns} />}
    </ReactFlow>
  );
}
