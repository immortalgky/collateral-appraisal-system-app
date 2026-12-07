// The editor draws the section as the printed pages: A4 sheets, the book's margins, a grey gap where
// one page ends. The browser lays the text out as one long column; this decides where the pages
// break and pushes the content past each gap, by decorations (padding on the block that starts a page,
// a spacer inside a paragraph that is cut at a line). The PDF stays authoritative: these are the
// rules of the old approximate paginator (a paragraph is cut at a line, never fewer than 2 lines on either side, a
// heading stays with what follows it, a table splits between rows, a page break forces a page),
// applied to what the browser measured.
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import type { Node as PmNode } from '@tiptap/pm/model';
import { cleanBreakOrientation } from './sectionDoc';

export type Orientation = 'Portrait' | 'Landscape';

const mm = (v: number) => (v * 96) / 25.4;

/**
 * A4 in CSS px with the book's margins: 15mm at the sides and 24mm top and bottom (the running
 * header and footer sit in them); landscape pages have 10mm sides. `band` is the grey gap drawn
 * between two sheets, `period` the distance from one page's top to the next one's.
 */
export const geometry = (orientation: Orientation) => {
  const landscape = orientation === 'Landscape';
  const w = mm(landscape ? 297 : 210);
  const h = mm(landscape ? 210 : 297);
  const mx = mm(landscape ? 10 : 15);
  const my = mm(24);
  const band = 28;
  return { w, h, mx, my, band, H: h - 2 * my, contentW: w - 2 * mx, period: h + band };
};
export type Geometry = ReturnType<typeof geometry>;

const MIN_LINES = 2; // orphans and widows
const EPS = 1; // px

// ─── the plan ────────────────────────────────────────────────────────────────

/** What gets extra padding-top when a block, or a table row, moves to the next page. */
export interface PadTarget {
  from: number;
  to: number;
  padTop: number;
}

/** One thing the page flow places: coordinates are the browser's natural ones, from the top of the content. */
export interface Unit {
  kind: 'block' | 'break';
  /** A break that turns the paper: the new page's orientation (the contract's two words); absent = a plain break. */
  orientation?: 'landscape' | 'portrait' | null;
  top: number;
  bottom: number;
  targets: PadTarget[];
  /** A table row or a list item: it moves by a spacer before it (padding would draw empty cells). */
  spacer?: { pos: number; tag: 'tr' | 'div'; cols?: number };
  /** A heading: it starts a page with what follows it, or not at all. */
  keepNext?: boolean;
  /** The least of this unit that must fit for it to start on a page (default: all of it). */
  minStart?: number;
  /** A paragraph, which may be cut between two lines. */
  lines?: {
    count: number;
    lineHeight: number;
    /** From the top of the block to its first line. */
    padTop: number;
    /** The document position where line `k` (0-based) starts, or null. */
    posAtLine: (line: number) => number | null;
  };
}

/** One sheet of the flow: its paper, and where its content starts in the content's own coordinates. */
export interface PageInfo {
  orientation: Orientation;
  start: number;
}

export interface Plan {
  /** A block (or row cells) that starts a page: its padding-top is `padTop`. */
  pads: PadTarget[];
  /** A paragraph cut at a line: a spacer of `px` goes in at `pos`. */
  splits: { pos: number; px: number; tag?: 'tr' | 'div'; cols?: number }[];
  pages: number;
  /** The sheets, in order: with orientation breaks they are not all alike. */
  sheets: PageInfo[];
}

/** What a page needs for the flow: the height of its content, and the distance to the next page's content. */
interface PageGeo {
  H: number;
  period: number;
}

/**
 * Decides where each page begins, and how far the content below must be pushed to start there. The
 * pages are all alike (`H`, `period`), unless a break names an orientation: then the page it starts
 * has the other paper (`landscape` gives its H and period; `start` says which one the first page is).
 */
