import type { CSSProperties } from 'react';
import type { LineageCardItem, LineageEdge } from './visibleNodes';

/**
 * The only place lineage colours are chosen. Width, colour, fill and style of a card's border
 * are each picked once here, so no two utilities of one kind meet on an element: without tailwind-merge the
 * stylesheet order, not the class order, would decide between them (DESIGN.md section 12).
 */
export function cardClass(item: LineageCardItem): string {
  return cardLook({ ...item, legacy: item.node.isLegacyBook });
}

export interface CardLookFlags {
  selected?: boolean;
  viewing?: boolean;
  onMainPath?: boolean;
  legacy?: boolean;
}

/** `cardClass` from plain flags, so the legend draws its samples with the very classes the cards use. */
export function cardLook({ selected, viewing, onMainPath, legacy }: CardLookFlags): string {
  const width = selected || viewing ? 'border-2' : onMainPath ? 'border-[1.5px]' : 'border';
  // The selected appraisal keeps its teal even while viewed; any other viewed node is red, on the path or not.
  const colour = selected
    ? 'border-primary-700 dark:border-primary-500'
    : viewing
      ? 'border-(--palette-danger)'
      : onMainPath
        ? 'border-primary-600 dark:border-primary-500'
        : legacy
          ? 'border-(--palette-line-strong)'
          : 'border-(--palette-line) hover:border-(--palette-input-edge-hover)';
  // Ancestors on the main path are tinted as well as bordered, so the path does not rely on colour alone.
  const fill = legacy
    ? 'bg-(--palette-surface-3)'
    : onMainPath && !selected
      ? 'bg-(--palette-primary-wash)'
      : 'bg-(--palette-surface)';
  const ring = selected ? 'ring-2 ring-primary-700/25' : '';

  return [width, colour, fill, ring].join(' ');
}

/** The look of a "+N" chip, shared by the chip node and its legend sample. */
export const CHIP_LOOK =
  'rounded-full border border-(--palette-line) bg-(--palette-surface-3) text-xs font-semibold text-(--palette-ink) tabular-nums';

/**
 * How an edge is stroked: the main path solid teal, the focus path red (animated by
 * `toFlowEdges`), the line to a chip thin, everything else plain grey.
 */
export function edgeStyle(edge: LineageEdge): CSSProperties {
  if (edge.path === 'main') return { stroke: 'var(--color-primary-600)', strokeWidth: 2 };
  if (edge.path === 'focus') return { stroke: 'var(--palette-danger)', strokeWidth: 1.5 };
  if (edge.toChip) return { stroke: 'var(--palette-line)', strokeWidth: 1 };
  return { stroke: 'var(--palette-line-strong)', strokeWidth: 1 };
}
