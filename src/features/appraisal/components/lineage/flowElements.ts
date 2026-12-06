import type { Edge, Node } from '@xyflow/react';
import type { LineageLayout, LineagePosition } from './layoutTree';
import type { LineageLabels, LineageModel, TimelineDate } from './lineageModel';
import { edgeStyle } from './lineageStyles';
import type { LineageCardItem, LineageChipItem, LineageEdge, VisibleLineage } from './visibleNodes';

export type LineageCardData = {
  item: LineageCardItem;
  onPick: (key: string) => void;
  labels: LineageLabels;
  /** Timeline view: the card shows the date its column is chosen by. Null in the path view: no date. */
  timelineDate: TimelineDate | null;
};
export type LineageCardNode = Node<LineageCardData, 'lineageCard'>;

export type ExpandChipData = {
  item: LineageChipItem;
  /** Number of the appraisal the hidden children belong to, for the accessible label. */
  parentNumber: string;
  onOpen: (item: LineageChipItem) => void;
};
export type ExpandChipFlowNode = Node<ExpandChipData, 'expandChip'>;

export type MonthSeparatorData = {
  /** The first column has no separator before it. */
  first: boolean;
};
export type MonthSeparatorFlowNode = Node<MonthSeparatorData, 'monthSeparator'>;

export type LineageFlowNode = LineageCardNode | ExpandChipFlowNode | MonthSeparatorFlowNode;

/** What the cards and chips call back into; the canvas passes the view actions and the code labels. */
export interface FlowHandlers {
  onPick: (key: string) => void;
  onOpenChip: (chip: LineageChipItem) => void;
  labels: LineageLabels;
}

/**
 * The positioned React Flow nodes of one view: month separators first, so they are drawn behind, then a card or
 * a chip per visible item at the place the layout gave it. Nothing is draggable or connectable: the canvas is
 * read-only.
 */
export function toFlowNodes(
  visible: VisibleLineage,
  layout: LineageLayout,
  model: LineageModel,
  handlers: FlowHandlers,
  timelineDate: TimelineDate | null,
): LineageFlowNode[] {
  const separators = layout.columns.map(
    (column, i): MonthSeparatorFlowNode => ({
      id: column.noDate ? 'month:none' : `month:${column.month}`,
      type: 'monthSeparator',
      position: { x: column.x, y: 0 },
      width: column.width,
      height: layout.height,
      data: { first: i === 0 },
      draggable: false,
      selectable: false,
      focusable: false,
      // Behind the edges and cards.
      zIndex: -1,
    }),
  );

  const items = visible.items.map((item): LineageCardNode | ExpandChipFlowNode => {
    const { x, y, width, height } = layout.positions.get(item.key)!;
    const base = {
      id: item.key,
      position: { x, y },
      width,
      height,
      draggable: false,
      connectable: false,
    };
    return item.kind === 'appraisal'
      ? {
          ...base,
          type: 'lineageCard',
          data: { item, onPick: handlers.onPick, labels: handlers.labels, timelineDate },
        }
      : {
          ...base,
          type: 'expandChip',
          data: {
            item,
            parentNumber: model.byKey.get(item.parentKey)?.appraisalNumber ?? '',
            onOpen: handlers.onOpenChip,
          },
        };
  });

  return [...separators, ...items];
}

const middleOf = (positions: ReadonlyMap<string, LineagePosition>, key: string) => {
  const p = positions.get(key);
  return p ? p.y + p.height / 2 : null;
};

/**
 * The React Flow edges. Path focus (`timeline` null): curves from parent bottom to child top. Timeline (`timeline`
 * = the layout's positions): right angles into the child's left side, from the parent's right side when the
 * child shares its row, else from its bottom, so siblings hang off one trunk under the parent. Only the focus
 * path is animated: the one moving line is the one the user is following.
 */
export function toFlowEdges(
  edges: readonly LineageEdge[],
  animate: boolean,
  timeline: ReadonlyMap<string, LineagePosition> | null,
): Edge[] {
  return edges.map(edge => {
    // Centres, not tops: a chip is shorter than a card and centred on the card row (layoutTimeline).
    const sameRow =
      timeline !== null && middleOf(timeline, edge.source) === middleOf(timeline, edge.target);
    return {
      id: edge.key,
      source: edge.source,
      target: edge.target,
      // Handle ids from LineageNode and ExpandChipNode.
      sourceHandle: sameRow ? 'right' : 'bottom',
      targetHandle: timeline ? 'left' : 'top',
      type: timeline ? 'smoothstep' : 'default',
      animated: animate && edge.path === 'focus',
      // Above the plain edges, so a highlighted path is never hidden under a grey one.
      zIndex: edge.path ? 1 : 0,
      style: edgeStyle(edge),
    };
  });
}
