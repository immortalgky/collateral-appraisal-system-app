// "Write my own" starts from what the system prints: one part's book HTML (the API's
// `GET /appraisals/{id}/report-book/parts/{key}/html?seed=true`, a whole HTML document) becomes a
// section document. The HTML is laid out in a hidden, sandboxed iframe so the book's own CSS can be
// read (`getComputedStyle`): alignment, size, bold, colour, the space before a block and the page
// breaks come along, as far as the editor's whitelist has them. Then the book's markup (`.bk-h2`,
// `.vk` rows, `table.vt`, ...) is rewritten as plain semantic HTML, which the editor's schema reads
// exactly as it reads a paste, and the result goes through `sanitizeDoc`: always inside the whitelist.
import { DOMParser as SchemaParser } from '@tiptap/pm/model';
import { fixTables } from '@tiptap/pm/tables';
import { Editor, getSchema } from '@tiptap/core';
import {
  type Align,
  type DocNode,
  BODY_PT,
  COMPACT_PT,
  MAX_SPAN,
  MAX_TITLE,
  colorFromCss,
  ensureTitle,
  fontSizeFromCss,
  sanitizeDoc,
} from './sectionDoc';
import { geometry } from './pageLayout';
import { sectionExtensions } from './sectionExtensions';
import type { DraftSeed, SectionDraft } from './CustomSectionPane';

const schemas: Record<'titled' | 'untitled', ReturnType<typeof getSchema> | undefined> = {
  titled: undefined,
  untitled: undefined,
};
const schemaOf = (titled: boolean) => {
  const key = titled ? 'titled' : 'untitled';
  return (schemas[key] ??= getSchema(sectionExtensions('', () => undefined, undefined, titled)));
};

const BLOCKS = new Set([
  'DIV',
  'P',
  'TABLE',
  'UL',
  'OL',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'SECTION',
]);
// never content: the document's head (its <title> is not a paragraph), styles, scripts, pictures
const SKIP = new Set([
  'SCRIPT',
  'STYLE',
  'TITLE',
  'META',
  'LINK',
  'BASE',
  'HEAD',
  'NOSCRIPT',
  'TEMPLATE',
  'IMG',
  'SVG',
  'FIGURE',
  'CANVAS',
  'PICTURE',
  'IFRAME',
  'OBJECT',
  'EMBED',
]);
/** The preview's page boxes: a break goes between two of them. */
const PAGE_BOXES = new Set(['cover', 'letter', 'front-page', 'fsd-box']);
/** Pages that print as they are drawn: the space on them is part of the content. */
const RAW_PAGE = '.cover, .letter, .front-page';

const BREAK = '<div data-type="pageBreak"></div>';
/** A break that turns the paper: the pieces the book prints on landscape pages are between two of these. */
const TURN = (to: 'landscape' | 'portrait') =>
  `<div data-type="pageBreak" data-orientation="${to}"></div>`;
/** One text line of the book (10.5pt at 1.75), in px: what "a line of space" means. */
const LINE_PX = 24.5;
const MAX_SPACE_LINES = 8;

// ─── what the book's CSS says ────────────────────────────────────────────────

interface Ctx {
  win: Window;
  /** The body's own colour: text that has it needs no colour mark. */
  bodyColor: string | null;
  /** The body's own text size: text at it has no size mark (a page with no stylesheet is all at the browser's default). */
  bodyPx: number;
  /** Something has been written yet: the first block never has space before it. */
  emitted: boolean;
  /** The title line the seed starts with ('' for an untitled page): a heading that only repeats it is left out. */
  titleLine: string;
  /** The portrait page's landscape wrappers, and the same part laid out at the landscape width (their counterparts, in the same order). */
  landscapes: Element[];
  wide?: { win: Window; els: Element[] };
}
let ctx: Ctx;
const style = (el: Element) => ctx.win.getComputedStyle(el);

interface Look {
  align: Align | null;
  px: number;
  bold: boolean;
  color: string | null;
}

/** Not on the page as the book prints it (`display:none`, from its own css or the element's), so not in the seed: it and all it holds. */
const hidden = (el: Element): boolean => {
  const s = style(el);
  return s.display === 'none' || s.visibility === 'hidden';
};

const lookOf = (el: Element): Look => {
  const s = style(el);
  const align =
    s.textAlign === 'center' || s.textAlign === 'right' || s.textAlign === 'justify'
      ? s.textAlign
      : null;
  const weight = s.fontWeight === 'bold' ? 700 : parseInt(s.fontWeight, 10) || 400;
  const color = colorFromCss(s.color);
  return {
    align,
    px: parseFloat(s.fontSize) || 0,
    bold: weight >= 600,
    // black, or what the body is already: not a choice anyone made
    color: color && color !== '#000000' && color !== ctx.bodyColor ? color : null,
  };
};

/** A size in px as one of the editor's pt sizes; null for the body size. */
const sizeOf = (px: number) =>
  px > 0 && Math.abs(px - ctx.bodyPx) >= 0.5 ? fontSizeFromCss(`${px}px`) : null;

/** `html` carrying a look: bold, size and colour as marks. */
const marked = (html: string, look: Look, base?: Look): string => {
  let out = html;
  const size = base && base.px === look.px ? null : sizeOf(look.px);
  const color = base && base.color === look.color ? null : look.color;
  if (size || color) {
    out = `<span style="${[color && `color:${color}`, size && `font-size:${size}`].filter(Boolean).join(';')}">${out}</span>`;
  }
  if (look.bold && !base?.bold) out = `<strong>${out}</strong>`;
  return out;
};