export const planPages = (
  units: Unit[],
  {
    H,
    period,
    landscape,
    start: first = 'Portrait',
  }: { H: number; period: number; landscape?: PageGeo; start?: Orientation },
): Plan => {
  const geoOf: Record<Orientation, PageGeo> = {
    Portrait: { H, period },
    Landscape: landscape ?? { H, period },
  };
  // the pages made so far: their orientation, and where each one's content starts
  const orients: Orientation[] = [first];
  const starts: number[] = [0];
  const periodOf = (p: number) => geoOf[orients[p]].period;
  /** Makes the pages up to `p` (each like the one before it, unless `turn` says the new last one differs). */
  const ensure = (p: number, turn?: Orientation) => {
    while (orients.length <= p) {
      const k = orients.length;
      starts[k] = starts[k - 1] + periodOf(k - 1);
      orients[k] = k === p && turn ? turn : orients[k - 1];
    }
  };
  const startOf = (p: number) => (ensure(p), starts[p]);
  const limit = (p: number) => startOf(p) + geoOf[orients[p]].H;

  const pads: PadTarget[] = [];
  const splits: Plan['splits'] = [];
  let page = 0;
  let shift = 0;
  let force = false;
  let pending: Orientation | null = null; // the paper a forced break asks for
  let lastBottom = 0;

  /** Cuts a paragraph at lines; null when it should move whole instead. */
  const cut = (u: Unit, top: number) => {
    const { count, lineHeight: lh, padTop, posAtLine } = u.lines!;
    let y = top + padTop;
    let remaining = count;
    let done = 0;
    let pg = page;
    let added = 0;
    const out: Plan['splits'] = [];
    for (let guard = 0; guard < 500; guard++) {
      const avail = Math.floor((limit(pg) - y + EPS) / lh);
      if (remaining <= avail) return { out, added, page: pg, end: y + remaining * lh };
      let take = avail;
      if (remaining - take < MIN_LINES) take = remaining - MIN_LINES;
      if (take < MIN_LINES) {
        // not enough room for two lines: the paragraph moves whole, unless it is already at the top
        if (done === 0 && y > startOf(pg) + padTop + EPS) return null;
        take = Math.max(1, avail);
      }
      done += take;
      remaining -= take;
      const pos = posAtLine(done);
      if (pos == null) return null;
      const px = startOf(pg + 1) - (y + take * lh);
      out.push({ pos, px });
      added += px;
      pg++;
      y = startOf(pg);
    }
    return null;
  };

  units.forEach((u, i) => {
    if (u.kind === 'break') {
      force = true;
      if (u.orientation === 'landscape') pending = 'Landscape';
      else if (u.orientation === 'portrait') pending = 'Portrait';
      return;
    }
    let top = u.top + shift;
    let bottom = u.bottom + shift;
    const atTop = () => top <= startOf(page) + EPS;
    // the paper a forced break asks for: the same as now is just a plain break
    const turn = force && pending && pending !== orients[page] ? pending : undefined;
    // a forced break starts a page: not another one, when the block is already at the top of one
    // (a block that overflowed has just carried the flow there)
    let move = force && !atTop();
    if (force && atTop() && turn && page === orients.length - 1) orients[page] = turn; // an empty page just changes paper
    force = false;
    pending = null;

    if (!move && bottom > limit(page) + EPS) {
      const result = u.lines ? cut(u, top) : null;
      if (result) {
        splits.push(...result.out);
        shift += result.added;
        page = result.page;
        lastBottom =
          result.end +
          (u.bottom - (u.top + u.lines!.padTop + u.lines!.count * u.lines!.lineHeight));
        return;
      }
      if (!atTop()) move = true;
    }
    if (!move && u.keepNext) {
      const next = units[i + 1];
      if (next && next.kind !== 'break') {
        const gap = next.top - u.bottom;
        const need = next.minStart ?? next.bottom - next.top;
        if (bottom + gap + need > limit(page) + EPS && !atTop()) move = true;
      }
    }
    if (move) {
      ensure(page + 1, turn);
      const px = startOf(page + 1) - top;
      if (px > EPS) {
        if (u.spacer) splits.push({ px, ...u.spacer });
        else u.targets.forEach(t => pads.push({ ...t, padTop: t.padTop + px }));
        shift += px;
        top += px;
        bottom += px;
      }
      page++;
    }
    // taller than what is left of a page, and not cuttable: it runs on, over the gap
    while (bottom > limit(page) + EPS) page++;
    lastBottom = bottom;
  });

  // the page the last thing ends on (a block that ran over a gap counts the pages it covers)
  let last = page;
  while (Math.max(lastBottom - EPS, 0) >= startOf(last + 1)) last++;
  ensure(last);
  return {
    pads,
    splits,
    pages: last + 1,
    sheets: orients.slice(0, last + 1).map((orientation, k) => ({ orientation, start: starts[k] })),
  };
};

