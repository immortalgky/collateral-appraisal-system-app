// The system-section preview draws a part as the printed pages. The browser lays the part's html out
// as one long column; `planPages` (the editor's page planner) decides where each page ends, and this
// pushes the content below a break down by a margin on the block that starts the next page (a spacer
// row inside a table). Only inline styles are added to the document: no script, ever.
import { type Geometry, type Orientation, type Unit, geometry, planPages } from './pageLayout';

const px = (v: string) => parseFloat(v) || 0;

/** The book's own heading classes: the full form's `bk-h1`..`bk-h6`, the short form's bars, a kv sub-heading and a band. */
const HEADING_CLASS = /(^|\s)(bk-h[1-6]|bar|section-bar|vk-sub|vk-item|bk-band)(\s|$)/;

/**
 * Does `el` stay with what follows it? A heading tag or one of the book's heading classes, or any
 * element that says `break-after: avoid` (`.vk-sub` and `.vk-item` say it in the book's own CSS).
 */
const keepsWithNext = (el: Element, style: CSSStyleDeclaration) =>
  /^H[1-6]$/.test(el.tagName) ||
  HEADING_CLASS.test(el.className) ||
  style.getPropertyValue('break-after') === 'avoid' ||
  style.getPropertyValue('page-break-after') === 'avoid' ||
  /(^|;|\s)(page-)?break-after\s*:\s*avoid/.test(el.getAttribute('style') ?? '');

/** A page break the book itself marks at the start of a part (each building item is a part of its own). */
const PART_BREAK = 'bk-part-break';

/** Does `el` force a page break before or after it (`break-*` or the older `page-break-*`: page, always)? */
const forcesBreak = (el: Element, side: 'before' | 'after', style: CSSStyleDeclaration) => {
  const forced = (v: string | null | undefined) => v === 'page' || v === 'always';
  if (
    forced(style.getPropertyValue(`break-${side}`)) ||
    forced(style.getPropertyValue(`page-break-${side}`))
  ) {
    return true;
  }
  // a declaration the engine did not keep (no layout engine, an older one) is still read from the markup
  return new RegExp(`(^|;|\\s)(page-)?break-${side}\\s*:\\s*(page|always)`).test(
    el.getAttribute('style') ?? '',
  );
};

const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'TITLE', 'BR']);

/** The sibling before `el` that takes room: not a style or script, and not hidden. */
const renderedPrev = (el: Element): Element | null => {
  for (let p = el.previousElementSibling; p; p = p.previousElementSibling) {
    if (!SKIP.has(p.tagName) && p.getBoundingClientRect().height > 0) return p;
  }
  return null;
};

/** The wrapper the API puts round every landscape piece of a part: everything inside is laid out on A4 landscape sheets. */
const LANDSCAPE = '[data-orientation="landscape"]';

/** Marks a block the layout moved (its own inline margin-top is kept there, to be put back). */
const MARK = 'data-rb-margin';
/** Marks the block above one that moved (its inline margin-bottom is kept there). */
const PREV = 'data-rb-prev';

/** Marks a landscape wrapper whose inline style the layout changed (the original is kept there). */
const WRAP = 'data-rb-wrap';
/** Marks a body already widened to the landscape sheet (once per document). */
const WIDE = 'data-rb-wide';

/** Undoes `layoutPartPages`, so the next plan reads the natural layout. */
export const clearPartPages = (doc: Document) => {
  doc.querySelectorAll('.rb-split').forEach(el => el.remove());
  doc.querySelectorAll<HTMLElement>(`[${WRAP}]`).forEach(el => {
    const original = el.getAttribute(WRAP) ?? '';
    if (original) el.setAttribute('style', original);
    else el.removeAttribute('style');
    el.removeAttribute(WRAP);
  });
  doc.querySelectorAll<HTMLElement>(`[${PREV}]`).forEach(el => {
    el.style.marginBottom = el.getAttribute(PREV) ?? '';
    el.removeAttribute(PREV);
  });
  doc.querySelectorAll<HTMLElement>(`[${MARK}]`).forEach(el => {
    el.style.marginTop = el.getAttribute(MARK) ?? '';
    el.removeAttribute(MARK);
  });
};

