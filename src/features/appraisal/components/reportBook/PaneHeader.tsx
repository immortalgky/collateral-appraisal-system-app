import type { ReactNode } from 'react';

interface PaneHeaderProps {
  title: string;
  /** Small, quiet, on the title's line (a link to where the data lives). */
  titleExtra?: ReactNode;
  /** One line under the title (tags, a hint): it never wraps, so what does not fit is cut. */
  sub?: ReactNode;
  /** Quiet text at the right when there is no action. */
  aside?: string;
  /** What changes the view (the zoom): at the left of the controls' own row when the header is narrow. */
  tools?: ReactNode;
  /** The status pill, the save button: at the right. */
  actions?: ReactNode;
}

/**
 * The title row of the middle pane. A container query, not a viewport one: the pane's width depends on
 * the app's side panels. Wide, the title and the controls share one row; narrow, the title has its row
 * (one line, cut with an ellipsis: the full text is its tooltip) and the controls are a row under it,
 * the tools at the left and the actions at the right.
 */
const PaneHeader = ({ title, titleExtra, sub, aside, tools, actions }: PaneHeaderProps) => (
  <div className="@container sticky top-0 z-10 shrink-0 rounded-t-2xl border-b border-(--palette-line) bg-(--palette-surface) px-5 py-3.5">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="min-w-0 basis-full @min-[56rem]:flex-1 @min-[56rem]:basis-48">
        <div className="flex items-baseline gap-x-3">
          <h3
            className="min-w-0 truncate text-base font-semibold text-(--palette-ink)"
            title={title}
          >
            {title}
          </h3>
          {titleExtra && <span className="shrink-0">{titleExtra}</span>}
        </div>
        {sub && (
          <div className="mt-1 flex items-center gap-2 overflow-hidden text-xs whitespace-nowrap text-(--palette-ink-2)">
            {sub}
          </div>
        )}
      </div>
      {aside && <span className="shrink-0 text-xs text-(--palette-ink-2)">{aside}</span>}
      {tools && <div className="mr-auto flex shrink-0 items-center">{tools}</div>}
      {actions && <div className="ml-auto flex shrink-0 items-center gap-2.5">{actions}</div>}
    </div>
  </div>
);

export default PaneHeader;

const PILL = {
  saved: 'bg-(--palette-accent-wash) text-(--palette-accent-ink)',
  unsaved: 'bg-(--palette-warn-wash) text-(--palette-warn)',
  locked: 'bg-(--palette-surface-3) text-(--palette-ink-2)',
} as const;

/** The status pill beside the Save button: saved, unsaved edits, or locked. */
export const StatusPill = ({
  tone,
  children,
  className = '',
}: {
  tone: keyof typeof PILL;
  children: string;
  className?: string;
}) => (
  <span
    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${PILL[tone]} ${className}`}
  >
    {children}
  </span>
);