// ─── measuring ───────────────────────────────────────────────────────────────

const px = (value: string) => parseFloat(value) || 0;

/**
 * Reads the rendered blocks of the document (the decorations must be off, so these are the natural
 * positions). `scale` is the sheet's transform: rects are in screen px, the plan in sheet px.
 */
export const measureUnits = (view: EditorView, scale: number): Unit[] => {
  const origin = view.dom.getBoundingClientRect().top;
  const span = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { top: (r.top - origin) / scale, bottom: (r.bottom - origin) / scale };
  };
  const padOf = (el: Element) => px(getComputedStyle(el).paddingTop);
  const units: Unit[] = [];

  view.state.doc.forEach((node, pos) => {
    const dom = view.nodeDOM(pos);
    if (!(dom instanceof HTMLElement)) return;
    const box = span(dom);
    const whole: Unit = {
      kind: 'block',
      ...box,
      targets: [{ from: pos, to: pos + node.nodeSize, padTop: padOf(dom) }],
    };
    const name = node.type.name;

    if (name === 'pageBreak') {
      units.push({
        kind: 'break',
        orientation: cleanBreakOrientation(node.attrs.orientation),
        ...box,
        targets: [],
      });
    } else if (name === 'heading') {
      units.push({ ...whole, keepNext: true });
    } else if (name === 'paragraph') {
      const lh = px(getComputedStyle(dom).lineHeight);
      const padTop = padOf(dom);
      const count = lh > 0 ? Math.max(1, Math.round((box.bottom - box.top - padTop) / lh)) : 0;
      units.push({
        ...whole,
        ...(count > 0 && {
          minStart: padTop + Math.min(count, MIN_LINES) * lh,
          lines: {
            count,
            lineHeight: lh,
            padTop,
            posAtLine: line => {
              try {
                const r = dom.getBoundingClientRect();
                const hit = view.posAtCoords({
                  left: r.left + 2 * scale,
                  top: r.top + (padTop + (line + 0.5) * lh) * scale,
                });
                return hit && hit.pos > pos && hit.pos < pos + node.nodeSize - 1 ? hit.pos : null;
              } catch {
                return null; // no layout (a test)
              }
            },
          },
        }),
      });
    } else if (name === 'table' || name === 'bulletList' || name === 'orderedList') {
      // a table splits between its rows, a list between its items
      let cols = 0;
      node.firstChild?.forEach(cell => (cols += Number(cell.attrs.colspan) || 1));
      node.forEach((_child, offset) => {
        const at = pos + 1 + offset;
        const el = view.nodeDOM(at);
        if (!(el instanceof HTMLElement)) return;
        units.push({
          kind: 'block',
          ...span(el),
          targets: [],
          spacer: { pos: at, tag: name === 'table' ? 'tr' : 'div', cols },
        });
      });
    } else {
      // an image row (a photo is never split from its caption), or anything else: it moves as one
      units.push(whole);
    }
  });
  return units;
};

// ─── the decorations ─────────────────────────────────────────────────────────

export type PageDeco =
  | { type: 'pad'; from: number; to: number; padTop: number }
  /** A block of a portrait page in a section that also has landscape pages: centred in the wider column. */
  | { type: 'margin'; from: number; to: number; px: number }
  | { type: 'split'; pos: number; px: number; tag?: 'tr' | 'div'; cols?: number };

export const pageKey = new PluginKey<DecorationSet>('pageLayout');

