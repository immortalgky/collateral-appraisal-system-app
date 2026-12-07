import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import Badge from '@/shared/components/Badge';
import Icon from '@/shared/components/Icon';
import Input from '@/shared/components/Input';
import { searchLineage, type LineageLabels, type LineageModel } from './lineageModel';
import { BELOW_AXIS_TOP_CLASS } from './timelineAxis';

interface LineageSearchProps {
  model: LineageModel;
  labels: LineageLabels;
  /** Acts like clicking the card: the row becomes the viewing node and the camera moves to it. */
  onPick: (key: string) => void;
  /** True in the timeline view: the box sits under the pinned time axis instead of at the top. */
  belowAxis: boolean;
}

// No. · appraisal number · type · status. No column is `auto`: the header and each row are separate grids, so an
// `auto` column would take its own content's width in each and the columns would not line up. The number column
// fits an 8-digit number, the status column "Under Review"; the type takes what is left.
const ROW_GRID = 'grid grid-cols-[2.5rem_6rem_minmax(0,1fr)_7.5rem] items-center gap-3';
// Reserved on the header and the list alike, so the list's scrollbar does not make its rows narrower.
const GUTTER = '[scrollbar-gutter:stable]';

/**
 * The lineage search, top left of the canvas. Focusing the box opens every appraisal of the lineage,
 * oldest first; typing filters by appraisal number. Arrow keys move from the box through the rows and back; Esc,
 * a click outside or a pick closes it.
 */
function LineageSearch({ model, labels, onPick, belowAxis }: LineageSearchProps) {
  const { t } = useTranslation('appraisal');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const rows = useMemo(() => searchLineage(model, query), [model, query]);
  const headers = [
    t('activityTracking.lineage.search.no'),
    t('activityTracking.lineage.detail.number'),
    t('activityTracking.lineage.detail.type'),
    t('activityTracking.lineage.detail.status'),
  ];

  useEffect(() => {
    if (!open) return;
    const closeOutside = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Only while the list is open: the slide-over around the search closes on any Escape not stopped here.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    // Capture phase: React Flow's pan/zoom stops the canvas's pointer events from bubbling, so a bubbling
    // listener never heard a click on the canvas.
    document.addEventListener('pointerdown', closeOutside, true);
    document.addEventListener('keydown', closeOnEscape, true);
    return () => {
      document.removeEventListener('pointerdown', closeOutside, true);
      document.removeEventListener('keydown', closeOnEscape, true);
    };
  }, [open]);

  // Arrow keys from the box (`from` = -1) or a row: down to the next row, up to the one before, past the first
  // back to the box. Moving focus also scrolls the row into view.
  const moveFocus = (e: ReactKeyboardEvent, from: number) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    setOpen(true);
    const to = from + (e.key === 'ArrowDown' ? 1 : -1);
    const buttons = listRef.current?.querySelectorAll('button');
    if (to < 0) inputRef.current?.focus();
    else if (buttons?.length) buttons[Math.min(to, buttons.length - 1)].focus();
  };

  const pick = (key: string) => {
    setOpen(false);
    setQuery('');
    onPick(key);
  };

  return (
    // While open it stretches to the bottom so a long list can scroll; the box itself lets clicks through to the
    // canvas, only the field and the list take them.
    <div
      ref={boxRef}
      className={clsx(
        'pointer-events-none absolute left-3 z-10 flex w-[28rem] max-w-[calc(100%-1.5rem)] flex-col gap-1.5',
        belowAxis ? BELOW_AXIS_TOP_CLASS : 'top-3',
        open && 'bottom-3',
      )}
      onBlur={e => {
        // A null relatedTarget (click on a non-focusable spot) is left to the pointerdown handler.
        const next = e.relatedTarget as Node | null;
        if (next && !boxRef.current?.contains(next)) setOpen(false);
      }}
    >
      <div className="pointer-events-auto">
        <Input
          ref={inputRef}
          value={query}
          onChange={e => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={e => moveFocus(e, -1)}
          placeholder={t('activityTracking.lineage.search.placeholder')}
          aria-label={t('activityTracking.lineage.search.placeholder')}
          aria-expanded={open}
          aria-controls={listId}
          leftIcon={<Icon name="magnifying-glass" style="regular" className="text-sm" />}
        />
      </div>

      {open && (
        <div
          id={listId}
          className="pointer-events-auto flex min-h-0 flex-col overflow-hidden rounded-lg border border-(--palette-line) bg-(--palette-surface) shadow-lg"
        >
          <div
            className={clsx(
              ROW_GRID,
              GUTTER,
              // shrink-0: with its overflow hidden, a flex item may otherwise shrink below its text.
              'shrink-0 overflow-y-hidden border-b border-(--palette-line-soft) bg-(--palette-surface-2) px-3 py-2 text-xs font-semibold text-(--palette-ink-2)',
            )}
          >
            {headers.map((label, i) => (
              <span key={label} title={label} className={clsx('truncate', i === 0 && 'text-right')}>
                {label}
              </span>
            ))}
          </div>

          {rows.length === 0 ? (
            <p className="px-3 py-4 text-sm text-(--palette-ink-2)">
              {t('activityTracking.lineage.search.noMatch')}
            </p>
          ) : (
            <ul ref={listRef} className={clsx(GUTTER, 'min-h-0 overflow-y-auto py-1')}>
              {rows.map(({ key, no, node }, i) => {
                const number = node.appraisalNumber ?? t('activityTracking.lineage.legacyBook');
                const type = node.isLegacyBook
                  ? t('activityTracking.lineage.legacyBook')
                  : (labels.type(node.appraisalType) ?? '—');
                return (
                  <li key={key}>
                    <button
                      type="button"
                      onClick={() => pick(key)}
                      onKeyDown={e => moveFocus(e, i)}
                      className={clsx(
                        ROW_GRID,
                        'w-full cursor-pointer px-3 py-2 text-left text-sm text-(--palette-ink) -outline-offset-2! hover:bg-(--palette-surface-2) focus-visible:bg-(--palette-surface-2)',
                      )}
                    >
                      <span className="text-right text-(--palette-ink-2) tabular-nums">{no}</span>
                      <span className="truncate font-medium tabular-nums" title={number}>
                        {number}
                      </span>
                      <span className="truncate text-xs text-(--palette-ink-2)" title={type}>
                        {type}
                      </span>
                      {node.status ? (
                        <Badge
                          type="status"
                          value={node.status}
                          size="sm"
                          className="whitespace-nowrap"
                        />
                      ) : (
                        <span className="text-(--palette-ink-3)">—</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default LineageSearch;
