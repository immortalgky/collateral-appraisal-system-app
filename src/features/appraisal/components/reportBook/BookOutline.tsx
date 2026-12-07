import { Fragment } from 'react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import Icon from '@shared/components/Icon';
import type { OutlineItem } from '../../api/reportBook';
import {
  APPENDIX_KEY,
  FRONT_KEYS,
  INTRO_KEY,
  groupsOf,
  isShown,
  numberText,
  pageText,
  rowId,
} from './partMeta';

interface BookOutlineProps {
  items: OutlineItem[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  /** Row ids with edits that are not saved (shown as a tag). */
  unsavedIds: ReadonlySet<string>;
  readOnly: boolean;
  onInsertAfter: (item: OutlineItem) => void;
  /** What a row is called: its title, or for an untitled page "Inserted page" and the start of its text. */
  labelOf: (item: OutlineItem) => string;
  onReplace: (item: OutlineItem) => void;
  onRestore: (item: OutlineItem) => void;
  /** Delete a custom section (a replacement goes back to the system's text). */
  onDelete: (item: OutlineItem) => void;
  /** Is this custom row a replacement of a system part (its delete is then a "use system data")? */
  isReplacement: (item: OutlineItem) => boolean;
  /** Hide a system part from the book, and show it again. */
  onHide: (item: OutlineItem) => void;
  onShow: (item: OutlineItem) => void;
  /** A section is being added after this row: a placeholder shows there, and adding is off until it is done. */
  pendingAdd?: { afterId: string } | null;
  /** The part whose "write my own" is loading its text: its button spins, the others wait. */
  startingKey?: string;
  /** A narrow rail: only the numbers and badges, the title as a tooltip. */
  collapsed?: boolean;
}

const Tag = ({ tone, children }: { tone: 'custom' | 'warn'; children: string }) => (
  <span
    className={clsx(
      'rounded px-1.5 text-xs font-semibold',
      tone === 'custom' && 'bg-blue-50 text-blue-700',
      tone === 'warn' && 'bg-(--palette-warn-wash) text-(--palette-warn)',
    )}
  >
    {children}
  </span>
);

/** The book's table of contents in print order, with the "add a section" and "replace" actions. */
const BookOutline = ({
  items,
  selectedId,
  onSelect,
  unsavedIds,
  readOnly,
  onInsertAfter,
  labelOf,
  onReplace,
  onRestore,
  onDelete,
  isReplacement,
  onHide,
  onShow,
  pendingAdd = null,
  startingKey,
  collapsed = false,
}: BookOutlineProps) => {
  const { t } = useTranslation('appraisal');
  // A part the book does not print has no row. Its neighbours still insert after their own part
  // key, which is the same place in the book, since the hidden part prints nothing.
  const rows = items.filter(isShown);
  const groups = groupsOf(rows);
  const titleOf = (id: string | null | undefined) => {
    const own = items.find(i => i.kind === 'custom' && i.sectionId === id);
    return own ? labelOf(own) : '';
  };
  const staticFront = !items.some(i => i.kind === 'system' && FRONT_KEYS.has(i.key));
  const prefix = t('reportBook.outline.pagePrefix');
  const groupLabel = {
    front: t('reportBook.outline.groupFront'),
    body: t('reportBook.outline.groupBody'),
    tail: t('reportBook.outline.groupTail'),
  };

  if (collapsed) {
    return (
      <ol
        className="flex flex-col items-center gap-1 px-1 pb-3"
        aria-label={t('reportBook.outline.title')}
      >
        {rows.map(item => {
          const id = rowId(item);
          const on = id === selectedId;
          const replaced = item.kind === 'system' && item.status === 'replaced';
          const hidden = item.kind === 'system' && item.status === 'hidden';
          const todo =
            item.kind === 'system' && item.key === INTRO_KEY && item.status === 'printed';
          return (
            <Fragment key={id}>
              <li className="relative">
                <button
                  type="button"
                  onClick={() => onSelect(id)}
                  aria-current={on ? 'true' : undefined}
                  aria-label={labelOf(item)}
                  title={labelOf(item)}
                  className={clsx(
                    'flex size-9 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold',
                    todo
                      ? 'bg-(--palette-warn-wash) text-(--palette-ink)'
                      : on
                        ? 'bg-(--palette-accent-wash) text-(--palette-accent-ink)'
                        : 'text-(--palette-ink-2) hover:bg-(--palette-surface-2)',
                    todo && on && 'ring-1 ring-(--palette-accent) ring-inset',
                    replaced && 'line-through',
                    hidden && 'line-through opacity-50',
                  )}
                >
                  {/* An unnumbered part (cover, appendix) has no number to show: a dot marks its place. */}
                  {numberText(item) || '•'}
                </button>
                {unsavedIds.has(id) ? (
                  <span
                    aria-hidden
                    className="absolute top-1 right-1 size-2 rounded-full bg-(--palette-warn)"
                  />
                ) : (
                  item.kind === 'custom' && (
                    <span
                      aria-hidden
                      className="absolute top-1 right-1 size-2 rounded-full bg-blue-500"
                    />
                  )
                )}
              </li>
              {pendingAdd?.afterId === id && (
                <li
                  data-testid="pending-row"
                  aria-busy="true"
                  aria-label={t('reportBook.pending.newPage')}
                  title={t('reportBook.pending.newPage')}
                  className="flex size-9 items-center justify-center rounded-lg bg-(--palette-accent-wash)"
                >
                  <Icon
                    name="spinner"
                    style="solid"
                    className="animate-spin text-(--palette-ink-2)"
                  />
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    );
  }

  return (
    <ol className="flex flex-col px-2 pb-3" aria-label={t('reportBook.outline.title')}>
      {/* Until the API lists the cover and the summary page, they are static rows (always printed). */}
      {staticFront && (
        <>
          <li aria-hidden className="px-2.5 pb-1 pt-1 text-xs font-medium text-(--palette-ink-2)">
            {groupLabel.front}
          </li>
          {[
            [t('reportBook.outline.coverTitle'), t('reportBook.outline.coverSource')],
            [t('reportBook.outline.summaryTitle'), t('reportBook.outline.summarySource')],
          ].map(([title, source]) => (
            <li
              key={title}
              className="flex items-center gap-2.5 px-2.5 py-2"
              data-testid="static-row"
            >
              <span className="w-5 shrink-0" />
              <span className="flex min-w-0 flex-col">
                <span className="text-sm font-medium leading-snug text-(--palette-ink)">
                  {title}
                </span>
                <span className="text-xs text-(--palette-ink-2)">{source}</span>
              </span>
            </li>
          ))}
        </>
      )}
      {rows.map((item, index) => {
        const id = rowId(item);
        const on = id === selectedId;
        const custom = item.kind === 'custom';
        const replaced = !custom && item.status === 'replaced';
        const hidden = !custom && item.status === 'hidden';
        // The intro is the part the appraiser is expected to fill in: soft yellow while it is still the
        // system's (printed); once an own version stands in for it the row is struck and this one is plain.
        const todo = !custom && item.key === INTRO_KEY && item.status === 'printed';
        const unsaved = unsavedIds.has(id);
        const pages = replaced || hidden ? '' : pageText(item, prefix);
        const showGroup =
          groups[index] !== (groups[index - 1] ?? (staticFront ? 'front' : undefined)); // static rows already head 'front'
        const canReplace = !readOnly && item.replaceable && !replaced && !hidden && !custom;
        // Small ghost icon actions on the right of the row: write my own, hide / show, delete.
        // (A replaced system row has its own "restore" link; a custom row's delete is its action.)
        const startingThis = startingKey === item.key;
        const actions = readOnly
          ? []
          : [
              canReplace && {
                key: 'replace',
                label: t('reportBook.outline.replace'),
                icon: startingThis ? 'spinner' : 'pencil',
                run: () => onReplace(item),
                disabled: !!startingKey,
                busy: startingThis,
              },
              custom && {
                key: 'delete',
                label: isReplacement(item)
                  ? t('reportBook.custom.deleteRestore')
                  : t('reportBook.outline.deleteSection'),
                icon: 'trash',
                run: () => onDelete(item),
              },
              !custom &&
                item.replaceable && // the API only hides the parts it lets the appraiser replace
                item.status === 'printed' && {
                  key: 'hide',
                  label: t('reportBook.outline.hide'),
                  icon: 'eye-slash',
                  run: () => onHide(item),
                },
              hidden && {
                key: 'show',
                label: t('reportBook.outline.show'),
                icon: 'eye',
                run: () => onShow(item),
              },
            ].filter(a => !!a);
        const canInsert = !readOnly && item.insertable && !replaced;

        // A custom row says what it is with its chip alone; the others say where their text comes from.
        const source = hidden
          ? t('reportBook.outline.hiddenLabel')
          : item.status === 'skipped'
            ? t('reportBook.outline.appendixEmpty') // only the appendix is listed while it prints nothing
            : replaced
              ? t('reportBook.outline.replacedBy', { title: titleOf(item.replacedBySectionId) })
              : item.key === INTRO_KEY || item.key === APPENDIX_KEY
                ? t('reportBook.outline.typedHere')
                : t('reportBook.outline.fromSystem');

        return (
          <Fragment key={id}>
            {showGroup && (
              <li
                aria-hidden
                className="px-2.5 pb-1 pt-3 text-xs font-medium text-(--palette-ink-2) first:pt-1"
              >
                {groupLabel[groups[index]]}
              </li>
            )}
            <li className="group relative">
              <button
                type="button"
                onClick={() => onSelect(id)}
                aria-current={on ? 'true' : undefined}
                className={clsx(
                  'flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left',
                  todo
                    ? 'bg-(--palette-warn-wash)'
                    : on
                      ? 'bg-(--palette-accent-wash)'
                      : 'hover:bg-(--palette-surface-2)',
                  // selected and yellow: the yellow stays, an accent edge says it is the open one
                  todo && on && 'ring-1 ring-(--palette-accent) ring-inset',
                )}
              >
                <span
                  className={clsx(
                    'w-5 shrink-0 text-center text-sm font-semibold',
                    on ? 'text-(--palette-accent-ink)' : 'text-(--palette-ink-2)',
                  )}
                >
                  {numberText(item)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    className={clsx(
                      'text-sm leading-snug',
                      replaced || hidden
                        ? 'text-(--palette-ink-2) line-through'
                        : custom && !item.title.trim()
                          ? 'font-normal text-(--palette-ink-2) italic'
                          : on
                            ? 'font-semibold text-(--palette-accent-ink)'
                            : 'font-medium text-(--palette-ink)',
                    )}
                  >
                    {labelOf(item)}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-(--palette-ink-2)">
                    {!custom && <span>{source}</span>}
                    {custom && <Tag tone="custom">{t('reportBook.outline.tagCustom')}</Tag>}
                    {unsaved && <Tag tone="warn">{t('reportBook.unsavedTag')}</Tag>}
                  </span>
                </span>
                <span
                  className={clsx(
                    'shrink-0 text-right text-xs text-(--palette-ink-2) tabular-nums',
                    // the actions take this place while they show; the room is kept so a title wraps before them
                    actions.length > 0 &&
                      'min-w-[3.25rem] group-focus-within:invisible group-hover:invisible',
                    actions.length > 0 && on && 'invisible',
                  )}
                >
                  {pages}
                </span>
              </button>
              {actions.length > 0 && (
                <div
                  className={clsx(
                    'absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-0.5',
                    // on hover or focus of the row, and on the open one (touch has no hover)
                    on || startingThis
                      ? 'opacity-100'
                      : 'pointer-events-none opacity-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100',
                  )}
                >
                  {actions.map(action => (
                    <button
                      key={action.key}
                      type="button"
                      aria-label={action.label}
                      title={action.label}
                      disabled={action.disabled}
                      aria-busy={action.busy || undefined}
                      onClick={action.run}
                      className="flex size-6 cursor-pointer items-center justify-center rounded-md text-(--palette-ink-2) hover:bg-(--palette-surface-3) hover:text-(--palette-accent-ink) disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent disabled:hover:text-(--palette-ink-2)"
                    >
                      <Icon
                        name={action.icon}
                        style="solid"
                        className={clsx('text-[0.75rem]', action.busy && 'animate-spin')}
                      />
                    </button>
                  ))}
                </div>
              )}
              {replaced && !readOnly && (
                <button
                  type="button"
                  onClick={() => onRestore(item)}
                  className="ml-[2.375rem] mb-1 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-(--palette-accent-ink) hover:underline"
                >
                  <Icon name="rotate-left" style="solid" className="size-3" />
                  {t('reportBook.outline.restore')}
                </button>
              )}
              {canInsert && (
                <button
                  type="button"
                  aria-label={t('reportBook.outline.addAfter', { title: labelOf(item) })}
                  // one add at a time: a second click while one is on its way does nothing
                  disabled={!!pendingAdd}
                  aria-busy={pendingAdd?.afterId === id}
                  onClick={() => onInsertAfter(item)}
                  className="group/ins absolute inset-x-0 -bottom-1.5 z-10 flex h-3 cursor-pointer items-center justify-center disabled:cursor-default"
                >
                  <span className="absolute inset-x-2.5 top-[0.3125rem] h-0.5 rounded bg-primary-700 opacity-0 group-hover/ins:opacity-100 group-focus-visible/ins:opacity-100 group-disabled/ins:group-hover/ins:opacity-0" />
                  <span
                    className={clsx(
                      'relative inline-flex items-center gap-1 rounded-full bg-primary-700 px-2.5 text-xs font-semibold leading-[1.125rem] whitespace-nowrap text-white',
                      // while it is on its way the placeholder row below says so: the pill, which
                      // straddles this row's bottom edge, would sit on its chips
                      pendingAdd?.afterId === id
                        ? 'sr-only'
                        : 'opacity-0 group-hover/ins:opacity-100 group-focus-visible/ins:opacity-100 group-disabled/ins:group-hover/ins:opacity-0',
                    )}
                  >
                    {pendingAdd?.afterId === id ? (
                      <>
                        <Icon name="spinner" style="solid" className="animate-spin" />
                        {t('reportBook.pending.adding')}
                      </>
                    ) : (
                      t('reportBook.outline.add')
                    )}
                  </span>
                </button>
              )}
            </li>
            {pendingAdd?.afterId === id && (
              // the new page, on its way: selected at once, filled in when the server has made it
              <li
                data-testid="pending-row"
                aria-busy="true"
                className="flex animate-pulse items-center gap-2.5 rounded-lg bg-(--palette-accent-wash) px-2.5 py-2"
              >
                <Icon
                  name="spinner"
                  style="solid"
                  className="w-5 shrink-0 animate-spin text-(--palette-ink-2)"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-sm leading-snug font-semibold text-(--palette-accent-ink)">
                    {t('reportBook.pending.newPage')}
                  </span>
                  <span className="h-2 w-2/3 rounded bg-(--palette-surface-3)" />
                </span>
              </li>
            )}
          </Fragment>
        );
      })}
    </ol>
  );
};

export default BookOutline;
