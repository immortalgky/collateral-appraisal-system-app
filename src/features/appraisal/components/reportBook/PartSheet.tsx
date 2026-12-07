import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import DataErrorState from '@shared/components/DataErrorState';
import { useGetPartHtml, useGetReportValues } from '../../api/reportBook';
import RunningBands from './RunningBands';
import { printedPageLabel } from './partMeta';
import { geometry } from './pageLayout';
import type { SheetZoom } from './sheetZoom';
import { type PartSheetBox, layoutPartPages } from './partPages';
import { useElementWidth } from './useElementWidth';

/** A4 at 96 dpi. The part's html is laid out at this width and scaled down to the pane. */
const A4_WIDTH = 794;
const A4_HEIGHT = 1123;
/** No part is longer than this; a runaway document stops here. */
const MAX_PAGES = 20;
/** Parts that are a page box of their own (the cover, the summary): drawn as one sheet, not paginated. */
const PAGE_BOX_PARTS = new Set(['cover', 'summary']);
const G = geometry('Portrait');
const GL = geometry('Landscape');
/** Does the part's html hold a landscape piece? Then it is laid out, and drawn, as wide as a landscape sheet. */
/** What each part looked like last time (per appraisal), so its skeleton is the same shape. */
const lastShape = new Map<string, { wide: boolean; orientation: 'Portrait' | 'Landscape' }>();

const geometryOf = (s: PartSheetBox) => (s.orientation === 'Landscape' ? GL : G);
const hasLandscape = (html: string | undefined) =>
  !!html && html.includes('data-orientation="landscape"');

/**
 * One system part as the book prints it: its own html (from the current data) on a white A4 sheet,
 * on a grey canvas, scaled to the pane. The iframe is fed through `srcdoc`, never a URL, and the
 * sheet is as tall as the document inside it (measured on load, and again when it re-lays out, up to
 * `MAX_PAGES` pages). A part that runs over a page is drawn as the printed pages: one sheet each,
 * a grey gap between them, and the content pushed past each gap by the editor's page planner
 * (`layoutPartPages`: inline margins only, the frame never runs a script).
 *
 * The sandbox is `allow-same-origin` and NOT `allow-scripts`, on purpose. Reading the frame's height
 * needs the parent to be allowed into its document, which needs the same origin. The danger of
 * `allow-same-origin` is only in combining it with `allow-scripts` (a script could then remove its
 * own sandbox); with no script permission the frame runs no script at all, whatever the markup
 * holds, so the server's html can still never execute in the app. Do not add `allow-scripts`.
 */
/** The page on its way: a header band with the logo, a centred title and bars of text, shimmering. */
const SheetSkeleton = ({
  label,
  orientation,
  scale,
  left,
}: {
  label: string;
  orientation: 'Portrait' | 'Landscape';
  scale: number;
  left: number;
}) => {
  const g = geometry(orientation);
  const bar = (w: string, h = 12) => (
    <div className="shimmer rounded" style={{ width: w, height: h }} />
  );
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className="absolute top-0 bg-white shadow-md"
      style={{
        left,
        width: g.w,
        height: g.h,
        transform: `scale(${scale})`,
        transformOrigin: 'top left',
      }}
    >
      {/* the running header: the logo's place over a rule */}
      <div
        className="absolute flex items-start justify-end border-b border-(--palette-line)"
        style={{ top: 45, left: g.mx, right: g.mx, height: 40 }}
      >
        <div className="shimmer rounded" style={{ width: 110, height: 30 }} />
      </div>
      <div
        className="absolute flex flex-col"
        style={{ top: g.my + 16, left: g.mx, right: g.mx, gap: 14 }}
      >
        <div className="mx-auto" style={{ width: '42%' }}>
          {bar('100%', 22)}
        </div>
        <div className="mt-3">{bar('26%', 16)}</div>
        {bar('100%')}
        {bar('96%')}
        {bar('100%')}
        {bar('64%')}
        <div className="mt-3">{bar('32%', 16)}</div>
        {bar('100%')}
        {bar('92%')}
        {bar('100%')}
        {bar('98%')}
        {bar('48%')}
        <div className="mt-3">{bar('28%', 16)}</div>
        {bar('100%')}
        {bar('90%')}
        {bar('72%')}
      </div>
    </div>
  );
};