/** The empty paragraphs that stand for the space before a block: about one per line, 8 at most. */
const spaceBefore = (el: Element, before: Element | null, parent: Element): string => {
  const r = el.getBoundingClientRect();
  let px: number;
  if (r.width > 0 || r.height > 0) {
    const edge = before
      ? before.getBoundingClientRect().bottom
      : parent.getBoundingClientRect().top;
    px = r.top - edge;
  } else {
    const s = style(el); // no layout: what the CSS asks for
    px = (parseFloat(s.marginTop) || 0) + (parseFloat(s.paddingTop) || 0);
  }
  if (px < 2 * LINE_PX - 1) return ''; // the book's ordinary spacing is not blank lines
  return '<p></p>'.repeat(Math.min(MAX_SPACE_LINES, Math.round(px / LINE_PX)));
};

const isBreak = (value: string) =>
  value === 'page' || value === 'always' || value === 'left' || value === 'right';
const breaksBefore = (el: Element) => {
  const s = style(el) as CSSStyleDeclaration & { breakBefore?: string; pageBreakBefore?: string };
  return isBreak(s.breakBefore ?? '') || isBreak(s.pageBreakBefore ?? '');
};
const breaksAfter = (el: Element) => {
  const s = style(el) as CSSStyleDeclaration & { breakAfter?: string; pageBreakAfter?: string };
  return isBreak(s.breakAfter ?? '') || isBreak(s.pageBreakAfter ?? '');
};
const isPageBox = (el: Element) => Array.from(el.classList).some(c => PAGE_BOXES.has(c));

// ─── the book's markup as plain HTML ─────────────────────────────────────────

// not `instanceof`: the hidden page is another window, whose elements are not this window's HTMLElement
const isElement = (n: Node): n is HTMLElement => n.nodeType === Node.ELEMENT_NODE;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const has = (el: Element, cls: string) => el.classList.contains(cls);

const NBSP = '\u00a0';
/** A no-break space is about this many px wide in the book's text. */
const NBSP_PX = 3.6;

/** The short form's tick box. */
const checkbox = (el: Element) =>
  `<span data-type="checkbox" data-checked="${has(el, 'on')}"></span>`;

/** How many no-break spaces an empty field is as wide as: from its width on the page, or its `min-width`. */
const fillLength = (el: Element): number => {
  let px = el.getBoundingClientRect().width;
  if (!(px > 0)) {
    const mm = /min-width:\s*([\d.]+)mm/.exec(el.getAttribute('style') ?? '');
    px = mm ? Number(mm[1]) * 3.78 : 12 * NBSP_PX;
  }
  return Math.min(30, Math.max(4, Math.round(px / NBSP_PX)));
};

/** A field the short form draws as a dotted line: its value under the dotted mark, or blanks to write on. */
const fillHtml = (el: Element, keepNewlines: boolean): string => {
  const value = trimmed(inline(el, keepNewlines));
  const plain = (el.textContent ?? '').replace(/\s/g, '');
  return `<span data-dotted="true">${plain ? value : NBSP.repeat(fillLength(el))}</span>`;
};

/** `.f`: label, value (or blanks), unit, side by side. */
const fieldHtml = (f: Element): string =>
  Array.from(f.children)
    .map(c => (has(c, 'fill') ? fillHtml(c, false) : esc(text(c))))
    .filter(Boolean)
    .join(' ');

/**
 * The inline content of `el` as simple HTML: bold, italic, underline and line breaks, and a child
 * that looks different from `el` (bold, another size or colour) keeps that look; the rest is text.
 */
const inline = (
  el: Node,
  keepNewlines: boolean,
  base?: Look,
  skip?: (child: Element) => boolean,
): string => {
  let out = '';
  el.childNodes.forEach(n => {
    if (n.nodeType === Node.TEXT_NODE) {
      const spaced = (n.textContent ?? '').replace(/[ \t]+/g, ' ');
      // a value (`white-space:pre-line`) keeps its lines; any other text is one run
      out += keepNewlines
        ? spaced
            .split(/ ?\n ?/)
            .map(esc)
            .join('<br>')
        : esc(spaced.replace(/\s+/g, ' '));
      return;
    }
    if (!isElement(n) || SKIP.has(n.tagName) || hidden(n) || skip?.(n)) return;
    if (has(n, 'bx') || has(n, 'chk')) {
      out += checkbox(n);
      return;
    }
    if (has(n, 'fill') || has(n, 'tx')) {
      out += fillHtml(n, keepNewlines || has(n, 'tx'));
      return;
    }
    if (has(n, 'f')) {
      out += fieldHtml(n);
      return;
    }
    const tag = n.tagName;
    const look = lookOf(n);
    const inner = inline(n, keepNewlines, look);
    if (tag === 'BR') out += '<br>';
    else if (tag === 'B' || tag === 'STRONG') out += `<strong>${inner}</strong>`;
    else if (tag === 'I' || tag === 'EM') out += `<em>${inner}</em>`;
    else if (tag === 'U') out += `<u>${inner}</u>`;
    // a value with a unit: <span class="u"><span>12.5</span><span>ตร.ม.</span></span>
    else if (has(n, 'u'))
      out += Array.from(n.children)
        .map(c => inline(c, keepNewlines))
        .join(' ');
    else if (has(n, 'o'))
      out += inner + NBSP.repeat(3); // options side by side
    else out += base ? marked(inner, look, base) : inner;
  });
  return out;
};

const text = (el: Node) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
const trimmed = (html: string) => html.replace(/^(\s|<br>)+|(\s|<br>)+$/g, '');

/** A paragraph for the content of `el`, in the look `el` has. */
const para = (html: string, el: Element, forceBold = false): string => {
  const clean = trimmed(html);
  if (!clean) return '';
  const look = lookOf(el);
  const inner = marked(clean, forceBold ? { ...look, bold: true } : look);
  const align = look.align ? ` style="text-align:${look.align}"` : '';
  return `<p${align}>${inner}</p>`;
};

const MIN_COL = 24;
/** What one character of a figure takes at the editor's table size (9.5pt), and a cell's side padding. */
const FIGURE_PX = 7.3;
const CELL_PAD = 16;
const SPARE_FLOOR = 60;
const MAX_COL = 1200;

