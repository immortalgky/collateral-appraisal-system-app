import dagre from 'dagre';
import type { Node, Edge } from '@xyflow/react';
import type { Activity } from '../types';
import { BACK_PORTS, getHandleIds } from './activityHandles';

// Fallback for nodes React Flow has not measured yet (first render / tests).
const CARD_WIDTH = 240;
const CARD_BASE_HEIGHT = 90;
const PORT_ROW_HEIGHT = 24;
const BACK_SLACK = 60;

/**
 * Card size when React Flow has not measured it: a card grows one row per outcome port
 * (a Routing / Switch node with many ports is several times taller than a Task), Start / End
 * are small pills.
 */
export function estimateNodeSize(node: Node): { width: number; height: number } {
  const type = String(node.type ?? '');
  if (type === 'StartActivity' || type === 'EndActivity') return { width: 100, height: 30 };
  const ports = getHandleIds(node.data as unknown as Activity).length;
  return { width: CARD_WIDTH, height: CARD_BASE_HEIGHT + PORT_ROW_HEIGHT * Math.max(ports, 1) };
}

/**
 * Layout size of a node. Start / End pills and cards measured at full size (width ≈ CARD_WIDTH)
 * use the measurement, which is the truth. An unmeasured or compact card (zoomed out, so a
 * measurement taken then is too small for 100%) uses the larger of the measurement and the
 * estimate.
 */
function layoutSize(n: Node): { width: number; height: number } {
  const f = estimateNodeSize(n);
  const w = n.measured?.width ?? n.width;
  const h = n.measured?.height ?? n.height;
  const pill = n.type === 'StartActivity' || n.type === 'EndActivity';
  if (w !== undefined && h !== undefined && (pill || w >= CARD_WIDTH - 10)) {
    return { width: w, height: h };
  }
  return { width: Math.max(w ?? 0, f.width), height: Math.max(h ?? 0, f.height) };
}

/** Any two cards intersecting (by `layoutSize`). */
export function hasOverlappingNodes(nodes: Node[]): boolean {
  const boxes = nodes.map(n => {
    const { width, height } = layoutSize(n);
    return {
      x1: n.position.x,
      y1: n.position.y,
      x2: n.position.x + width,
      y2: n.position.y + height,
    };
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2) return true;
    }
  }
  return false;
}

/**
 * dagre LR over the node sizes (`layoutSize`), ranked on forward edges only: route-back
 * ports are skipped up front, and a second pass also drops any edge that still
 * points at a node left of its source, so loops do not stretch the ranks.
 * Waypoints are cleared — the auto layout is the opt-out of hand routing.
 */
export function getLayoutedNodes<T extends Record<string, unknown> = Record<string, unknown>>(
  nodes: Node<T>[],
  edges: Edge[],
  direction: 'TB' | 'LR' = 'LR',
): { nodes: Node<T>[]; edges: Edge[] } {
  const size = (n: Node<T>) => layoutSize(n);
  const ids = new Set(nodes.map(n => n.id));
  const candidates = edges.filter(
    e => ids.has(e.source) && ids.has(e.target) && !BACK_PORTS.has(e.sourceHandle ?? ''),
  );

  const run = (ranked: Edge[]) => {
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: direction, nodesep: 40, ranksep: 110, marginx: 40, marginy: 40 });
    nodes.forEach(n => g.setNode(n.id, size(n)));
    ranked.forEach(e => g.setEdge(e.source, e.target));
    dagre.layout(g);
    return new Map(
      nodes.map(n => {
        const p = g.node(n.id);
        const { width, height } = size(n);
        return [n.id, { x: p.x - width / 2, y: p.y - height / 2 }];
      }),
    );
  };

  const first = run(candidates);
  const forward = candidates.filter(
    e => first.get(e.target)!.x > first.get(e.source)!.x + BACK_SLACK,
  );
  const positions = forward.length === candidates.length ? first : run(forward);

  return {
    nodes: nodes.map(n => ({ ...n, position: positions.get(n.id)! })),
    edges: edges.map(e => {
      const props = e.data?.properties as Record<string, unknown> | undefined;
      if (!props?._uiWaypoints) return e;
      const rest = { ...props };
      delete rest._uiWaypoints;
      return { ...e, data: { ...e.data, properties: rest } };
    }),
  };
}

/** A transition whose target is not clearly right of its source. */
export function isBackEdge(
  source: { x: number } | undefined,
  target: { x: number } | undefined,
): boolean {
  if (!source || !target) return false;
  return target.x <= source.x + BACK_SLACK;
}
