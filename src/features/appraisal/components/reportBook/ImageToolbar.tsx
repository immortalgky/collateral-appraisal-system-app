import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { type Editor, useEditorState } from '@tiptap/react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import Icon from '@shared/components/Icon';
import { MAX_CAPTION, MIN_IMAGE_WIDTH } from './sectionDoc';
import { selectedImage } from './sectionExtensions';

const PRESETS = [25, 50, 75, 100] as const;
/** Dragging a corner moves the width in steps of this many percent. */
const STEP = 5;

interface Box {
  /** The photo and its cell, relative to the canvas' scrolled content. */
  img: { left: number; top: number; width: number; height: number };
  cell: { width: number };
}

const seg = (on: boolean) =>
  clsx(
    'h-7 min-w-7 cursor-pointer rounded-md px-2 text-xs',
    on
      ? 'bg-(--palette-accent-wash) font-semibold text-(--palette-accent-ink)'
      : 'text-(--palette-ink) hover:bg-(--palette-surface-3)',
  );

/**
 * What goes with a selected photo: a bar above it (photos per row, size presets, caption, delete) and
 * a handle on each corner to drag its size. It lives outside the scaled sheet, so it keeps its size
 * when the page is scaled down; its place is the photo's, read after every change.
 */
const ImageToolbar = ({ editor, canvas }: { editor: Editor; canvas: HTMLElement }) => {
  const { t } = useTranslation('appraisal');
  const sel = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const s = e && selectedImage(e.state);
      return s
        ? {
            pos: s.from,
            width: (s.node.attrs.width as number | null) ?? null,
            columns: Number(s.$from.parent.attrs.columns) || 1,
            // a picture in a table cell stands alone: there is no row to set
            inRow: s.$from.parent.type.name === 'imageRow',
            // its place among the row's pictures (a row of one has nowhere to move to)
            index: s.$from.index(),
            count: s.$from.parent.childCount,
            caption: String(s.node.attrs.caption ?? ''),
            align: (s.node.attrs.align as 'left' | 'right' | null) ?? 'center',
          }
        : null;
    },
  });
  const [box, setBox] = useState<Box | null>(null);
  const [editing, setEditing] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const [barW, setBarW] = useState(0);

  const focusOnMount = useCallback((el: HTMLInputElement | null) => el?.focus(), []);

  // Read where the photo is now (the editor has drawn it by the time React renders this): after
  // every render, on purpose, since a scroll, a resize or a page move shifts it without a new selection.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const fig = sel ? editor.view.nodeDOM(sel.pos) : null;
    const img = fig instanceof HTMLElement ? fig.querySelector('img') : null;
    if (!sel || !fig || !img) {
      setBox(null);
      return;
    }
    const c = canvas.getBoundingClientRect();
    const r = img.getBoundingClientRect();
    const next: Box = {
      img: {
        left: r.left - c.left + canvas.scrollLeft,
        top: r.top - c.top + canvas.scrollTop,
        width: r.width,
        height: r.height,
      },
      cell: { width: (fig as HTMLElement).getBoundingClientRect().width },
    };
    setBox(prev => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    setBarW(barRef.current?.offsetWidth ?? 0);
  });

  if (!sel || !box || !editor.isEditable) return null;

  const run = () => editor.chain().focus();
  const current = sel.width ?? 100;
  const above = box.img.top - 44;
  const barTop = above < canvas.scrollTop + 4 ? box.img.top + box.img.height + 8 : above;
  const half = barW / 2;
  const barLeft = Math.min(
    Math.max(box.img.left + box.img.width / 2, half + 8),
    Math.max(canvas.scrollLeft + canvas.clientWidth - half - 8, half + 8),
  );

  /** A corner is dragged: the photo is centred in its cell, so it grows twice as fast as the pointer. */
  const drag = (dir: 1 | -1) => (event: ReactPointerEvent) => {
    event.preventDefault();
    const fig = editor.view.nodeDOM(sel.pos) as HTMLElement | null;
    const img = fig?.querySelector('img');
    if (!fig || !img) return;
    // the width 100% stands for: the grid cell of a row, or the content of the table cell the picture is in
    const td = fig.closest('td, th');
    const cs = td ? getComputedStyle(td) : null;
    const cell =
      (td && cs
        ? td.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)
        : fig.getBoundingClientRect().width) || 1;
    const start = img.getBoundingClientRect().width;
    const x0 = event.clientX;
    let pct = sel.width ?? 100;
    const move = (e: PointerEvent) => {
      const wide = start + 2 * dir * (e.clientX - x0);
      pct = Math.min(
        100,
        Math.max(MIN_IMAGE_WIDTH, Math.round((wide / cell) * (100 / STEP)) * STEP),
      );
      img.style.width = `${pct}%`; // shown while dragging; the edit is made once, when it is let go
      if (td) {
        fig.style.setProperty('--rb-w', `${pct}%`);
        fig.toggleAttribute('data-w', true);
      }
      img.classList.remove('rb-fit');
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      run().setImageWidth(pct).run();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const corners: { key: string; x: number; y: number; dir: 1 | -1; cursor: string }[] = [
    { key: 'nw', x: 0, y: 0, dir: -1, cursor: 'nwse-resize' },
    { key: 'ne', x: 1, y: 0, dir: 1, cursor: 'nesw-resize' },
    { key: 'sw', x: 0, y: 1, dir: -1, cursor: 'nesw-resize' },
    { key: 'se', x: 1, y: 1, dir: 1, cursor: 'nwse-resize' },
  ];

  return (
    <>
      {corners.map(c => (
        <span
          key={c.key}
          data-testid={`image-handle-${c.key}`}
          aria-hidden
          onPointerDown={drag(c.dir)}
          className="absolute z-20 size-2.5 rounded-[2px] border border-white bg-(--palette-accent) shadow"
          style={{
            left: box.img.left + c.x * box.img.width - 5,
            top: box.img.top + c.y * box.img.height - 5,
            cursor: c.cursor,
            touchAction: 'none',
          }}
        />
      ))}
      <div
        ref={barRef}
        role="toolbar"
        aria-label={t('reportBook.editor.image.tools')}
        // the buttons keep the photo selected; the caption field takes the focus it needs
        onMouseDown={e => {
          if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
        }}
        className="absolute z-30 flex max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-(--palette-line) bg-(--palette-surface) p-1 shadow-(--palette-shadow-lift)"
        style={{ left: barLeft, top: barTop }}
      >
        {sel.inRow && (
          <div
            role="radiogroup"
            aria-label={t('reportBook.editor.perRow')}
            className="flex items-center gap-0.5"
          >
            {([1, 2, 3] as const).map(n => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={sel.columns === n}
                aria-label={t('reportBook.editor.perRowN', { n })}
                title={t('reportBook.editor.perRowN', { n })}
                onClick={() => run().setRowColumns(n).run()}
                className={seg(sel.columns === n)}
              >
                {n}
              </button>
            ))}
          </div>
        )}
        {sel.inRow && sel.count > 1 && (
          <div className="flex items-center gap-0.5">
            {([-1, 1] as const).map(dir => {
              const off = sel.index + dir < 0 || sel.index + dir >= sel.count;
              const label = t(
                dir < 0 ? 'reportBook.editor.image.moveLeft' : 'reportBook.editor.image.moveRight',
              );
              return (
                <button
                  key={dir}
                  type="button"
                  aria-label={label}
                  title={label}
                  disabled={off}
                  onClick={() => run().moveImageInRow(dir).run()}
                  className={clsx(
                    seg(false),
                    'disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent',
                  )}
                >
                  <Icon
                    name={dir < 0 ? 'chevron-left' : 'chevron-right'}
                    style="regular"
                    className="size-3.5"
                  />
                </button>
              );
            })}
          </div>
        )}
        <div
          role="radiogroup"
          aria-label={t('reportBook.editor.image.size')}
          className="flex items-center gap-0.5"
        >
          {PRESETS.map(n => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={current === n}
              aria-label={t('reportBook.editor.image.sizeN', { n })}
              title={t('reportBook.editor.image.sizeN', { n })}
              onClick={() => run().setImageWidth(n).run()}
              className={seg(current === n)}
            >
              {n}%
            </button>
          ))}
        </div>
        <div
          role="radiogroup"
          aria-label={t('reportBook.editor.image.align')}
          className="flex items-center gap-0.5"
        >
          {(['left', 'center', 'right'] as const).map(a => (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={sel.align === a}
              aria-label={t(`reportBook.editor.align.${a}`)}
              title={t(`reportBook.editor.align.${a}`)}
              onClick={() => run().setImageAlign(a).run()}
              className={seg(sel.align === a)}
            >
              <Icon name={`align-${a}`} style="regular" className="size-3.5" />
            </button>
          ))}
        </div>
        {editing ? (
          <input
            ref={focusOnMount}
            defaultValue={sel.caption}
            maxLength={MAX_CAPTION}
            aria-label={t('reportBook.editor.image.caption')}
            placeholder={t('reportBook.editor.image.caption')}
            onKeyDown={e => {
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') {
                e.stopPropagation();
                e.currentTarget.value = sel.caption;
                e.currentTarget.blur();
              }
            }}
            onBlur={e => {
              setEditing(false);
              if (e.currentTarget.value !== sel.caption)
                run().setImageCaption(e.currentTarget.value).run();
              else run().run();
            }}
            className="h-7 w-44 rounded-md border border-(--palette-input-edge) px-2 text-xs"
          />
        ) : (
          <button
            type="button"
            aria-label={t('reportBook.editor.image.editCaption')}
            title={t('reportBook.editor.image.editCaption')}
            onClick={() => setEditing(true)}
            className={seg(false)}
          >
            <Icon name="pen" style="regular" className="size-3.5" />
          </button>
        )}
        <button
          type="button"
          aria-label={t('reportBook.editor.image.delete')}
          title={t('reportBook.editor.image.delete')}
          onClick={() => run().deleteImage().run()}
          className="h-7 min-w-7 cursor-pointer rounded-md px-2 text-xs text-(--palette-req) hover:bg-(--palette-surface-3)"
        >
          <Icon name="trash" style="regular" className="size-3.5" />
        </button>
      </div>
    </>
  );
};

export default ImageToolbar;
