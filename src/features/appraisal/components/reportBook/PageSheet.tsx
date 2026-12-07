import { useCallback, useEffect, useState, type ReactNode } from 'react';
import ImageToolbar from './ImageToolbar';
import RunningBands from './RunningBands';
import { type SheetZoom, useSheetZoom } from './sheetZoom';
import type { Editor } from '@tiptap/react';
import { useTranslation } from 'react-i18next';

import { type Layout, type Orientation, geometry, layoutPages } from './pageLayout';
import { useElementWidth } from './useElementWidth';

/** Typing stops for this long before the pages are laid out again. */
const IDLE_MS = 120;
/** The canvas around the sheet. */
const CANVAS_PAD = 16;

/** The book's own face: Sarabun carries the Thai and the Latin of the PDF. */
const FONT = "'Sarabun','Noto Sans Thai','Thonburi','Leelawadee UI',sans-serif";

/**
 * Keeps the editor's pages laid out: lays them out now, and again whenever the text changes, the
 * content resizes (a picture loads, the font arrives) or the paper turns. Returns how many pages.
 */
const usePageCount = (editor: Editor | null, orientation: Orientation, scale: number) => {
  const [layout, setLayout] = useState<Layout>({
    sheets: [{ orientation, start: 0 }],
    widest: orientation,
  });
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    let timer: number | undefined;
    const run = () => {
      if (!editor.isDestroyed) setLayout(layoutPages(editor.view, orientation, scale));
    };
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, IDLE_MS);
    };
    run();
    editor.on('update', later);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(later);
    observer?.observe(editor.view.dom);
    void document.fonts?.ready.then(later);
    return () => {
      window.clearTimeout(timer);
      editor.off('update', later);
      observer?.disconnect();
    };
  }, [editor, orientation, scale]);
  return layout;
};

interface PageSheetProps {
  editor: Editor | null;
  orientation: Orientation;
  /** The editor's content: it is drawn on the sheet. */
  children: ReactNode;
  /** Draw the faint running header and footer. A part the book prints raw (the cover) has none. */
  runningBands?: boolean;
  /** The zoom, shared with the control that changes it; the sheet has its own when none is given. */
  zoom?: SheetZoom;
  /** Told the scale that makes the sheet fit the pane (the zoom control needs it). */
  onFit?: (fitScale: number) => void;
}

/**
 * The editor's writing surface as the printed page (WYSIWYG): an A4 sheet with the book's margins on
 * a grey canvas, scaled to the pane's width, a gap where each page ends, and the running header and
 * footer as faint bands. Approximate: the PDF is authoritative.
 */
const PageSheet = ({
  editor,
  orientation,
  children,
  runningBands = true,
  zoom: shared,
  onFit,
}: PageSheetProps) => {
  const { t } = useTranslation('appraisal');
  // the widest paper of the section sets the width of the sheet and of the column the text flows in
  const [widest, setWidest] = useState<Orientation>(orientation);
  const g = geometry(widest);
  const [measureRef, width] = useElementWidth();
  // the canvas is also where the photo tools are drawn (outside the scaled sheet)
  const [canvas, setCanvas] = useState<HTMLElement | null>(null);
  const canvasRef = useCallback(
    (el: HTMLElement | null) => {
      setCanvas(el);
      measureRef(el);
    },
    [measureRef],
  );
  // The page is laid out, and the text measured, at its real A4 width; only the picture is scaled.
  // "Fit" is never larger than the page itself; a zoom beyond it scrolls sideways.
  const own = useSheetZoom();
  const zoom = shared ?? own;
  const fitScale = width ? Math.min(1, (width - 2 * CANVAS_PAD) / g.w) : 1;
  const scale = zoom.scaleOf(fitScale);
  useEffect(() => onFit?.(fitScale), [fitScale, onFit]);
  const { sheets, widest: laid } = usePageCount(editor, orientation, scale);
  useEffect(() => setWidest(laid), [laid]);
  const pages = sheets.length;
  const lastSheet = sheets[pages - 1];
  const sheetH = lastSheet.start + geometry(lastSheet.orientation).h;

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a keyboard-zoom region, not a control
    <div
      ref={canvasRef}
      // Ctrl/Cmd + = - 0 zoom the sheet; none of them is a key of the editor's
      tabIndex={-1}
      role="group"
      aria-label={t('reportBook.editor.sheet')}
      onKeyDown={zoom.onKeyDown(fitScale)}
      className="relative min-h-0 flex-1 overflow-auto bg-(--palette-surface-3) outline-none"
      style={{ padding: CANVAS_PAD }}
    >
      <div
        className="mx-auto"
        style={{ width: g.w * scale, height: sheetH * scale }}
        data-testid="page-frame"
      >
        <div
          data-testid="page-sheet"
          data-orientation={orientation}
          data-pages={pages}
          // the editor's own drop line (it draws into this sheet) is for text and blocks: while the bar of a row of pictures is shown it would only say something else
          className="relative [&:has(.rb-drop-after)_.prosemirror-dropcursor-block]:hidden! [&:has(.rb-drop-after)_.prosemirror-dropcursor-inline]:hidden! [&:has(.rb-drop-before)_.prosemirror-dropcursor-block]:hidden! [&:has(.rb-drop-before)_.prosemirror-dropcursor-inline]:hidden!"
          style={{
            width: g.w,
            minHeight: sheetH,
            padding: `${g.my}px ${g.mx}px`,
            boxSizing: 'border-box',
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            fontFamily: FONT,
          }}
        >
          {/* the paper of each page (behind the text): a sheet is as wide and as high as its own orientation, centred */}
          {sheets.map((sheet, k) => {
            const p = geometry(sheet.orientation);
            return (
              <div
                key={k}
                data-testid="page-paper"
                data-orientation={sheet.orientation}
                aria-hidden
                className="pointer-events-none absolute -z-10 bg-white shadow-[0_1px_4px_rgba(0,0,0,0.25)]"
                style={{ top: sheet.start, left: (g.w - p.w) / 2, width: p.w, height: p.h }}
              />
            );
          })}
          {/* the running header and footer of each page, faint and not editable */}
          {runningBands &&
            sheets.map((sheet, k) => (
              <RunningBands
                key={k}
                orientation={sheet.orientation}
                pageNumberLabel={String(k + 1)}
                top={sheet.start}
                left={(g.w - geometry(sheet.orientation).w) / 2}
              />
            ))}
          {children}
          {/* where one page ends: a grey gap, named by the page that follows */}
          {sheets.slice(0, -1).map((sheet, k) => (
            <div
              key={k}
              data-testid="page-gap"
              aria-hidden
              className="pointer-events-none absolute right-0 left-0 flex items-center justify-center text-xs font-medium text-(--palette-ink-2)"
              style={{ top: sheet.start + geometry(sheet.orientation).h, height: g.band }}
            >
              {t('reportBook.editor.pageLabel', { n: k + 2 })}
            </div>
          ))}
        </div>
      </div>
      {editor && canvas && <ImageToolbar editor={editor} canvas={canvas} />}
    </div>
  );
};

export default PageSheet;