/**
 * A `.vk` block: label / colon / value rows, as the book draws them in three columns. One borderless
 * table: label | ": value" | unit (two columns when no row has a unit). The column widths are where
 * the browser put them, so the columns line up as they do in the book; a remark under a row is a row
 * with an empty label.
 */
const rows = (vk: Element): string => {
  const vkLook = lookOf(vk);
  const piece = (el: Element, skip?: (c: Element) => boolean) => {
    const look = lookOf(el);
    return marked(inline(el, true, look, skip), look, vkLook);
  };
  interface Row {
    label: string;
    value: string;
    unit: string;
    labelled: boolean;
  }
  const out: Row[] = [];
  let label: Element | null = null;
  for (const c of Array.from(vk.children)) {
    if (has(c, 'l')) label = c;
    else if (has(c, 'c')) continue;
    else if (has(c, 'v')) {
      const u = Array.from(c.children).find(k => has(k, 'u'));
      const [val, unit] =
        u && u.children.length >= 2 ? [u.children[0], u.children[1]] : [null, null];
      out.push({
        label: label ? piece(label) : '',
        value: val
          ? piece(val)
          : marked(
              cellContent(c, k => has(k, 'rm'), (BODY_PT * 96) / 72),
              lookOf(c),
              vkLook,
            ),
        unit: unit ? piece(unit) : '',
        labelled: true,
      });
      // "หมายเหตุ : …" under a row: a row of its own, under the value
      c.querySelectorAll('.rm').forEach(rm =>
        out.push({ label: '', value: piece(rm), unit: '', labelled: false }),
      );
      label = null;
    } else if (text(c)) {
      out.push({ label: '', value: piece(c), unit: '', labelled: false }); // a note inside the block
    }
  }
  if (!out.length) return '';
  const withUnit = out.some(r => r.unit);

  // where the browser put the columns of the first row (no layout, no widths)
  let widths: number[] | null = null;
  const l = vk.querySelector('.l');
  const c = vk.querySelector('.c');
  const box = vk.getBoundingClientRect();
  if (l && c && box.width > 0) {
    const x0 = l.getBoundingClientRect().left;
    const x1 = c.getBoundingClientRect().left;
    const unitEl = withUnit ? vk.querySelector('.u > :nth-child(2)') : null;
    const x2 = unitEl ? unitEl.getBoundingClientRect().left : null;
    const cols = x2 == null ? [x1 - x0, box.right - x1] : [x1 - x0, x2 - x1, box.right - x2];
    widths = cols.every(w => w > 0)
      ? cols.map(w => Math.min(MAX_COL, Math.max(MIN_COL, Math.round(w))))
      : null;
  }
  const td = (cols: number[], html: string) => {
    const span = cols.length > 1 ? ` colspan="${cols.length}"` : '';
    const width = widths ? ` colwidth="${cols.map(i => widths![i]).join(',')}"` : '';
    return `<td${span}${width}>${html}</td>`;
  };
  // in a three-column table a row with no unit lets its value run across the unit's column
  const trs = out.map(r =>
    [
      td([0], r.label),
      ...(withUnit && !r.unit
        ? [td([1, 2], r.labelled && r.value ? withColon(r.value) : r.value)]
        : [
            td([1], r.labelled && r.value ? withColon(r.value) : r.value),
            ...(withUnit ? [td([2], r.unit)] : []),
          ]),
    ].join(''),
  );
  return `<table data-borderless="true"><tbody>${trs.map(t => `<tr>${t}</tr>`).join('')}</tbody></table>`;
};

/** Does `el` hold blocks (divs, paragraphs, lists), not just a run of text? */
const hasBlocks = (el: Element) =>
  Array.from(el.children).some(c => BLOCKS.has(c.tagName) && !SKIP.has(c.tagName));

/**
 * What goes in a cell: a run of text as it is; blocks (a value of several lines, each a div) as the
 * paragraphs they are, so they do not run together.
 */
const cellContent = (el: Element, skip?: (c: Element) => boolean, basePx = TABLE_PX): string =>
  hasBlocks(el)
    ? forCell(blocksOf(el))
    : cellSized(trimmed(inline(el, true, lookOf(el), skip)), el, basePx);

/** What a normal table's text is in the editor (the book's `table.vt`): 9.5pt, which is not a size to choose from. */
const TABLE_PX = (9.5 * 96) / 72;
/** A compact table's own text size. */
const COMPACT_PX = (COMPACT_PT * 96) / 72;
/**
 * A cell's text at the size the book prints it: the table sets a size (9.5pt, or the compact table's), so text
 * at that size needs nothing, and anything else (the dense cost tables are 6.5pt) carries its own size.
 */
const cellSize = (el: Element, basePx = TABLE_PX): string | null => {
  const px = lookOf(el).px;
  return !(px > 0) || Math.abs(px - basePx) < 0.67 ? null : fontSizeFromCss(`${px}px`);
};
const cellSized = (html: string, el: Element, basePx = TABLE_PX): string => {
  const size = html ? cellSize(el, basePx) : null;
  return size ? `<span style="font-size:${size}">${html}</span>` : html;
};

/**
 * Does the book print this table tight (the dense data tables)? Its text lines close together
 * (line-height under 1.5 times the size) or its cells have little padding (the editor's is 6px a side).
 */
const isCompact = (table: Element): boolean => {
  const cell = table.querySelector('td') ?? table.querySelector('th');
  if (!cell) return false;
  const s = style(cell);
  const px = parseFloat(s.fontSize) || 0;
  const lh = parseFloat(s.lineHeight); // "normal" is not a number: no say
  const padded = s.paddingLeft !== '' && s.paddingRight !== '';
  const pad = (parseFloat(s.paddingLeft) || 0) + (parseFloat(s.paddingRight) || 0);
  // a browser gives line-height in px; a bare number (no layout engine) is already the ratio
  const ratio = /px$/.test(s.lineHeight) ? (px > 0 ? lh / px : NaN) : lh;
  return (ratio > 0 && ratio < 1.5) || (padded && pad < 12);
};

