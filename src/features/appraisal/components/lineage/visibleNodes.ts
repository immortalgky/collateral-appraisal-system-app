import type { AppraisalLineageNode } from '../../api/appraisal';
import { nodeKey, type LineageModel } from './lineageModel';

/** Children a node shows when a path runs through it: the path child and its newest siblings. */
const SIBLINGS_SHOWN = 3;

const moreChipKey = (parentKey: string) => `more:${parentKey}`;

/** What the user has chosen; everything else about the view follows from it and the model. */
export interface LineageViewState {
  /** The selected appraisal: the start of the main path. */
  selectedKey: string;
  /** The node picked on the canvas or in the panel: the start of the focus path. */
  viewingKey: string | null;
  /** Parents whose "+N" chip was clicked: they show every child. */
  openedKeys: ReadonlySet<string>;
  /** Show every node, with no chips. */
  fullTree: boolean;
}

export type LineageItem =
  | {
      kind: 'appraisal';
      key: string;
      node: AppraisalLineageNode;
      /** On the path from the selected appraisal up to its Lineage Root. */
      onMainPath: boolean;
      selected: boolean;
      viewing: boolean;
      isRoot: boolean;
      isLatest: boolean;
    }
  | { kind: 'more'; key: string; parentKey: string; hiddenCount: number };

export type LineageCardItem = Extract<LineageItem, { kind: 'appraisal' }>;
export type LineageChipItem = Extract<LineageItem, { kind: 'more' }>;

export interface LineageEdge {
  key: string;
  source: string;
  target: string;
  /**
   * `main` on the main path; `focus` on the focus path below the point where it joins the main path, so the
   * shared part keeps the main path's look.
   */
  path?: 'main' | 'focus';
  toChip?: boolean;
}

export interface VisibleLineage {
  items: LineageItem[];
  edges: LineageEdge[];
}

// A node and every ancestor up to its Lineage Root. The visited guard keeps a malformed response from
// looping; the API returns a tree.
function pathFrom(model: LineageModel, start: string | null): Set<string> {
  const path = new Set<string>();
  for (let key = start; key && model.byKey.has(key) && !path.has(key); ) {
    path.add(key);
    key = model.parentOf.get(key) ?? null;
  }
  return path;
}

/**
 * Which nodes, chips and edges the canvas draws.
 *
 * - A node a path runs through (one of its children is on the main or focus path) shows its path children, then
 *   its newest other children up to {@link SIBLINGS_SHOWN} in all.
 * - Every other node shows no children: nodes off the paths and the last node of each path alike.
 * - A parent whose chip was clicked (`openedKeys`) shows every child. Children not shown fold into one "+N" chip.
 * - Because the focus path is part of the rule, the branch of a viewed node opens by itself and folds again when
 *   it is left. Top nodes are never folded; a hidden node hides its whole subtree; `fullTree` shows everything.
 */
export function visibleNodes(model: LineageModel, view: LineageViewState): VisibleLineage {
  const mainPath = pathFrom(model, view.selectedKey);
  const focusPath = pathFrom(model, view.viewingKey);
  const onAPath = (key: string) => mainPath.has(key) || focusPath.has(key);

  const items: LineageItem[] = [];
  const edges: LineageEdge[] = [];

  const visit = (node: AppraisalLineageNode, parentKey: string | null) => {
    const key = nodeKey(node);
    items.push({
      kind: 'appraisal',
      key,
      node,
      onMainPath: mainPath.has(key),
      selected: key === view.selectedKey,
      viewing: key === view.viewingKey,
      isRoot: model.rootKeys.has(key),
      isLatest: key === model.latestKey,
    });
    if (parentKey !== null) {
      edges.push({
        key: `${parentKey}->${key}`,
        source: parentKey,
        target: key,
        path: mainPath.has(key) ? 'main' : focusPath.has(key) ? 'focus' : undefined,
      });
    }

    const kids = model.childrenOf.get(key) ?? [];
    const shown = view.fullTree || view.openedKeys.has(key) ? kids : childrenShown(kids, onAPath);

    // Left to right oldest to newest, the way the history reads.
    for (const child of [...shown].reverse()) visit(child, key);

    const hiddenCount = kids.length - shown.length;
    if (hiddenCount > 0) {
      const chip = moreChipKey(key);
      items.push({ kind: 'more', key: chip, parentKey: key, hiddenCount });
      edges.push({ key: `${key}->${chip}`, source: key, target: chip, toChip: true });
    }
  };

  for (const top of [...(model.childrenOf.get(null) ?? [])].reverse()) visit(top, null);

  return { items, edges };
}

/**
 * The children a folded node shows, newest first like `kids`: none unless a path runs through the node, else its
 * path children and its newest other children up to {@link SIBLINGS_SHOWN} in all.
 */
function childrenShown(
  kids: readonly AppraisalLineageNode[],
  onAPath: (key: string) => boolean,
): readonly AppraisalLineageNode[] {
  const pathKids = kids.filter(n => onAPath(nodeKey(n)));
  if (pathKids.length === 0) return [];
  let room = Math.max(0, SIBLINGS_SHOWN - pathKids.length);
  // One pass keeps the newest-first order; `room` counts down the siblings still allowed.
  return kids.filter(n => {
    if (onAPath(nodeKey(n))) return true;
    if (room === 0) return false;
    room -= 1;
    return true;
  });
}
