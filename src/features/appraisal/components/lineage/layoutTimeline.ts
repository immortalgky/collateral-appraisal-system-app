import { dateOf } from './lineageModel';
import {
  CARD_SIZE,
  CHIP_SIZE,
  type LineageLayout,
  type LineagePosition,
  type TimelineColumn,
} from './layoutTree';
import type { VisibleLineage } from './visibleNodes';

/** Room above the first row, so the pinned month bar (TimelineAxisBar) does not cover it in the first view. */
const TIMELINE_HEADER_HEIGHT = 40;

const MARGIN = 24;
const COLUMN_GAP = 48; // between month columns; the separator runs down its middle
const CELL_GAP = 16; // between nodes of one month and one row
const ROW_GAP = 56; // between rows

const sizeOf = (kind: 'appraisal' | 'more') => (kind === 'more' ? CHIP_SIZE : CARD_SIZE);

/**
 * Timeline layout: one column per month that has a shown node, in date order but not to scale (a gap of years
 * would otherwise leave the canvas mostly empty).
 * Nodes of one month and one row sit side by side by date.
 *
 * - Rows: an only child (the one card or chip its parent shows) stays on its parent's row, so a long chain of
 *   reappraisals reads left to right on one line; where a parent shows more than one, each starts a new row.
 *   Rows are never shared between branches, so no two nodes can land on the same spot.
 *
 * - A node is placed by `dateOf` (appraisal date, else created date). One with neither sits in its parent's
 *   column; a top node with neither, in the first column.
 * - A "+N" chip is placed like a child: in the column of its latest shown sibling, or in its parent's column
 *   when no sibling is shown.
 *
 * Pure: same input and output shape as `layoutTree`, so the canvas only chooses which one to call.
 */
export function layoutTimeline(visible: VisibleLineage): LineageLayout {
  const parentOf = new Map(visible.edges.map(e => [e.target, e.source]));
  const row = new Map<string, number>();
  // Cards and chip each parent shows, to tell an only child.
  const shownChildren = new Map<string, number>();
  for (const e of visible.edges)
    shownChildren.set(e.source, (shownChildren.get(e.source) ?? 0) + 1);
  let nextRow = 0;
  const month = new Map<string, string | null>();
  // The latest month among each parent's shown children, for where its chip goes.
  const latestChildMonth = new Map<string, string>();

  // Items come in visit order, so a parent is always placed before its children and its chip.
  for (const item of visible.items) {
    const parent = parentOf.get(item.key) ?? null;
    const onlyChild = parent !== null && shownChildren.get(parent) === 1;
    row.set(item.key, onlyChild ? row.get(parent)! : nextRow++);

    if (item.kind === 'appraisal') {
      const own = dateOf(item.node)?.slice(0, 7) ?? null;
      const placed = own ?? (parent === null ? null : (month.get(parent) ?? null));
      month.set(item.key, placed);
      if (parent !== null && placed !== null) {
        const latest = latestChildMonth.get(parent);
        if (latest === undefined || placed > latest) latestChildMonth.set(parent, placed);
      }
    } else {
      month.set(
        item.key,
        latestChildMonth.get(item.parentKey) ?? month.get(item.parentKey) ?? null,
      );
    }
  }

  const months = [...new Set([...month.values()].filter((m): m is string => m !== null))].sort();
  // With no dated node at all, everything shares one unlabelled column.
  const firstMonth = months[0] ?? '';
  if (months.length === 0) months.push(firstMonth);

  // Cells: month → row → item keys, cards by date then chips last.
  const cells = new Map<string, Map<number, string[]>>();
  for (const item of visible.items) {
    const m = month.get(item.key) ?? firstMonth;
    const d = row.get(item.key)!;
    const rows = cells.get(m) ?? new Map<number, string[]>();
    cells.set(m, rows);
    // push, not a spread copy: a block's units can fill one cell by the thousand.
    const keys = rows.get(d);
    if (keys) keys.push(item.key);
    else rows.set(d, [item.key]);
  }
  const byKey = new Map(visible.items.map(i => [i.key, i]));
  const sortKey = (key: string) => {
    const item = byKey.get(key)!;
    return item.kind === 'more' ? '￿' : (dateOf(item.node) ?? '') + key;
  };
  for (const rows of cells.values()) {
    for (const keys of rows.values()) keys.sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  }

  const rowWidth = (keys: string[]) =>
    keys.reduce((sum, key) => sum + sizeOf(byKey.get(key)!.kind).width, 0) +
    CELL_GAP * (keys.length - 1);

  const positions = new Map<string, LineagePosition>();
  const columns: TimelineColumn[] = [];
  let x = MARGIN;
  let lastRow = 0;

  months.forEach(m => {
    const rows = cells.get(m) ?? new Map<number, string[]>();
    const width = Math.max(CARD_SIZE.width, ...[...rows.values()].map(rowWidth));
    columns.push({
      month: m,
      x: x - COLUMN_GAP / 2,
      width: width + COLUMN_GAP,
    });

    for (const [d, keys] of rows) {
      lastRow = Math.max(lastRow, d);
      const rowTop = MARGIN + TIMELINE_HEADER_HEIGHT + d * (CARD_SIZE.height + ROW_GAP);
      let cellX = x;
      for (const key of keys) {
        const size = sizeOf(byKey.get(key)!.kind);
        // A chip is centred on the card row, so its edge leaves the parent like a card's does.
        const y = rowTop + (CARD_SIZE.height - size.height) / 2;
        positions.set(key, { x: cellX, y, width: size.width, height: size.height });
        cellX += size.width + CELL_GAP;
      }
    }
    x += width + COLUMN_GAP;
  });

  const height =
    MARGIN * 2 + TIMELINE_HEADER_HEIGHT + (lastRow + 1) * (CARD_SIZE.height + ROW_GAP) - ROW_GAP;
  return { positions, columns, height };
}