/**
 * What the book prints in a cell is paragraphs and lists: a heading becomes a bold paragraph, a table
 * a line of text per row, and a page break is left out.
 */
const forCell = (html: string): string => {
  const box = document.createElement('div');
  box.innerHTML = html;
  box.querySelectorAll('h1, h2').forEach(h => {
    const p = document.createElement('p');
    const b = document.createElement('strong');
    b.innerHTML = h.innerHTML;
    p.append(b);
    h.replaceWith(p);
  });
  box.querySelectorAll('table').forEach(t => {
    if (t.parentElement?.closest('table')) return; // inside one already flattened
    const lines = Array.from(t.querySelectorAll('tr')).map(tr => {
      const p = document.createElement('p');
      p.textContent = Array.from(tr.children)
        .map(c => text(c))
        .filter(Boolean)
        .join(' ');
      return p;
    });
    t.replaceWith(...lines.filter(p => p.textContent));
  });
  box.querySelectorAll('[data-type="pageBreak"]').forEach(n => n.remove());
  return box.innerHTML;
};

/** Puts `: ` in front of what a cell holds, inside its first paragraph when it has paragraphs. */
const withColon = (html: string) =>
  html.startsWith('<p') ? html.replace(/^<p([^>]*)>/, '<p$1>: ') : `: ${html}`;

const colonOnly = (c: Element) => has(c, 'c') && text(c) === ':';

/** A table as plain HTML; the cells of a `thead` are headers. Columns sit where the browser put them. */
const table = (el: Element): string => {
  // this table's own rows: a table inside one of its cells has rows of its own, which are not these
  const rows = Array.from(el.querySelectorAll('tr')).filter(tr => tr.closest('table') === el);
  const compact =
    !(el.getAttribute('role') === 'presentation' || has(el, 'bk-val')) && isCompact(el);
  const baseOf = compact ? COMPACT_PX : TABLE_PX;
  // the columns of the whole table: every cell edge on the page, so spans line up
  const edges = new Set<number>();
  const rect = (c: Element) => c.getBoundingClientRect();
  rows.forEach(tr =>
    Array.from(tr.children).forEach(c => {
      const r = rect(c);
      if (r.width > 0) {
        edges.add(Math.round(r.left));
        edges.add(Math.round(r.right));
      }
    }),
  );
  const xs = [...edges].sort((p, q) => p - q);
  const cols = xs.slice(1).map((x, i) => ({ left: xs[i], width: x - xs[i] }));
  // a column that is only the colon of "label : value" is dropped, its width going to what follows
  const dropped = new Set<number>();
  if (cols.length) {
    rows.forEach(tr =>
      Array.from(tr.children).forEach(c => {
        if (!colonOnly(c)) return;
        const mid = rect(c).left + rect(c).width / 2;
        const i = cols.findIndex(k => mid >= k.left && mid <= k.left + k.width);
        if (i >= 0) dropped.add(i);
      }),
    );
  }
  const keep = cols.map((_, i) => i).filter(i => !dropped.has(i));
  // The editor sets a table at 9.5pt, the source often smaller: a column too narrow for its longest
  // figure (which must not break) is widened, the width taken from the columns with room to spare.
  const adj = cols.map(c => c.width);
  const need = cols.map(() => 0);
  rows.forEach(tr =>
    Array.from(tr.children).forEach(c => {
      if ((Number(c.getAttribute('colspan')) || 1) > 1) return;
      const r = rect(c);
      const i = cols.findIndex(
        k => r.left + r.width / 2 >= k.left && r.left + r.width / 2 <= k.left + k.width,
      );
      const longest = Math.max(
        0,
        ...text(c)
          .split(' ')
          .filter(w => /^[\d,.%()-]+$/.test(w))
          .map(w => w.length),
      );
      // a figure takes what its size takes: 7.3px a character at the table's 9.5pt
      const scale = parseFloat(cellSize(c, baseOf) ?? `${compact ? COMPACT_PT : 9.5}`) / 9.5;
      if (i >= 0 && longest)
        need[i] = Math.max(need[i], Math.ceil(longest * FIGURE_PX * scale + CELL_PAD));
    }),
  );
  const short = adj.map((w, i) => Math.max(0, need[i] - w));
  const owed = short.reduce((a, b) => a + b, 0);
  if (owed > 0) {
    const spare = adj.map((w, i) =>
      short[i] ? 0 : Math.max(0, w - Math.max(need[i], SPARE_FLOOR)),
    );
    const room = spare.reduce((a, b) => a + b, 0);
    const given = Math.min(owed, room);
    adj.forEach((w, i) => {
      adj[i] = w - (room ? (spare[i] * given) / room : 0) + (short[i] * given) / owed;
    });
  }
  const widthOf = (i: number) => {
    let w = adj[i];
    for (let d = i - 1; d >= 0 && dropped.has(d); d--) w += adj[d]; // a dropped colon column goes to the next
    return w;
  };

  /** The widths of the columns a cell covers, when they can be told (and there are as many as its span). */
  const widthsOf = (c: Element): string => {
    const r = rect(c);
    if (!(r.width > 0) || !cols.length) return '';
    const span = Math.max(1, Number(c.getAttribute('colspan')) || 1);
    const covered = keep.filter(
      i =>
        cols[i].left + cols[i].width / 2 >= r.left && cols[i].left + cols[i].width / 2 <= r.right,
    );
    return covered.length === span
      ? ` colwidth="${covered.map(i => Math.max(MIN_COL, Math.round(widthOf(i)))).join(',')}"`
      : '';
  };

  const trs = rows.map(tr => {
    const head = !!tr.closest('thead');
    let colon = false;
    const cells = Array.from(tr.children)
      .filter(c => c.tagName === 'TD' || c.tagName === 'TH')
      .flatMap(c => {
        if (colonOnly(c)) {
          colon = true;
          return [];
        }
        // a row label (`th scope=row`) is a cell in its own look, not a grey column heading
        const rowHead = c.tagName === 'TH' && c.getAttribute('scope') === 'row';
        const tag = !rowHead && (head || c.tagName === 'TH') ? 'th' : 'td';
        const span = ['colspan', 'rowspan']
          .map(a => (Number(c.getAttribute(a)) > 1 ? ` ${a}="${Number(c.getAttribute(a))}"` : ''))
          .join('');
        const content = rowHead
          ? para(inline(c, false, lookOf(c)), c)
          : cellContent(c, undefined, baseOf);
        const html = colon && content ? withColon(content) : content;
        colon = false;
        return [`<${tag}${span}${widthsOf(c)}>${html}</${tag}>`];
      });
    return cells.length ? `<tr>${cells.join('')}</tr>` : '';
  });
  const body = trs.join('');
  // a table that only lays out label : value (the summary's value box) has no borders
  const plain = el.getAttribute('role') === 'presentation' || has(el, 'bk-val');
  return body
    ? `<table${plain ? ' data-borderless="true"' : ''}${compact ? ' data-compact="true"' : ''}><tbody>${body}</tbody></table>`
    : '';
};

