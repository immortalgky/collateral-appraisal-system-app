/**
 * A per-row decision control (Release / Route Back / Recall / Remove).
 *
 * Circular icon-only buttons: labelled pills wrapped onto two lines in the Decision column and
 * ate the width the data needed. The label survives as `title` + `aria-label`, so the action is
 * still announced to screen readers and discoverable on hover.
 *
 * One component for all four so size and icon scale can't drift between them.
 */
import type { ButtonHTMLAttributes } from 'react';
import clsx from 'clsx';

import Icon from '@/shared/components/Icon';

type ActionTone = 'emerald' | 'red' | 'amber' | 'slate' | 'violet';

/**
 * Resting state is a soft tint; hover deepens it. `slate` is the neutral destructive default —
 * Remove sits grey at rest and only turns red on hover, so a row of items doesn't read as a
 * row of warnings.
 */
const TONES: Record<ActionTone, string> = {
  emerald:
    'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white focus-visible:ring-emerald-400',
  red: 'bg-(--palette-req-wash) text-(--palette-danger) hover:bg-red-500 hover:text-white focus-visible:ring-red-400',
  amber:
    'bg-(--palette-warn-wash) text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-white focus-visible:ring-amber-400',
  slate:
    'bg-(--palette-surface-3) text-(--palette-gray-500) hover:bg-red-500 hover:text-white focus-visible:ring-(--palette-line-strong)',
  // Agenda accent (see AGENDA_ACCENT) — the move-agenda control.
  violet:
    'bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 hover:bg-violet-600 hover:text-white focus-visible:ring-violet-400',
};

/** Pressed state for toggle-style buttons (e.g. the open move-agenda panel): solid fill. */
const ACTIVE = 'bg-violet-600 text-white focus-visible:ring-violet-400';

interface DecisionActionButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'> {
  tone: ActionTone;
  icon: string;
  /** Becomes the tooltip and, unless `aria-label` is passed, the accessible name — required, since there is no visible text. */
  label: string;
  /** Solid-filled "panel open" state; only meaningful for the `violet` tone. */
  active?: boolean;
}

const DecisionActionButton = ({
  tone,
  icon,
  label,
  active,
  className,
  ...props
}: DecisionActionButtonProps) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    className={clsx(
      'inline-flex size-7 shrink-0 items-center justify-center rounded-full',
      'transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1',
      'disabled:cursor-not-allowed disabled:opacity-50',
      active ? ACTIVE : TONES[tone],
      className,
    )}
    {...props}
  >
    <Icon name={icon} style="solid" className="size-3" />
  </button>
);

export default DecisionActionButton;