/** One printed sheet of the part: its orientation and where it starts in the document, top down. */
export interface PartSheetBox {
  orientation: Orientation;
  top: number;
}

export interface PartLayout {
  /** How many printed pages the part takes (portrait and landscape together). */
  pages: number;
  /** The portrait geometry: the sheet is `g.h` high, the content `g.H`, a page begins every `g.period`. */
  g: Geometry;
  /** Every sheet in print order, with its orientation and top. */
  sheets: PartSheetBox[];
  /** The document's height, to the bottom of the last sheet. */
  height: number;
  /** The width the document is laid out at: the A4 portrait width, or the landscape sheet's when the part has a landscape piece. */
  width: number;
}

/** A run of the part's content that is all one orientation, planned on its own. */
interface Segment {
  orientation: Orientation;
  /** Where the run starts in the natural layout (the landscape wrapper's top; after it, its bottom). */
  start: number;
  /** The landscape wrapper, for a landscape run. */
  wrapper?: HTMLElement;
  units: Unit[];
  els: HTMLElement[];
  /** The space each of `els` already has above it, as laid out (what the push replaces). */
  bases: number[];
  rows: { tr: HTMLElement; cols: number }[];
}

/**
 * Plans and applies the page breaks of a part's document. The document must be laid out at the page
 * width; the margins are the body's own padding (the part's `pdf-margin-*`), or the book's default
 * (15mm at the sides, 24mm at the top and bottom, where the running header and footer sit).
 *
 * A landscape piece (a `[data-orientation="landscape"]` wrapper) is its own run: it starts a page,
 * is laid out at the landscape sheet's content width and paginated on landscape sheets (10mm at the
 * sides), and what follows starts a new portrait page. Such a document is laid out at the landscape
 * sheet's width, the portrait pages centred in it. Every run is planned alone, from the natural
 * layout, and put on its sheets by one margin before it; nothing is measured again.
 */
