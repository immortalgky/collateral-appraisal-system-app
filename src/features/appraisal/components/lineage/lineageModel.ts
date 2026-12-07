import type { AppraisalLineageNode } from '../../api/appraisal';

/** Key of the Legacy Book node, which has no appraisal id. */
const LEGACY_BOOK_KEY = 'legacy-book';

/**
 * Index of one lineage response. Holds only facts about the data, nothing about what the user picked or opened,
 * so it is built once per response and view changes never rebuild it.
 */
export interface LineageModel {
  byKey: ReadonlyMap<string, AppraisalLineageNode>;
  /** Parent key per node; null for a top node. */
  parentOf: ReadonlyMap<string, string | null>;
  /** Children per parent key, newest first. The null key holds the top nodes. */
  childrenOf: ReadonlyMap<string | null, readonly AppraisalLineageNode[]>;
  /**
   * Lineage Roots: the top nodes (the Legacy Book when there is one). Several only when the oldest appraisal
   * was deleted and its children became top nodes.
   */
  rootKeys: ReadonlySet<string>;
  /** Latest in Lineage, the starred node; null when no node is dated. */
  latestKey: string | null;
  /** Every node oldest first; a node's place in it, from 1, is its No. in the search list. */
  chronological: readonly AppraisalLineageNode[];
}

/** Purpose and appraisal-type codes as the words users read; `useLineageLabels` builds it in the current language. */
export interface LineageLabels {
  purpose: (code: string | null | undefined) => string | undefined;
  type: (code: string | null | undefined) => string | undefined;
}

export function nodeKey(node: AppraisalLineageNode): string {
  return node.isLegacyBook ? LEGACY_BOOK_KEY : (node.appraisalId ?? LEGACY_BOOK_KEY);
}

/** The date a node is placed and sorted by: the appraisal date, else when it was created. */
export function dateOf(node: AppraisalLineageNode): string | null {
  return node.appraisalDate ?? node.createdAt ?? null;
}

/** Which date the timeline orders by. The star, the search and the path view always use `dateOf`. */
export type TimelineDate = 'appraisal' | 'approval';

/**
 * The date a node is placed by on the timeline. By approval: when the committee approved it; null while it is
 * still in progress or was cancelled. The Legacy Book has no approval date but was approved in the old system, so it
 * keeps its valuation date rather than joining the appraisals not approved.
 */
export function timelineDateOf(node: AppraisalLineageNode, by: TimelineDate): string | null {
  if (by === 'appraisal' || node.isLegacyBook) return dateOf(node);
  return node.completedAt ?? null;
}

// Newest first by `dateOf`, like the star, the timeline and the search, so the siblings a folded node keeps are
// the latest ones by the same date. Undated counts as oldest; ties broken by number so the order is stable.
function newestFirst(a: AppraisalLineageNode, b: AppraisalLineageNode): number {
  const byDate = (dateOf(b) ?? '').localeCompare(dateOf(a) ?? '');
  return byDate !== 0 ? byDate : (a.appraisalNumber ?? '').localeCompare(b.appraisalNumber ?? '');
}

export function buildLineageModel(nodes: readonly AppraisalLineageNode[]): LineageModel {
  const byKey = new Map(nodes.map(n => [nodeKey(n), n]));

  // The API's contract: a top node has no parentId, and when a Legacy Book is present it is the parent of
  // every top node (it has no id a node could name).
  const hasLegacy = nodes.some(n => n.isLegacyBook);
  const parentOf = new Map<string, string | null>();
  for (const node of nodes) {
    const parent = node.isLegacyBook
      ? null
      : (node.parentId ?? (hasLegacy ? LEGACY_BOOK_KEY : null));
    // A parent outside the response (should not happen) makes the node a top node rather than lost.
    parentOf.set(nodeKey(node), parent !== null && byKey.has(parent) ? parent : null);
  }

  const childrenOf = new Map<string | null, AppraisalLineageNode[]>();
  for (const node of nodes) {
    const parent = parentOf.get(nodeKey(node)) ?? null;
    const siblings = childrenOf.get(parent);
    if (siblings) siblings.push(node);
    else childrenOf.set(parent, [node]);
  }
  for (const siblings of childrenOf.values()) siblings.sort(newestFirst);

  const chronological = [...nodes].sort(oldestFirst);
  // Latest in Lineage: the last dated node in the order the timeline and the search use, whatever its status (a
  // cancelled one counts) and never the Legacy Book, so the star is on the rightmost card and the last search row.
  let latest: AppraisalLineageNode | null = null;
  for (const n of chronological) if (!n.isLegacyBook && dateOf(n) !== null) latest = n;

  return {
    byKey,
    parentOf,
    childrenOf,
    rootKeys: new Set((childrenOf.get(null) ?? []).map(nodeKey)),
    latestKey: latest ? nodeKey(latest) : null,
    chronological,
  };
}

// The Legacy Book comes first: it is older than anything in CAS. Then by `dateOf`, undated last, ties by number.
function oldestFirst(a: AppraisalLineageNode, b: AppraisalLineageNode): number {
  if (a.isLegacyBook !== b.isLegacyBook) return a.isLegacyBook ? -1 : 1;
  const da = dateOf(a);
  const db = dateOf(b);
  if (da !== db) return da === null ? 1 : db === null ? -1 : da.localeCompare(db);
  return (a.appraisalNumber ?? '').localeCompare(b.appraisalNumber ?? '');
}

export interface LineageSearchRow {
  key: string;
  /** The node's fixed place in the lineage, oldest first from 1; filtering never renumbers it. */
  no: number;
  node: AppraisalLineageNode;
}

/**
 * The rows of the lineage search list: every node oldest first, kept when its appraisal number contains `query`
 * (case and surrounding spaces ignored). An empty query keeps every row.
 */
export function searchLineage(model: LineageModel, query: string): LineageSearchRow[] {
  const q = query.trim().toLowerCase();
  const rows = model.chronological.map((node, i) => ({ key: nodeKey(node), no: i + 1, node }));
  return q ? rows.filter(r => (r.node.appraisalNumber ?? '').toLowerCase().includes(q)) : rows;
}

export interface PanelSections {
  /** Newest first. */
  children: readonly AppraisalLineageNode[];
  /** Every Lineage Root but the node itself: its own crown is on its card, listing it would say nothing. */
  roots: AppraisalLineageNode[];
  parent: AppraisalLineageNode | null;
}

/** The number-chip sections of the detail panel for one node; an empty one is not drawn. */
export function panelSections(model: LineageModel, key: string): PanelSections {
  const parentKey = model.parentOf.get(key) ?? null;
  return {
    children: model.childrenOf.get(key) ?? [],
    roots: [...model.rootKeys].filter(k => k !== key).map(k => model.byKey.get(k)!),
    parent: parentKey === null ? null : (model.byKey.get(parentKey) ?? null),
  };
}
