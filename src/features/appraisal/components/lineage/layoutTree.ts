import type { LineageEdge, VisibleLineage } from './visibleNodes';

/**
 * Card, chip and gap sizes in rem (DESIGN.md section 2), written as the pixels of the 14px root the mock was drawn
 * at. The layout turns them into flow-space units (React Flow coordinates) with the root font size in pixels, so
 * the card box grows with the text inside it at every viewport step and density; the node components fill the box
 * the layout gave them, so what a layout spaced is what is drawn and nodes never overlap.
 */
const rem = (pxAt14: number) => pxAt14 / 14;
const CARD = { width: rem(192), height: rem(82) } as const;
const CHIP = { width: rem(140), height: rem(36) } as const;

export interface LineagePosition {
  x: number;
  y: number;
  width: number;
  height: number;
}

const GAP_X = rem(36); // between generations (columns)
const GAP_Y = rem(22); // between rows
const MARGIN_X = rem(32);
const MARGIN_Y = rem(36);

/** Main path child first, then the child on the focus path, then the rest. */
const rank = (edge: LineageEdge) => (edge.path === 'main' ? 0 : edge.path === 'focus' ? 1 : 2);

/**
 * Left to right layout: a node's column is its generation, so the Lineage Root is on the left. Each node takes a row
 * of its column; its first child keeps its row, so the main path (placed first, children ordered main path, then
 * focus path, then newest first) is one straight row at the top. A "+N" chip is the last child of its parent.
 *
 * A node with children draws a vertical "trunk" in the gap to its right, from its own row down to its last child.
 * Two trunks in the same gap must not overlap in rows, or the lines would read as one parent's; so a node with
 * children never starts above the end of the previous trunk in its gap. That is what puts the second branch
 * of a parent below the whole first branch. A childless node only needs a free cell, so it may sit beside a
 * deeper branch. Elbows run in the gaps only, so no line ever crosses a card.
 */
export function layoutTree(
  visible: VisibleLineage,
  /** The root font size in px: what one rem is. */
  rootPx: number,
): Map<string, LineagePosition> {
  const kidsOf = new Map<string, LineageEdge[]>();
  const hasParent = new Set<string>();
  for (const edge of visible.edges) {
    hasParent.add(edge.target);
    const kids = kidsOf.get(edge.source);
    if (kids) kids.push(edge);
    else kidsOf.set(edge.source, [edge]);
  }

  // `visibleNodes` emits children oldest first, so reversing gives newest first; the sort is stable.
  const kidsOrdered = (key: string): LineageEdge[] => {
    const all = kidsOf.get(key) ?? [];
    return [
      ...all
        .filter(e => !e.toChip)
        .reverse()
        .sort((a, b) => rank(a) - rank(b)),
      ...all.filter(e => e.toChip),
    ];
  };

  const nextFreeRow: number[] = []; // per column: first row without a card
  const nextTrunkRow: number[] = []; // per gap right of a column: first row without a trunk
  const cells = new Map<string, { column: number; row: number }>();

  // `minRow` is the parent's row: a child is never above it, so a trunk only runs downwards.
  const place = (key: string, column: number, minRow: number) => {
    const kids = kidsOrdered(key);
    const row = Math.max(
      minRow,
      nextFreeRow[column] ?? 0,
      kids.length > 0 ? (nextTrunkRow[column] ?? 0) : 0,
    );
    nextFreeRow[column] = row + 1;
    cells.set(key, { column, row });
    let lastRow = row;
    for (const kid of kids) {
      place(kid.target, column + 1, row);
      lastRow = Math.max(lastRow, cells.get(kid.target)!.row);
    }
    if (kids.length > 0) nextTrunkRow[column] = Math.max(nextTrunkRow[column] ?? 0, lastRow + 1);
  };

  const roots = visible.items
    .filter(i => !hasParent.has(i.key))
    .reverse()
    .sort(
      (a, b) =>
        Number(!(a.kind === 'appraisal' && a.onMainPath)) -
        Number(!(b.kind === 'appraisal' && b.onMainPath)),
    );
  for (const root of roots) place(root.key, 0, 0);

  const positions = new Map<string, LineagePosition>();
  for (const item of visible.items) {
    const cell = cells.get(item.key);
    if (!cell) continue;
    const size = item.kind === 'more' ? CHIP : CARD;
    positions.set(item.key, {
      x: (MARGIN_X + cell.column * (CARD.width + GAP_X)) * rootPx,
      // A chip is shorter than a card: centred on the card row, so its edge meets the others'.
      y: (MARGIN_Y + cell.row * (CARD.height + GAP_Y) + (CARD.height - size.height) / 2) * rootPx,
      width: size.width * rootPx,
      height: size.height * rootPx,
    });
  }
  return positions;
}