const list = (el: Element): string => {
  const lis = Array.from(el.children).filter(c => c.tagName === 'LI');
  // a list the book prints without bullets or numbers is lines of text
  if (style(el).listStyleType === 'none')
    return lis.map(li => `<p>${trimmed(inline(li, false))}</p>`).join('');
  const items = lis.map(li => `<li><p>${trimmed(inline(li, false))}</p></li>`);
  const tag = el.tagName.toLowerCase();
  return items.length ? `<${tag}>${items.join('')}</${tag}>` : '';
};

// ─── the short form's rows: label | value, and option grids ──────────────────

const roundCol = (w: number) => Math.min(MAX_COL, Math.max(MIN_COL, Math.round(w)));

/** The widths of the cells (left to right) of a row, from where the browser put them; null with no layout. */
const columnsOf = (cells: Element[], end: number): number[] | null => {
  const xs = cells.map(c => c.getBoundingClientRect().left);
  if (!(end > 0) || xs.some(x => !(x >= 0))) return null;
  const widths = [...xs.slice(1), end].map((x, i) => x - xs[i]);
  return widths.every(w => w > 0) ? widths.map(roundCol) : null;
};

const td = (html: string, widths: number[] | null, at: number, extra = '') =>
  `<td${extra}${widths ? ` colwidth="${widths[at]}"` : ''}>${html}</td>`;

const borderless = (trs: string[]) =>
  `<table data-borderless="true"><tbody>${trs.map(t => `<tr>${t}</tr>`).join('')}</tbody></table>`;

type RowKind = 'plain' | 'r2' | 'grid';
const kindOf = (row: Element): RowKind =>
  has(row, 'r2')
    ? 'r2'
    : Array.from(row.children).some(
          c => has(c, 'v') && Array.from(c.children).some(k => has(k, 'og')),
        )
      ? 'grid'
      : 'plain';

/** Label / value rows (`.row`), as one borderless table: the label in bold, as the book prints it. */
const rowsTable = (rows: Element[]): string => {
  const first = rows[0];
  const cols = Array.from(first.children).filter(c => has(c, 'l') || has(c, 'v'));
  const widths = columnsOf(cols, first.getBoundingClientRect().right);
  const trs = rows.map(r =>
    Array.from(r.children)
      .filter(c => has(c, 'l') || has(c, 'v'))
      .map((c, i) =>
        td(
          // each cell in the look the book gives it (the label bold, the short form's smaller size)
          marked(has(c, 'l') ? esc(text(c)) : trimmed(inline(c, true, lookOf(c))), lookOf(c)),
          widths,
          i,
        ),
      )
      .join(''),
  );
  return borderless(trs);
};

/**
 * A row whose value is a grid of options (`.og`, `--c` columns): the label, then one cell per
 * option (tick box and text) in the grid's own columns; the label spans the rows of the grid.
 */
const gridTable = (row: Element): string => {
  const label = Array.from(row.children).find(c => has(c, 'l'));
  const og = Array.from(row.children)
    .flatMap(c => Array.from(c.children))
    .find(c => has(c, 'og'));
  if (!label || !og) return rowsTable([row]);
  const opts = Array.from(og.children).filter(c => has(c, 'o'));
  const c = Math.max(1, Number(/--c:\s*(\d+)/.exec(og.getAttribute('style') ?? '')?.[1]) || 1);
  const R = Math.min(MAX_SPAN, Math.ceil(opts.length / c));
  const widths = columnsOf([label, ...opts.slice(0, c)], og.getBoundingClientRect().right);
  const trs: string[] = [];
  for (let r = 0; r < R; r++) {
    let cells =
      r === 0 ? td(marked(esc(text(label)), lookOf(label)), widths, 0, ` rowspan="${R}"`) : '';
    for (let k = 0; k < c; k++) {
      const o = opts[r * c + k];
      cells += td(o ? marked(trimmed(inline(o, false)), lookOf(o)) : '', widths, k + 1);
    }
    trs.push(cells);
  }
  return borderless(trs);
};

/** The label and the value of a `.kv` (the summary form's "label  value" pair); the value may be options, not a `.v`. */
const kvParts = (kv: Element) => {
  const kids = Array.from(kv.children);
  const k = kids.find(c => has(c, 'k'));
  const v = kids.find(c => c !== k && !has(c, 'c'));
  return k && v ? { k, v } : null;
};

/** Pairs closer than this are on one line, and edges closer than this are one edge. */
const SAME_PX = 6;
const KV_MIN_COL = 40;

/**
 * The summary form's `.kv` pairs (some two or three to a line, some a line of their own) as one
 * borderless table. Its columns are the places the browser put the labels and values on any line; a
 * column narrower than a label can be is folded into its neighbour, and a cell spans what it covers.
 */
