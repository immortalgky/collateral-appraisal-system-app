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
  /** Latest in Lineage, the node tagged "latest"; null when no node is dated. */
  latestKey: string | null;
  /** Every node oldest first; a node's place in it, from 1, is its No. in the search list. */
  chronological: readonly AppraisalLineageNode[];
}

/** Purpose codes and a node's kind as the words users read; `useLineageLabels` builds it in the current language. */
export interface LineageLabels {
  purpose: (code: string | null | undefined) => string | undefined;
  /** What kind of appraisal a node is, as the card says it: "Legacy book", "Inspection 2" or the type label. */
  kind: (node: AppraisalLineageNode) => string | undefined;
}

export function nodeKey(node: AppraisalLineageNode): string {
  return node.isLegacyBook ? LEGACY_BOOK_KEY : (node.appraisalId ?? LEGACY_BOOK_KEY);
}

/** Day, short month, year; module scope because `useDateFormatter` memoises on the options object. */
export const SHORT_DATE: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
};

/** Short month and year, for the span of a whole lineage. */
export const MONTH_YEAR: Intl.DateTimeFormatOptions = { month: 'short', year: 'numeric' };

/** The date a node is placed and sorted by: the appraisal date, else when it was created. */
export function dateOf(node: AppraisalLineageNode): string | null {
  return node.appraisalDate ?? node.createdAt ?? null;
}

// Newest first by `dateOf`, like the latest tag, so the siblings a folded node keeps are the latest ones by the
// same date. Undated counts as oldest; ties broken by number so the order is stable.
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
  // Latest in Lineage: the last dated node in oldest-first order, whatever its status (a cancelled one counts)
  // and never the Legacy Book.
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

export type Approval =
  | { state: 'none' }
  | { state: 'awaiting' }
  | { state: 'approved'; date: string };

/**
 * When the committee approved a node. Never for a cancelled appraisal (it was not approved) or the Legacy Book (the
 * old system gives no approval date): `none`. Otherwise the date, or `awaiting` while there is none yet.
 */
export function approvalOf(node: AppraisalLineageNode): Approval {
  if (node.isLegacyBook || node.status === 'Cancelled') return { state: 'none' };
  return node.completedAt ? { state: 'approved', date: node.completedAt } : { state: 'awaiting' };
}

/**
 * Whether a node's value is still to be shown after the committee approves it. A cancelled appraisal is never
 * approved, yet the server withholds its value for good, so it has nothing to wait for: show "—", not a lock.
 */
export const valueIsPending = (node: AppraisalLineageNode): boolean =>
  node.valueWithheld && node.status !== 'Cancelled';

/** Whether a node's appraisal number contains `query` (case and surrounding spaces ignored); empty matches all. */
export function matchesQuery(node: AppraisalLineageNode, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || (node.appraisalNumber ?? '').toLowerCase().includes(q);
}

/** The nodes from the Lineage Root down to `key`, the node itself last. The visited guard stops a malformed loop. */
export function pathTo(model: LineageModel, key: string): AppraisalLineageNode[] {
  const path: AppraisalLineageNode[] = [];
  const seen = new Set<string>();
  for (let k: string | null = key; k && !seen.has(k); k = model.parentOf.get(k) ?? null) {
    const node = model.byKey.get(k);
    if (!node) break;
    seen.add(k);
    path.unshift(node);
  }
  return path;
}

/** The first and last dates of the lineage (ISO strings), or null when no node is dated. */
export function dateSpan(model: LineageModel): { first: string; last: string } | null {
  const dates = model.chronological.map(dateOf).filter((d): d is string => d !== null);
  return dates.length > 0 ? { first: dates[0], last: dates[dates.length - 1] } : null;
}

export type TableSort = 'lineage' | 'date';

export interface LineageTableRow {
  key: string;
  node: AppraisalLineageNode;
  /** Steps below its Lineage Root; used to indent the row in lineage order. */
  depth: number;
  parent: AppraisalLineageNode | null;
}

/**
 * The rows of the table view. `lineage`: parents before their children, siblings oldest first, so the table reads
 * like the tree. `date`: every node newest first by appraisal date, undated last.
 */
export function tableRows(model: LineageModel, sort: TableSort): LineageTableRow[] {
  const row = (node: AppraisalLineageNode, depth: number): LineageTableRow => {
    const key = nodeKey(node);
    const parentKey = model.parentOf.get(key) ?? null;
    return {
      key,
      node,
      depth,
      parent: parentKey === null ? null : (model.byKey.get(parentKey) ?? null),
    };
  };

  if (sort === 'date') {
    return [...model.byKey.values()].sort(newestFirst).map(n => row(n, 0));
  }

  const rows: LineageTableRow[] = [];
  const visit = (node: AppraisalLineageNode, depth: number) => {
    rows.push(row(node, depth));
    for (const child of [...(model.childrenOf.get(nodeKey(node)) ?? [])].reverse()) {
      visit(child, depth + 1);
    }
  };
  for (const top of [...(model.childrenOf.get(null) ?? [])].reverse()) visit(top, 0);
  return rows;
}