export const layoutPartPages = (doc: Document): PartLayout => {
  clearPartPages(doc);
  const win = doc.defaultView;
  const body = doc.body;
  const g = geometry('Portrait');
  const gl = geometry('Landscape');
  const none: PartLayout = {
    pages: 1,
    g,
    sheets: [{ orientation: 'Portrait', top: 0 }],
    height: g.h,
    width: g.w,
  };
  if (!win || !body) return none;
  const cs = (el: Element) => win.getComputedStyle(el);

  // The sheet is drawn behind a transparent document, so its gaps show the canvas.
  doc.documentElement.style.background = 'transparent';
  body.style.background = 'transparent';
  body.style.margin = '0';
  const bs = cs(body);
  if (!px(bs.paddingTop) && !px(bs.paddingBottom)) {
    body.style.padding = `${g.my}px ${g.mx}px`;
  }

  // A landscape piece makes the document as wide as the landscape sheet: the portrait pages sit in
  // the middle of it (the body's own side padding grows by the difference), and the piece itself
  // is stretched to the landscape sheet's content width.
  const wrappers = Array.from(doc.querySelectorAll<HTMLElement>(LANDSCAPE)).filter(
    w => !w.parentElement?.closest(LANDSCAPE),
  );
  const width = wrappers.length > 0 ? gl.w : g.w;
  if (wrappers.length > 0 && !body.hasAttribute(WIDE)) {
    const extra = (gl.w - g.w) / 2;
    body.style.paddingLeft = `${px(cs(body).paddingLeft) + extra}px`;
    body.style.paddingRight = `${px(cs(body).paddingRight) + extra}px`;
    // a part's own css may fix the body's width (210mm, centred by auto margins): the body is the
    // whole document here, and the side padding is what narrows the portrait pages' content
    body.style.boxSizing = 'border-box';
    body.style.width = `${gl.w}px`;
    body.style.maxWidth = 'none';
    body.setAttribute(WIDE, '');
  }
  for (const w of wrappers) {
    // flow-root: its content's margins stay inside, so its top is its content's top
    w.setAttribute(WRAP, w.getAttribute('style') ?? '');
    w.style.display = 'flow-root';
    w.style.boxSizing = 'border-box';
    w.style.padding = '0';
    w.style.maxWidth = 'none';
    w.style.width = `${gl.contentW}px`;
    w.style.marginLeft = `${px(cs(w).marginLeft) + gl.mx - w.getBoundingClientRect().left}px`;
    w.style.marginRight = '0';
  }

  const padTop = px(cs(body).paddingTop);
  const padBottom = px(cs(body).paddingBottom);
  const portrait = { my: padTop, H: g.h - padTop - padBottom, period: g.period };
  const landscape = { my: gl.my, H: gl.h - 2 * gl.my, period: gl.period };
  const originY = body.getBoundingClientRect().top + padTop;

  /**
   * The space between `el` and the box before it, as laid out. This is the margin the push replaces,
   * and it is not always `el`'s own: margins collapse, so the margin of the block above, or of a
   * container `el` opens (a first child), is part of it. The nearest rendered box before it, climbing
   * out of containers `el` is the first child of, gives it whatever collapsed.
   */
  const gapAbove = (el: HTMLElement) => {
    let node: HTMLElement = el;
    let prev = renderedPrev(node);
    while (!prev && node.parentElement && node.parentElement !== body) {
      node = node.parentElement;
      prev = renderedPrev(node);
    }
    const bottom = prev ? prev.getBoundingClientRect().bottom : originY;
    return Math.max(0, el.getBoundingClientRect().top - bottom);
  };

  const segments: Segment[] = [];
  const open = (orientation: Orientation, start: number, wrapper?: HTMLElement) => {
    const seg: Segment = {
      orientation,
      start,
      wrapper,
      units: [],
      els: [],
      bases: [],
      rows: [],
    };
    segments.push(seg);
    return seg;
  };
  let cur = open('Portrait', originY);

  const box = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { top: r.top - cur.start, bottom: r.bottom - cur.start };
  };
  // A forced break starts a new page even when this one has room; it never makes an empty page, so
  // none is planned before the first block or straight after another break.
  const forceBreak = () => {
    const { units } = cur;
    if (units.length > 0 && units[units.length - 1].kind !== 'break') {
      units.push({ kind: 'break', top: 0, bottom: 0, targets: [] });
    }
  };

  const walk = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      const el = child as HTMLElement;
      if (SKIP.has(el.tagName)) continue;
      if (el.classList.contains(PART_BREAK)) {
        forceBreak();
        continue;
      }
      const style = cs(el);
      if (style.display === 'none') continue;
      if (wrappers.includes(el)) {
        // a landscape piece: its own run, and what follows is a new portrait one
        const rect = el.getBoundingClientRect();
        cur = open('Landscape', rect.top, el);
        walk(el);
        cur = open('Portrait', rect.bottom);
        continue;
      }
      if (forcesBreak(el, 'before', style)) forceBreak();
      const breakAfter = forcesBreak(el, 'after', style);
      if (el.tagName === 'TABLE') {
        // the widest row, not the first: a header row with row-spanning cells is narrower than the body
        // rows, and a spacer row narrower than the table breaks a fixed layout (its columns collapse)
        const cols = Math.max(
          el.querySelectorAll(':scope > colgroup > col').length,
          ...Array.from(el.querySelectorAll('tr')).map(tr =>
            Array.from(tr.children).reduce(
              (n, c) => n + (Number((c as HTMLTableCellElement).colSpan) || 1),
              0,
            ),
          ),
        );
        // A page never breaks inside the header rows, or between rows a cell spans: a spacer row
        // there would be spanned too, and the rows would grow. Those rows stay with the next one.
        const trs = Array.from(el.querySelectorAll('tr'));
        const together = new Set<number>();
        trs.forEach((tr, i) => {
          if (tr.parentElement?.tagName === 'THEAD') together.add(i);
          const rowSpan = Math.max(
            1,
            ...Array.from(tr.children).map(c => Number((c as HTMLTableCellElement).rowSpan) || 1),
          );
          for (let k = 0; k < rowSpan - 1; k++) together.add(i + k);
        });
        trs.forEach((tr, i) => {
          cur.rows.push({ tr, cols });
          cur.units.push({
            kind: 'block',
            ...box(tr),
            targets: [],
            spacer: { pos: cur.rows.length - 1, tag: 'tr', cols },
            ...(together.has(i) && { keepNext: true }),
          });
        });
        if (breakAfter) forceBreak();
        continue;
      }
      const avoid =
        style.breakInside === 'avoid' || style.getPropertyValue('page-break-inside') === 'avoid';
      const hasText = Array.from(el.childNodes).some(
        n => n.nodeType === 3 && (n.textContent ?? '').trim(),
      );
      const plainBlock = style.display === 'block' || style.display === 'flow-root';
      if (!avoid && !keepsWithNext(el, style) && plainBlock && !hasText && el.children.length > 0) {
        walk(el);
        if (breakAfter) forceBreak();
        continue;
      }
      const base = gapAbove(el);
      cur.els.push(el);
      cur.bases.push(base);
      cur.units.push({
        kind: 'block',
        ...box(el),
        // `padTop` here is the margin the block already has above it; the plan adds the push to it
        targets: [{ from: cur.els.length - 1, to: cur.els.length - 1, padTop: base }],
        ...(keepsWithNext(el, style) && { keepNext: true }),
      });
      if (breakAfter) forceBreak();
    }
  };
  walk(body);

  /** Sets the margin above `el` to `total`; the margin of the block above it must not swallow it. */
  const setMarginTop = (el: HTMLElement, total: number) => {
    const prev = el.previousElementSibling as HTMLElement | null;
    el.setAttribute(MARK, el.style.marginTop);
    if (prev) {
      // margins collapse: the push must not be swallowed by the margin above
      prev.setAttribute(PREV, prev.style.marginBottom);
      prev.style.marginBottom = '0px';
    }
    el.style.marginTop = `${total}px`;
  };

  const sheets: PartSheetBox[] = [];
  let sheetTop = 0; // where the next run's first sheet starts
  segments.forEach((seg, index) => {
    if (seg.units.length === 0) return;
    const lay = seg.orientation === 'Landscape' ? landscape : portrait;
    if (seg.wrapper) {
      // the piece starts a page: push it down to the top of the next landscape sheet's content
      // (read where it is now: the runs before it have been laid out)
      const delta = sheetTop + lay.my - seg.wrapper.getBoundingClientRect().top;
      setMarginTop(seg.wrapper, gapAbove(seg.wrapper) + delta);
    }
    const plan = planPages(seg.units, { H: lay.H, period: lay.period });
    for (const pad of plan.pads) {
      const el = seg.els[pad.from];
      setMarginTop(el, pad.padTop);
    }
    for (const split of plan.splits) {
      const row = seg.rows[split.pos];
      if (!row) continue;
      const spacer = doc.createElement('tr');
      spacer.className = 'rb-split';
      spacer.setAttribute('aria-hidden', 'true');
      const cell = doc.createElement('td');
      cell.colSpan = Math.max(1, split.cols ?? row.cols);
      // a row in a separated-borders table also adds a border-spacing: it comes off the height
      const table = row.tr.closest('table');
      const spacing =
        table && cs(table).borderCollapse !== 'collapse'
          ? px((cs(table).borderSpacing ?? '').split(' ').pop() ?? '')
          : 0;
      cell.style.cssText = `height:${Math.max(0, split.px - spacing)}px;border:0;padding:0;background:none`;
      spacer.appendChild(cell);
      row.tr.parentNode?.insertBefore(spacer, row.tr);
    }
    for (let n = 0; n < plan.pages; n++) {
      sheets.push({ orientation: seg.orientation, top: sheetTop + n * lay.period });
    }
    sheetTop += plan.pages * lay.period;
    // what follows a landscape piece starts a new portrait page: the piece is padded to its end
    const next = segments[index + 1];
    if (seg.wrapper && next && next.units.length > 0) {
      const pad = sheetTop + portrait.my - seg.wrapper.getBoundingClientRect().bottom;
      seg.wrapper.style.paddingBottom = `${Math.max(0, pad)}px`;
    }
  });

  if (sheets.length === 0) return none;
  const last = sheets[sheets.length - 1];
  const lastGeometry = last.orientation === 'Landscape' ? gl : g;
  return { pages: sheets.length, g, sheets, height: last.top + lastGeometry.h, width };
};