const kvTable = (kvs: Element[]): string => {
  interface Cell {
    left: number;
    html: string;
  }
  const lines: { top: number; cells: Cell[] }[] = [];
  let right = 0;
  for (const kv of kvs) {
    const parts = kvParts(kv);
    if (!parts) continue;
    const rk = parts.k.getBoundingClientRect();
    const rv = parts.v.getBoundingClientRect();
    if (!(rk.width > 0)) return ''; // no layout: the caller falls back to plain paragraphs
    right = Math.max(right, rv.right);
    let line = lines[lines.length - 1];
    if (!line || Math.abs(line.top - rk.top) > SAME_PX) {
      line = { top: rk.top, cells: [] };
      lines.push(line);
    }
    line.cells.push(
      { left: rk.left, html: para(esc(text(parts.k)), parts.k) },
      {
        left: rv.left,
        html: para(
          inline(parts.v, style(parts.v).whiteSpace.startsWith('pre'), lookOf(parts.v)),
          parts.v,
        ),
      },
    );
  }
  if (!lines.length) return '';
  const most = Math.max(...lines.map(l => l.cells.length));
  // edges: where any cell starts, near ones as one, and the right edge of the block
  let edges = [...new Set(lines.flatMap(l => l.cells.map(c => c.left)))]
    .sort((a, b) => a - b)
    .reduce<
      number[]
    >((acc, x) => (acc.length && x - acc[acc.length - 1] < SAME_PX ? acc : [...acc, x]), []);
  edges.push(right);
  // fold the narrowest column into a neighbour while one is too narrow and there are columns to spare
  for (;;) {
    const widths = edges.slice(1).map((x, i) => x - edges[i]);
    const narrow = widths.indexOf(Math.min(...widths));
    if (widths[narrow] >= KV_MIN_COL || widths.length <= most) break;
    edges = edges.filter((_, i) => i !== (narrow === widths.length - 1 ? narrow : narrow + 1));
  }
  const cols = edges.length - 1;
  const at = (x: number) => {
    let best = 0;
    for (let i = 1; i < cols; i++) if (Math.abs(edges[i] - x) < Math.abs(edges[best] - x)) best = i;
    return best;
  };
  const trs = lines.map(line => {
    // where each cell begins (strictly rising, room left for the cells after it), its end is the next one's start
    const starts = line.cells.map((c, i) => Math.min(at(c.left), cols - (line.cells.length - i)));
    starts[0] = 0;
    for (let i = 1; i < starts.length; i++) starts[i] = Math.max(starts[i], starts[i - 1] + 1);
    return line.cells
      .map((c, i) => {
        const end = i + 1 < starts.length ? starts[i + 1] : cols;
        const span = end - starts[i];
        const w = Array.from({ length: span }, (_, j) =>
          roundCol(edges[starts[i] + j + 1] - edges[starts[i] + j]),
        );
        return `<td${span > 1 ? ` colspan="${span}"` : ''} colwidth="${w.join(',')}">${c.html}</td>`;
      })
      .join('');
  });
  return borderless(trs);
};

/** The summary form's header: the title centred, the report number and date under it on one line, right aligned. No logo. */
const formHead = (head: Element): string => {
  const title = head.querySelector('.title');
  const meta = Array.from(head.querySelectorAll('.meta .row'))
    .map(r => Array.from(r.children).map(text).filter(Boolean).join(' : '))
    .filter(Boolean);
  const metaEl = head.querySelector('.meta');
  const squash = (t: string) => t.replace(/[\s\d.]+/g, '');
  // the title line already says it: the form's own title row would print it twice
  const repeated = !!ctx.titleLine && !!title && squash(text(title)) === squash(ctx.titleLine);
  return (
    (title && text(title) && !repeated
      ? para(inline(title, false, lookOf(title)), title, true)
      : '') +
    (metaEl && meta.length
      ? `<p style="text-align:right">${marked(meta.map(esc).join(NBSP.repeat(6)), lookOf(metaEl))}</p>`
      : '')
  );
};