const toDeco = (d: PageDeco): Decoration =>
  d.type === 'pad'
    ? Decoration.node(d.from, d.to, { style: `padding-top:${d.padTop}px` })
    : d.type === 'margin'
      ? Decoration.node(d.from, d.to, { style: `margin-left:${d.px}px;margin-right:${d.px}px` })
      : Decoration.widget(
          d.pos,
          () => {
            const spacer = document.createElement(d.tag ?? 'span');
            spacer.className = 'rb-split';
            spacer.setAttribute('aria-hidden', 'true');
            spacer.contentEditable = 'false';
            const gap = `height:${d.px}px;pointer-events:none;user-select:none`;
            if (d.tag === 'tr') {
              // a row with no borders and no padding: nothing is drawn in the gap
              const cell = document.createElement('td');
              cell.colSpan = Math.max(1, d.cols ?? 1);
              cell.style.cssText = `${gap};border:0;padding:0;background:none`;
              spacer.appendChild(cell);
            } else {
              spacer.style.cssText = `${gap};display:block`;
            }
            return spacer;
          },
          { side: -1, ignoreSelection: true, key: `split-${d.pos}-${Math.round(d.px)}` },
        );

/** The extension: holds the decorations that `applyPlan` sets and moves them along with the text. */
export const PageLayout = Extension.create({
  name: 'pageLayout',
  addProseMirrorPlugins: () => [
    new Plugin<DecorationSet>({
      key: pageKey,
      state: {
        init: () => DecorationSet.empty,
        apply: (tr, set) => {
          const next = tr.getMeta(pageKey) as PageDeco[] | undefined;
          return next
            ? DecorationSet.create(tr.doc, next.map(toDeco))
            : set.map(tr.mapping, tr.doc);
        },
      },
      props: { decorations: state => pageKey.getState(state) },
    }),
  ],
});

const setDecos = (view: EditorView, decos: PageDeco[]) =>
  view.dispatch(view.state.tr.setMeta(pageKey, decos).setMeta('addToHistory', false));

/**
 * The paper each top-level node is on: the section's own (`base`), turned by a break that names another
 * orientation, from the next block on. Breaks in a row count as the last one, a break with nothing after
 * it turns nothing, and a break names the paper it ends (it sits at the foot of that page).
 */
export const orientationsOf = (doc: PmNode, base: Orientation): Orientation[] => {
  const out: Orientation[] = [];
  let now = base;
  let pending: Orientation | null = null;
  doc.forEach(node => {
    if (node.type.name === 'pageBreak') {
      const named = cleanBreakOrientation(node.attrs.orientation);
      if (named) pending = named === 'landscape' ? 'Landscape' : 'Portrait';
      out.push(now);
      return;
    }
    if (pending) now = pending;
    pending = null;
    out.push(now);
  });
  return out;
};

/** The widest paper the section uses, which is the width of the column the content flows in. */
export interface Layout {
  sheets: PageInfo[];
  widest: Orientation;
}

/**
 * Lays the document out on pages: clears the old decorations (so what is measured is the natural
 * layout), measures, plans, and sets the new ones. All in one task, so nothing is painted between.
 * A section with both papers flows in the landscape column; the portrait blocks are centred in it.
 */
export const layoutPages = (view: EditorView, base: Orientation, scale: number): Layout => {
  const { doc } = view.state;
  const papers = orientationsOf(doc, base);
  const widest: Orientation = papers.includes('Landscape')
    ? 'Landscape'
    : doc.childCount
      ? 'Portrait'
      : base;
  const portrait = geometry('Portrait');
  const land = geometry('Landscape');
  const margins: PageDeco[] = [];
  if (widest === 'Landscape') {
    const px = (land.contentW - portrait.contentW) / 2;
    let at = 0;
    doc.forEach((node, offset) => {
      if (papers[at++] === 'Portrait')
        margins.push({ type: 'margin', from: offset, to: offset + node.nodeSize, px });
    });
  }
  // the margins first: what is measured is the column the pages really have
  setDecos(view, margins);
  const plan = planPages(measureUnits(view, scale), {
    H: portrait.H,
    period: portrait.period,
    landscape: { H: land.H, period: land.period },
    start: base,
  });
  setDecos(view, [
    ...margins,
    ...plan.pads.map(p => ({ type: 'pad' as const, ...p })),
    ...plan.splits.map(s => ({ type: 'split' as const, ...s })),
  ]);
  return { sheets: plan.sheets, widest };
};
