import type { CSSProperties } from 'react';
import type { LineageCardItem, LineageEdge } from './visibleNodes';

/**
 * The only place lineage colours are chosen. Width, colour, style, fill and shadow of a card are each picked once
 * here, so no two utilities of one kind meet on an element: without tailwind-merge the stylesheet order, not the
 * class order, would decide between them (DESIGN.md section 12).
 */
export function cardClass(item: LineageCardItem): string {
  return cardLook({
    ...item,
    legacy: item.node.isLegacyBook,
    cancelled: item.node.status === 'Cancelled',
  });
}

export interface CardLookFlags {
  selected?: boolean;
  viewing?: boolean;
  onMainPath?: boolean;
  legacy?: boolean;
  cancelled?: boolean;
}

/** `cardClass` from plain flags, so the legend draws its samples with the very classes the cards use. */
export function cardLook({
  selected,
  viewing,
  onMainPath,
  legacy,
  cancelled,
}: CardLookFlags): string {
  const width = selected ? 'border-2' : onMainPath ? 'border-[1.5px]' : 'border';
  const colour = selected
    ? 'border-primary-700 dark:border-primary-500'
    : onMainPath
      ? 'border-primary-600 dark:border-primary-500'
      : legacy || cancelled
        ? 'border-(--palette-line-strong)'
        : 'border-(--palette-line) hover:border-(--palette-input-edge-hover)';
  const style = cancelled ? 'border-dashed' : 'border-solid';
  // Ancestors on the main path are tinted as well as bordered, so the path does not rely on colour alone.
  const fill = legacy
    ? 'bg-(--palette-surface-3)'
    : cancelled
      ? 'bg-(--palette-surface-2)'
      : onMainPath && !selected
        ? 'bg-(--palette-primary-wash)'
        : 'bg-(--palette-surface)';
  const shadow = selected
    ? 'shadow-md ring-4 ring-primary-700/15'
    : legacy || cancelled
      ? 'shadow-none'
      : 'shadow-sm hover:shadow-md';
  // A dark outline, offset so it clears the border and the selected ring: where the user is looking.
  const outline = viewing ? 'outline-2 outline-offset-[3px] outline-(--palette-ink)' : '';

  return [width, colour, style, fill, shadow, outline].join(' ');
}

/** The look of a "+N" chip: a card behind a card, to say several appraisals are folded in it. */
export const CHIP_LOOK =
  'rounded-lg border border-(--palette-line-strong) bg-(--palette-surface) text-xs font-medium text-(--palette-ink-2) shadow-[4px_4px_0_-1px_var(--palette-surface),4px_4px_0_0_var(--palette-line-strong)]';

export type LineageTagKind = 'this' | 'root' | 'latest';

/** The small pills on a card's top edge and in the detail header. */
export const TAG_CLASS: Record<LineageTagKind, string> = {
  this: 'border-primary-700 bg-primary-700 text-white',
  root: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300',
  latest:
    'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300',
};

/** Which tags a node wears: this appraisal, the Lineage Root, the Latest in Lineage. */
export function tagsOf(flags: {
  selected: boolean;
  isRoot: boolean;
  isLatest: boolean;
}): LineageTagKind[] {
  return [
    ...(flags.selected ? (['this'] as const) : []),
    ...(flags.isRoot ? (['root'] as const) : []),
    ...(flags.isLatest ? (['latest'] as const) : []),
  ];
}

/**
 * How an edge is stroked: the main path solid teal and thicker, the focus path a darker grey, everything else thin
 * grey. The line to a chip is the thinnest.
 */
export function edgeStyle(edge: LineageEdge): CSSProperties {
  if (edge.path === 'main') return { stroke: 'var(--color-primary-600)', strokeWidth: 2 };
  if (edge.path === 'focus') return { stroke: 'var(--palette-ink-3)', strokeWidth: 1.5 };
  if (edge.toChip) return { stroke: 'var(--palette-line-strong)', strokeWidth: 1 };
  return { stroke: 'var(--palette-line-strong)', strokeWidth: 1.25 };
}