/** One element of the part, as plain HTML for the schema. */
const block = (el: Element): string => {
  if (SKIP.has(el.tagName) || hidden(el)) return '';
  // a piece the book prints on landscape pages: a break that turns the paper, its content as laid out at the
  // landscape width, and a break that turns it back
  if (el.getAttribute('data-orientation') === 'landscape') {
    const wide = ctx.wide?.els[ctx.landscapes.indexOf(el)];
    const kept = ctx.win;
    if (wide && ctx.wide) ctx.win = ctx.wide.win;
    try {
      return TURN('landscape') + blocksOf(wide ?? el) + TURN('portrait');
    } finally {
      ctx.win = kept;
    }
  }
  if (has(el, 'bk-h1')) return ''; // the part's heading: the title line stands for it
  // the API marks where a new book part starts inside this key (it starts a page in the PDF)
  if (has(el, 'bk-part-break')) return BREAK;
  if (has(el, 'bk-h2') || has(el, 'bk-title')) {
    const t = el.children.length
      ? Array.from(el.children).map(text).filter(Boolean).join(' ')
      : text(el);
    return t ? `<h2>${esc(t)}</h2>` : '';
  }
  // the short form's grey section bar
  if (has(el, 'bar')) {
    const t = text(el);
    return t ? `<h2 data-bar="true">${esc(t)}</h2>` : '';
  }
  if (has(el, 'gap')) return '';
  if (has(el, 'vkh') || has(el, 'vki') || has(el, 'subhd') || has(el, 'mh')) {
    const parts = el.children.length ? Array.from(el.children).map(text) : [text(el)];
    return para(esc(parts.filter(Boolean).join(' ')), el, true);
  }
  // a layout table around the whole form (its header repeats on every page in the book): only its cells' content counts
  if (el.tagName === 'TABLE' && has(el, 'running')) {
    return Array.from(el.querySelectorAll(':scope > thead > tr > td, :scope > tbody > tr > td'))
      .map(blocksOf)
      .join('');
  }
  if (has(el, 'head') && el.querySelector(':scope > .title')) return formHead(el);
  // the sign-off boxes (name line, name in brackets, role) side by side: one row, the space to sign above the role
  if (has(el, 'signoff')) {
    const cells = Array.from(el.children).filter(c => has(c, 'cell'));
    const w = columnsOf(cells, el.getBoundingClientRect().right);
    const tds = cells.map((c, i) => {
      const lines = Array.from(c.children)
        .map(k => text(k))
        .filter(Boolean);
      const body = ['', ...lines].map(t => `<p style="text-align:center">${esc(t)}</p>`).join('');
      return td(body, w, i);
    });
    return tds.length ? borderless([tds.join('')]) : '';
  }
  // a run of `label  value` pairs (the summary form's info blocks): one table, not a paragraph a pair
  const pairs = Array.from(el.querySelectorAll('.kv'));
  if (
    pairs.length &&
    Array.from(el.children).every(c => has(c, 'kv') || has(c, 'cols2') || has(c, 'cols3'))
  ) {
    const t = kvTable(pairs);
    if (t) return t;
  }
  if (has(el, 'vk')) return rows(el);
  if (has(el, 'vk-sub') || has(el, 'vk-item') || has(el, 'bk-band')) {
    return para(inline(el, false, lookOf(el)), el, true);
  }
  if (has(el, 'vk-head'))
    return para(Array.from(el.children).map(text).filter(Boolean).join(' '), el, true);
  if (el.tagName === 'TABLE') return table(el);
  if (el.tagName === 'UL' || el.tagName === 'OL') return list(el);
  if (/^H[1-6]$/.test(el.tagName)) return el.tagName === 'H1' ? '' : `<h2>${esc(text(el))}</h2>`;
  if (el.tagName === 'P' || has(el, 'bk-p')) return para(inline(el, true, lookOf(el)), el);
  // a wrapper holding blocks: look inside; a block of plain text is a paragraph
  if (
    Array.from(el.children).some(c => BLOCKS.has(c.tagName) || /(^|\s)(bk-|vk)/.test(c.className))
  ) {
    return blocksOf(el);
  }
  return para(inline(el, false, lookOf(el)), el);
};

const blocksOf = (parent: Element): string => {
  let out = '';
  let run = ''; // loose text and inline elements between blocks
  let before: Element | null = null; // the block above, for the space between
  let boxBefore = false;
  const flush = () => {
    out += run.trim() ? `<p>${trimmed(run)}</p>` : '';
    run = '';
  };
  // rows of label / value that follow one another are one table (a grid of options is a table of its own)
  let rowRun: Element[] = [];
  const flushRows = () => {
    let group: Element[] = [];
    const emit = () => {
      if (!group.length) return;
      out += kindOf(group[0]) === 'grid' ? gridTable(group[0]) : rowsTable(group);
      group = [];
    };
    for (const r of rowRun) {
      const kind = kindOf(r);
      if (group.length && (kind === 'grid' || kind !== kindOf(group[0]))) emit();
      group.push(r);
      if (kind === 'grid') emit();
    }
    emit();
    if (rowRun.length) {
      ctx.emitted = true;
      before = rowRun[rowRun.length - 1];
    }
    rowRun = [];
  };
  parent.childNodes.forEach(n => {
    if (n.nodeType === Node.TEXT_NODE) {
      run += esc((n.textContent ?? '').replace(/\s+/g, ' '));
    } else if (isElement(n)) {
      const isBlock = BLOCKS.has(n.tagName) || /(^|\s)(bk-|vk)/.test(n.className);
      if (isBlock && has(n, 'row')) {
        flush();
        rowRun.push(n);
      } else if (isBlock) {
        flushRows();
        flush();
        const html = block(n);
        if (html) {
          const box = isPageBox(n);
          if (breaksBefore(n) || (box && boxBefore)) out += BREAK;
          // Blank lines are for a page whose layout is its content (the cover, the letter): a flowing
          // part has its spacing from the editor's own styles, and nothing goes before the first block (but the
          // cover, whose first line starts about a third of the way down the page: that offset is its look).
          const space =
            !box && n.closest(RAW_PAGE) && (ctx.emitted || n.closest('.cover'))
              ? spaceBefore(n, before, parent)
              : '';
          out += space + html;
          ctx.emitted = true;
          if (breaksAfter(n)) out += BREAK;
          before = n;
          boxBefore = box;
        }
      } else if (!SKIP.has(n.tagName)) {
        flushRows();
        run += inline(wrap(n), false);
      }
    }
  });
  flush();
  flushRows();
  return out;
};
/** `inline` reads children, so an inline element is read through a holder. */
const wrap = (el: Element) => {
  const holder = el.ownerDocument.createElement('div');
  holder.appendChild(el.cloneNode(true));
  return holder;
};

/** One break where two come together, and none at either end of the document. */
const tidyBreaks = (html: string) => {
  let out = html;
  while (out.includes(BREAK + BREAK)) out = out.replace(BREAK + BREAK, BREAK);
  while (out.startsWith(BREAK)) out = out.slice(BREAK.length);
  while (out.endsWith(BREAK)) out = out.slice(0, -BREAK.length);
  // a plain break next to one that turns the paper is a blank page for nothing: the turning one is the break
  for (const to of ['landscape', 'portrait'] as const) {
    out = out
      .split(BREAK + TURN(to))
      .join(TURN(to))
      .split(TURN(to) + BREAK)
      .join(TURN(to));
  }
  return out;
};

// ─── the hidden page ─────────────────────────────────────────────────────────

/** What can reach the network or run is taken out before the document is laid out. */
const defang = (html: string): string => {
  const dom = new window.DOMParser().parseFromString(html, 'text/html');
  dom
    .querySelectorAll('script, link, img, iframe, object, embed, base, meta[http-equiv]')
    .forEach(n => n.remove());
  return dom.documentElement.outerHTML;
};

const FRAME_MS = 3000;