const PartSheet = ({
  appraisalId,
  partKey,
  format,
  zoom,
  onFitScale,
  pageLabel,
}: {
  appraisalId: string | undefined;
  partKey: string;
  format: string;
  /** The zoom, shared with the control in the pane's header. */
  zoom: SheetZoom;
  /** Told the scale that makes the sheet fit the pane, which the control steps from. */
  onFitScale?: (fitScale: number) => void;
  /** The label the book prints on the part's first page ("5", "5–7", "II"); the footers count on from it. None = no number drawn. */
  pageLabel?: string | null;
}) => {
  const { t } = useTranslation('appraisal');
  const [canvasRef, canvasWidth] = useElementWidth();
  const query = useGetPartHtml(appraisalId, partKey, format);
  const reportValues = useGetReportValues(appraisalId).data;
  const reportNumber = Array.isArray(reportValues)
    ? reportValues.find(v => v.key === 'reportNumber')?.value
    : undefined;
  // The canvas pads 16px a side; before anything is measured the sheet is drawn at full size. The
  // document is always laid out at the page width and measured there; only the picture is scaled.
  // The scale fits the widest sheet (the landscape one, when the part has one) in the pane: one scale
  // for the whole part, so the pages keep their relative sizes and the zoom steps stay the same.
  const html = query.data;
  const shapeKey = `${appraisalId}/${partKey}`;
  const known = lastShape.get(shapeKey);
  // (until the html is here, the last time's shape stands in, so the sheet does not jump)
  const wide = html === undefined ? !!known?.wide : hasLandscape(html);
  const sheetWidth = wide ? Math.round(GL.w) : A4_WIDTH;
  const fitScale = canvasWidth ? Math.min(1, Math.max(canvasWidth - 32, 0) / sheetWidth) : 1;
  useEffect(() => onFitScale?.(fitScale), [fitScale, onFitScale]);
  const scale = zoom.scaleOf(fitScale);
  // The document's own height, once the frame has laid it out; one A4 page until then.
  const [frame, setFrame] = useState<HTMLIFrameElement | null>(null);
  const [measured, setMeasured] = useState<number>();
  // which html the sheet was last laid out for: until it is this one, what is on screen is a skeleton
  const [laidOutFor, setLaidOutFor] = useState<string>();
  const [sheets, setSheets] = useState<PartSheetBox[]>();
  useEffect(() => {
    if (!frame) return;
    let observer: ResizeObserver | undefined;
    let last: string | undefined;
    const measure = () => {
      const doc = frame.contentDocument;
      const body = doc?.body;
      if (!doc || !body) return;
      // A cover or summary may size itself from the viewport (vh, height:100%). Measured at the
      // frame's shown height, such a document grows with the frame and the frame grows with it,
      // without end. So it is always measured in a one-page viewport, whatever size it is shown at,
      // and then put back.
      const shown = frame.style.height;
      frame.style.height = `${A4_HEIGHT}px`;
      let height: number;
      let laid: PartSheetBox[] | undefined;
      if (PAGE_BOX_PARTS.has(partKey)) {
        height = Math.min(body.scrollHeight, A4_HEIGHT * MAX_PAGES);
      } else {
        const layout = layoutPartPages(doc);
        laid = layout.sheets.slice(0, MAX_PAGES);
        height = laid[laid.length - 1].top + geometryOf(laid[laid.length - 1]).h;
      }
      frame.style.height = shown;
      setMeasured(height);
      setLaidOutFor(html);
      lastShape.set(shapeKey, {
        wide: hasLandscape(html),
        orientation: laid?.[0]?.orientation ?? 'Portrait',
      });
      setSheets(laid);
      // Two equal measurements in a row: it has settled, so stop watching.
      const signature = `${height}:${laid?.map(s => s.orientation[0]).join('')}`;
      if (signature === last) observer?.disconnect();
      last = signature;
    };
    const attach = () => {
      measure();
      observer?.disconnect();
      // Fonts and images land after load and change the content's own size: measure again.
      const root = frame.contentDocument?.documentElement;
      if (root && typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(measure);
        observer.observe(root);
      }
    };
    frame.addEventListener('load', attach);
    if (frame.contentDocument?.readyState === 'complete') attach();
    return () => {
      frame.removeEventListener('load', attach);
      observer?.disconnect();
    };
  }, [frame, html, partKey, shapeKey]);
  const ready = html !== undefined && laidOutFor === html;
  // A part drawn as pages is as tall as its sheets (landscape ones are shorter than an A4 page);
  // a cover or summary is at least one A4 sheet.
  const height = sheets ? (measured ?? 0) : Math.max(measured ?? 0, A4_HEIGHT);
  const box = { width: sheetWidth * scale, height: height * scale };
  const skeletonOrientation = known?.orientation ?? 'Portrait';
  const skeleton = {
    orientation: skeletonOrientation,
    w: skeletonOrientation === 'Landscape' ? GL.w : A4_WIDTH,
    h: skeletonOrientation === 'Landscape' ? GL.h : A4_HEIGHT,
  };
  // a sheet's left edge: the portrait ones are centred in a document as wide as a landscape sheet
  const leftOf = (s: PartSheetBox) =>
    s.orientation === 'Landscape' ? 0 : (sheetWidth - A4_WIDTH) / 2;

  return (
    // zoomed past the pane's width, the sheet scrolls sideways here, under the pane's header
    <div ref={canvasRef} className="overflow-x-auto rounded-xl bg-(--palette-surface-3) p-4">
      {query.isError ? (
        <DataErrorState
          variant="inline"
          title={t('reportBook.system.previewFailed')}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <div
          className={`relative mx-auto w-fit ${ready ? '' : 'overflow-hidden'}`}
          style={ready ? box : { width: sheetWidth * scale, height: skeleton.h * scale }}
        >
          {!ready && (
            <SheetSkeleton
              label={t('reportBook.system.previewLoading')}
              orientation={skeleton.orientation}
              scale={scale}
              left={((sheetWidth - skeleton.w) / 2) * scale}
            />
          )}
          {html !== undefined && (
            <div
              className={`relative ${ready ? '' : 'invisible'} ${sheets === undefined ? 'bg-white shadow-md' : ''}`}
              style={{
                width: sheetWidth,
                height,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
            >
              {sheets?.map((sheet, n) => {
                const g = geometryOf(sheet);
                return (
                  <Fragment key={n}>
                    <div
                      aria-hidden
                      className="absolute bg-white shadow-md"
                      style={{ top: sheet.top, left: leftOf(sheet), width: g.w, height: g.h }}
                    />
                    {n > 0 && (
                      // the gap above this sheet, whichever sheet it follows
                      <div
                        aria-hidden
                        className="absolute left-0 flex items-center justify-center text-xs text-(--palette-ink-2)"
                        style={{ top: sheet.top - G.band, width: sheetWidth, height: G.band }}
                      >
                        {t('reportBook.system.pageN', { n: n + 1 })}
                      </div>
                    )}
                  </Fragment>
                );
              })}
              <iframe
                ref={setFrame}
                // A new document is a new frame: its height is measured from a clean A4 start.
                key={html}
                // See above: same-origin so the height can be read, never together with scripts.
                sandbox="allow-same-origin"
                srcDoc={html}
                title={t('reportBook.system.previewTitle')}
                scrolling="no"
                className={`relative block border-0 ${sheets === undefined ? 'bg-white' : 'bg-transparent'}`}
                style={{ width: sheetWidth, height }}
              />
              {/* The PDF stamps the running header and footer over every page but the cover's: the same, faint, here. */}
              {partKey !== 'cover' &&
                (sheets ?? [{ orientation: 'Portrait' as const, top: 0 }]).map((sheet, n) => (
                  <div
                    key={n}
                    aria-hidden
                    className="pointer-events-none absolute top-0"
                    style={{ left: leftOf(sheet) }}
                  >
                    <RunningBands
                      orientation={sheet.orientation}
                      top={sheet.top}
                      reportNumber={reportNumber}
                      pageNumberLabel={printedPageLabel(pageLabel, n)}
                    />
                  </div>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default PartSheet;
