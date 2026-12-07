import dagre from 'dagre';
import type { VisibleLineage } from './visibleNodes';

/**
 * Card and chip sizes in flow-space units (React Flow coordinates), not CSS sizes. The node components render
 * at exactly these sizes, so what a layout spaced is what is drawn and nodes never overlap.
 */
export const CARD_SIZE = { width: 200, height: 76 } as const;
export const CHIP_SIZE = { width: 64, height: 28 } as const;

export interface LineagePosition {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One month column of the timeline: the band its axis label and left separator are drawn over. */
export interface TimelineColumn {
  /** `YYYY-MM`, or empty when no shown node has a date or for the `noDate` column. */
  month: string;
  /** By approval date only: the last column, holding the appraisals not approved (in progress or cancelled). */
  noDate: boolean;
  /** Left edge of the band, halfway into the gap before the column. */
  x: number;
  /** Width of the band, the column plus the gap around it. */
  width: number;
}

/** What both layouts return, so the canvas does not care which view is on. */
export interface LineageLayout {
  /** Top-left position and size of every visible item, keyed by item key. */
  positions: Map<string, LineagePosition>;
  /** Month columns; empty in the path-focus view. */
  columns: TimelineColumn[];
  /** Total height from the top margin, for the column separators. */
  height: number;
}

const NODE_SEP = 32; // between siblings
const RANK_SEP = 64; // between generations

/**
 * Path-focus layout: top to bottom, Lineage Root at the top, by dagre. Modelled on
 * workflowBuilder/utils/autoLayout.ts, kept local to the feature. A "+N" chip is a small child of its parent,
 * placed after the shown children.
 */
export function layoutTree(visible: VisibleLineage): LineageLayout {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: 'TB', nodesep: NODE_SEP, ranksep: RANK_SEP, marginx: 24, marginy: 24 });

  for (const item of visible.items) {
    g.setNode(item.key, item.kind === 'more' ? { ...CHIP_SIZE } : { ...CARD_SIZE });
  }
  for (const edge of visible.edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const positions = new Map<string, LineagePosition>();
  for (const item of visible.items) {
    // dagre returns the centre; React Flow positions by the top-left corner.
    const { x, y, width, height } = g.node(item.key);
    positions.set(item.key, { x: x - width / 2, y: y - height / 2, width, height });
  }
  return { positions, columns: [], height: g.graph().height ?? 0 };
}