/**
 * The part laid out as wide as the book's text (A4 less its margins): lines wrap, and columns sit,
 * where they will in the section. Nobody sees it; `dispose` removes it.
 */
const layOut = (
  html: string,
  width = Math.round(geometry('Portrait').contentW),
): Promise<{ doc: Document; win: Window; dispose: () => void }> =>
  new Promise(resolve => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-same-origin'); // no scripts
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:1123px;border:0;visibility:hidden;pointer-events:none`;
    const dispose = () => frame.remove();
    // a frame that never loads is not waited for: the text comes through, without the book's looks
    const timer = window.setTimeout(() => {
      dispose();
      resolve({
        doc: new window.DOMParser().parseFromString(html, 'text/html'),
        win: window,
        dispose: () => {},
      });
    }, FRAME_MS);
    frame.onload = () => {
      window.clearTimeout(timer);
      const doc = frame.contentDocument;
      const win = frame.contentWindow;
      if (!doc || !win) {
        dispose();
        resolve({
          doc: new window.DOMParser().parseFromString(html, 'text/html'),
          win: window,
          dispose: () => {},
        });
        return;
      }
      // the part's own page margins (body padding) are the book's job: the frame is already as wide as its text
      doc.body.style.setProperty('padding', '0', 'important');
      doc.body.style.setProperty('margin', '0', 'important');
      // the part's own A4 width (the preview sets one) is not the frame's: the frame is as wide as the text it stands for
      doc.body.style.setProperty('width', 'auto', 'important');
      doc.body.style.setProperty('max-width', 'none', 'important');
      resolve({ doc, win, dispose });
    };
    frame.srcdoc = defang(html);
    document.body.appendChild(frame);
  });

export interface SeedOptions {
  /** A part whose system version prints no heading (the cover): no title line, "print a heading" is off. */
  untitled?: boolean;
}

/**
 * Turns a laid-out document into the seed. `doc` and `win` are the page and its window (the hidden
 * frame's); only the body is read: the head (the document's <title>, its styles) never is.
 */
export const seedFromDocument = (
  doc: Document,
  win: Window,
  title: string,
  { untitled = false }: SeedOptions = {},
  /** The same part laid out at the landscape width, when it has landscape pieces. */
  wide?: { doc: Document; win: Window },
): DocNode => {
  const body = win.getComputedStyle(doc.body);
  ctx = {
    win,
    bodyColor: colorFromCss(body.color),
    // A stylesheet that sets the body's size (the dense forms print at 8.5pt) is a choice, but the section
    // is drawn at the editor's own 10.5pt: text at the form's body size has to carry it. Only a page with
    // no stylesheet (all at the browser's 16px) keeps "the body's size is no choice".
    bodyPx: parseFloat(body.fontSize) === 16 ? 16 : (BODY_PT * 96) / 72,
    emitted: false,
    titleLine: untitled ? '' : title.trim(),
    landscapes: Array.from(doc.querySelectorAll('[data-orientation="landscape"]')),
    wide: wide && {
      win: wide.win,
      els: Array.from(wide.doc.querySelectorAll('[data-orientation="landscape"]')),
    },
  };
  const heading = untitled ? '' : `<h1>${esc(title.trim().slice(0, MAX_TITLE))}</h1>`;
  const holder = document.createElement('div');
  holder.innerHTML = heading + tidyBreaks(blocksOf(doc.body));
  const parsed = SchemaParser.fromSchema(schemaOf(!untitled)).parse(holder).toJSON() as DocNode;
  return settled(
    sanitizeDoc(untitled ? parsed : ensureTitle(parsed, title), { untitled }),
    untitled,
  );
};

/**
 * The document as the editor will hold it once it is open. The editor adds what the schema wants
 * (a paragraph after a last table, say) and normalises attributes, and that would show up as an
 * edit the user never made. So the seed is run through the same editor first: what comes out of it,
 * cleaned, is the seed, and opening a draft changes nothing.
 */
export const settled = (doc: DocNode, untitled: boolean): DocNode => {
  const editor = new Editor({
    element: document.createElement('div'),
    extensions: sectionExtensions('', () => undefined, undefined, !untitled),
    content: doc,
  });
  try {
    editor.view.dispatch(editor.state.tr); // a transaction: the plugins that fix the document up run
    // A table with a short row or a span that does not add up is mended here, once, so that putting the
    // doc into an editor is a single step: the table plugin would otherwise mend it in a step of its own.
    const mended = fixTables(editor.state);
    if (mended) editor.view.dispatch(mended);
    return sanitizeDoc(editor.getJSON(), { untitled });
  } finally {
    editor.destroy();
  }
};

/**
 * The part's book HTML as a section document that starts from it: `title` is the title line (the
 * part's own numbered heading is dropped), its sub-headings stay as level-2 headings, rows of
 * label : value become a paragraph a row to a line, tables and lists stay, and everything else is
 * its text in paragraphs, with the book's alignment, size, bold, colour, blank space and page
 * breaks where the editor has them. No pictures. Always passes `sanitizeDoc`.
 */
export const seedDocFromPartHtml = async (
  html: string,
  title: string,
  options: SeedOptions = {},
): Promise<DocNode> => {
  // a part with pieces the book prints on landscape pages is laid out twice: the pieces are read from the wide layout
  const wantsWide = html.includes('data-orientation="landscape"');
  const [page, wide] = await Promise.all([
    layOut(html),
    wantsWide ? layOut(html, Math.round(geometry('Landscape').contentW)) : null,
  ]);
  try {
    return seedFromDocument(page.doc, page.win, title, options, wide ?? undefined);
  } finally {
    page.dispose();
    wide?.dispose();
  }
};

/** The page's draft to start a "write my own" pane from: the seed, with a replacement's defaults (new page, portrait). */
export const draftFromSeed = (seed: DraftSeed): SectionDraft => ({
  title: seed.untitled ? '' : seed.title,
  doc: seed.doc,
  startNewPage: true,
  orientation: 'Portrait',
});
