import type { Edge, Node } from '@xyflow/react';
import type { LineagePosition } from './layoutTree';
import { matchesQuery, nodeKey, type LineageLabels, type LineageModel } from './lineageModel';
import { edgeStyle } from './lineageStyles';
import type { LineageCardItem, LineageChipItem, LineageEdge, VisibleLineage } from './visibleNodes';

export type LineageCardData = {
  item: LineageCardItem;
  onPick: (key: string) => void;
  labels: LineageLabels;
  /** The search is on and this card does not match it: drawn faint. */
  dimmed: boolean;
};
export type LineageCardNode = Node<LineageCardData, 'lineageCard'>;

export type ExpandChipData = {
  item: LineageChipItem;
  /** Number of the appraisal the hidden children belong to, for the accessible label. */
  parentNumber: string;
  onOpen: (item: LineageChipItem) => void;
  /** The search is on and nothing folded in this chip matches it: drawn faint. */
  dimmed: boolean;
};
export type ExpandChipFlowNode = Node<ExpandChipData, 'expandChip'>;

export type LineageFlowNode = LineageCardNode | ExpandChipFlowNode;

/** What the cards and chips call back into; the canvas passes the view actions and the code labels. */
export interface FlowHandlers {
  onPick: (key: string) => void;
  onOpenChip: (chip: LineageChipItem) => void;
  labels: LineageLabels;
}

/** Whether any appraisal folded behind a chip, a hidden child or anything below it, matches the search. */
function chipHidesMatch(
  model: LineageModel,
  shown: ReadonlySet<string>,
  parentKey: string,
  query: string,
): boolean {
  const stack = (model.childrenOf.get(parentKey) ?? []).filter(n => !shown.has(nodeKey(n)));
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (matchesQuery(node, query)) return true;
    stack.push(...(model.childrenOf.get(nodeKey(node)) ?? []));
  }
  return false;
}

/**
 * The positioned React Flow nodes: a card or a chip per visible item at the place the layout gave it. Nothing is
 * draggable or connectable: the canvas is read-only. A search query dims the cards whose number does not match, and the chips with no match behind them.
 */
export function toFlowNodes(
  visible: VisibleLineage,
  positions: ReadonlyMap<string, LineagePosition>,
  model: LineageModel,
  handlers: FlowHandlers,
  query: string,
): LineageFlowNode[] {
  const shown = new Set(visible.items.map(i => i.key));
  const searching = query.trim() !== '';
  return visible.items.map((item): LineageFlowNode => {
    const { x, y, width, height } = positions.get(item.key)!;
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
          data: {
            item,
            onPick: handlers.onPick,
            labels: handlers.labels,
            dimmed: !matchesQuery(item.node, query),
          },
        }
      : {
          ...base,
          type: 'expandChip',
          data: {
            item,
            parentNumber: model.byKey.get(item.parentKey)?.appraisalNumber ?? '',
            onOpen: handlers.onOpenChip,
            // A chip that hides a match stays solid: it is where the match is.
            dimmed: searching && !chipHidesMatch(model, shown, item.parentKey, query),
          },
        };
  });
}

/**
 * The React Flow edges: right angles from the parent's right side into the child's left side, so siblings hang
 * off one trunk in the gap between the columns (the layout keeps the gaps clear of cards).
 */
export function toFlowEdges(edges: readonly LineageEdge[]): Edge[] {
  return edges.map(edge => ({
    id: edge.key,
    source: edge.source,
    target: edge.target,
    // Handle ids from LineageNode and ExpandChipNode.
    sourceHandle: 'right',
    targetHandle: 'left',
    type: 'step',
    // Above the plain edges, so a highlighted path is never hidden under a grey one.
    zIndex: edge.path === 'main' ? 2 : edge.path ? 1 : 0,
    style: edgeStyle(edge),
  }));
}
