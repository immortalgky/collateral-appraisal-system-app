// The custom section's content is a TipTap document, stored as JSON. The API accepts ONLY this
// whitelist (anything else is a 400, and the renderer drops it anyway), so every document leaves the
// editor through `sanitizeDoc`. Contract: report-builder-phase2.md "TipTap whitelist".

export interface DocNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}

export const MAX_DEPTH = 20;
export const MAX_CAPTION = 200;
export const MAX_SPAN = 10;
export const MAX_INDENT = 4;
export const MIN_IMAGE_WIDTH = 10;
export const MIN_COLWIDTH = 24;
export const MAX_COLWIDTH = 1200;
const MARKS = new Set(['bold', 'italic', 'underline', 'dotted']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Node types that are kept as they are (attributes dropped), by what they may contain. */
const PLAIN_CONTAINERS = new Set(['bulletList', 'orderedList', 'listItem', 'table', 'tableRow']);
const CELLS = new Set(['tableHeader', 'tableCell']);

/** Font sizes besides the book's body size (null). */
export const FONT_SIZES = [
  '6pt',
  '6.5pt',
  '7pt',
  '7.5pt',
  '8pt',
  '9pt',
  '10pt',
  '11pt',
  '12pt',
  '14pt',
  '16pt',
  '18pt',
  '20pt',
  '22pt',
  '24pt',
  '26pt',
  '28pt',
  '36pt',
] as const;
/**
 * The text size of a compact table (the renderer's `.cs table.cs-t.cs-compact`: 8pt, line-height 1.3, padding 2px 3px), in pt;
 * the editor's CSS for it is in SectionEditor.tsx (literal classes).
 */
export const COMPACT_PT = 8;
/** The size of the book's custom-section body text (`.cs` in the report template): `fontSize` null. */
export const BODY_PT = 10.5;
/** The most characters a section title may have (the API's limit). */
export const MAX_TITLE = 200;
export const ALIGNS = ['left', 'center', 'right', 'justify'] as const;
export type Align = (typeof ALIGNS)[number];

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (list as readonly string[]).includes(value);

/** A colour as the contract has it: `#rrggbb`, lower case; anything else is null. */
export const cleanColor = (value: unknown): string | null => {
  const v = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return /^#[0-9a-f]{6}$/.test(v) ? v : null;
};

// the few named colours a paste carries; `black` and `windowtext` are Word's "automatic", so not here
const NAMED: Record<string, string> = {
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  yellow: '#ffff00',
  orange: '#ffa500',
  purple: '#800080',
  gray: '#808080',
  grey: '#808080',
  silver: '#c0c0c0',
  navy: '#000080',
  maroon: '#800000',
  teal: '#008080',
};

/** A pasted CSS colour (hex, `#rgb`, `rgb()`, a common name) as `#rrggbb`, else null. */
export const colorFromCss = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(v);
  if (rgb) {
    return cleanColor(
      '#' +
        rgb
          .slice(1, 4)
          .map(n => Math.min(255, Number(n)).toString(16).padStart(2, '0'))
          .join(''),
    );
  }
  if (/^#[0-9a-f]{3}$/.test(v)) return cleanColor('#' + [...v.slice(1)].map(c => c + c).join(''));
  return cleanColor(v) ?? NAMED[v] ?? null;
};

/** A size as the contract spells it: a number of points with no trailing zeros ("6.50pt" is "6.5pt", "12.0pt" is "12pt"). */
const canonicalPt = (value: string) => {
  const m = /^(\d+(?:\.\d+)?)pt$/i.exec(value.trim());
  return m ? `${Number(m[1])}pt` : '';
};

/** One of the sizes to choose from, spelled canonically; anything else is null (the body size). */
export const cleanFontSize = (value: unknown) => {
  const size = typeof value === 'string' ? canonicalPt(value) : '';
  return isOneOf(FONT_SIZES, size) ? size : null;
};

export type BreakOrientation = 'landscape' | 'portrait';
/** A page break's orientation: `landscape` or `portrait`, anything else is a plain break (null). */
export const cleanBreakOrientation = (value: unknown): BreakOrientation | null =>
  value === 'landscape' || value === 'portrait' ? value : null;

export const cleanAlign = (value: unknown): Align | null => {
  const v = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return isOneOf(ALIGNS, v) ? v : null;
};

export type ImageAlign = 'left' | 'center' | 'right';
/** A picture's place in its frame as the contract writes it: `left` or `right`; centre is the default, so it is no value at all (null). */
export const cleanImageAlign = (value: unknown): 'left' | 'right' | null =>
  value === 'left' || value === 'right' ? value : null;

/** A photo's width as a percent of its cell: a whole number 10..100; anything else is null (the cell's width). */
export const cleanImageWidth = (value: unknown): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= MIN_IMAGE_WIDTH && value <= 100
    ? value
    : null;

/** 1..MAX_INDENT, or null for none (0 is "none"). */
export const cleanIndent = (value: unknown): number | null => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const n = Math.min(MAX_INDENT, Math.max(0, Math.trunc(value)));
  return n > 0 ? n : null;
};

/**
 * One width per spanned column: 0 = not set, else rounded and kept in 24..1200. Null when it does not
 * add up (wrong length, junk) or when no column has a width.
 */
export const cleanColwidth = (value: unknown, colspan: number): number[] | null => {
  if (!Array.isArray(value) || value.length !== colspan) return null;
  const widths = value.map(w =>
    typeof w === 'number' && Number.isFinite(w) && w >= 0 ? Math.round(w) : NaN,
  );
  if (widths.some(Number.isNaN) || widths.every(w => w === 0)) return null;
  return widths.map(w => (w === 0 ? 0 : Math.min(MAX_COLWIDTH, Math.max(MIN_COLWIDTH, w))));
};

/**
 * A pasted CSS size (pt or px; px is 0.75pt) as the nearest size preset. A size within 0.5pt of the
 * body size is null (the body size), and so is anything that cannot be read (em, %, keywords).
 */
export const fontSizeFromCss = (value: unknown) => {
  const m = typeof value === 'string' ? /^(\d+(?:\.\d+)?)(pt|px)$/i.exec(value.trim()) : null;
  if (!m) return null;
  const pt = Number(m[1]) * (m[2].toLowerCase() === 'px' ? 0.75 : 1);
  if (!(pt > 0) || Math.abs(pt - BODY_PT) <= 0.5) return null;
  // on a tie between two presets the smaller one wins
  return FONT_SIZES.reduce((best, size) =>
    Math.abs(parseFloat(size) - pt) < Math.abs(parseFloat(best) - pt) ? size : best,
  );
};

const cleanTextStyle = (attrs: Record<string, unknown> | undefined) => {
  const color = cleanColor(attrs?.color);
  const fontSize = cleanFontSize(attrs?.fontSize);
  return color || fontSize
    ? { type: 'textStyle', attrs: { ...(color && { color }), ...(fontSize && { fontSize }) } }
    : null;
};

const cleanMarks = (marks: DocNode['marks']) =>
  (Array.isArray(marks) ? marks : []).flatMap(m => {
    if (MARKS.has(m?.type)) return [{ type: m.type }];
    const style = m?.type === 'textStyle' ? cleanTextStyle(m.attrs) : null;
    return style ? [style] : [];
  });

/** `textAlign` and `indent`, only the ones that are set. */
const blockAttrs = (node: DocNode, indent: boolean) => {
  const textAlign = cleanAlign(node.attrs?.textAlign);
  const level = indent ? cleanIndent(node.attrs?.indent) : null;
  return { ...(textAlign && { textAlign }), ...(level && { indent: level }) };
};

export const emptyDoc = (): DocNode => ({ type: 'doc', content: [{ type: 'paragraph' }] });

const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
  const n = typeof value === 'number' ? Math.trunc(value) : Number.NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const INLINE = new Set(['text', 'hardBreak', 'checkbox']);
const IN_LIST_ITEM = new Set(['paragraph', 'bulletList', 'orderedList']);
/** A cell holds the same, and single pictures (the contract: a `galleryImage` in a cell; never a row of them). */
const IN_CELL = new Set(['paragraph', 'bulletList', 'orderedList', 'galleryImage']);
/**
 * What each container may hold: the book's own table (the API answers 400 to anything else).
 * heading, table, pageBreak and imageRow are top level only; a checkbox goes in a paragraph or a heading.
 */
const ALLOWED_CHILDREN: Record<string, ReadonlySet<string>> = {
  doc: new Set([
    'paragraph',
    'heading',
    'bulletList',
    'orderedList',
    'table',
    'pageBreak',
    'imageRow',
  ]),
  paragraph: INLINE,
  heading: INLINE,
  bulletList: new Set(['listItem']),
  orderedList: new Set(['listItem']),
  listItem: IN_LIST_ITEM,
  table: new Set(['tableRow']),
  tableRow: new Set(['tableCell', 'tableHeader']),
  tableCell: IN_CELL,
  tableHeader: IN_CELL,
  imageRow: new Set(['galleryImage']),
};
const NARROW = new Set(['tableCell', 'tableHeader', 'listItem']); // where a heading or a table cannot go

/** A heading is a bold paragraph where headings cannot be. */
const boldParagraph = (heading: DocNode): DocNode => ({
  type: 'paragraph',
  attrs: { textAlign: heading.attrs?.textAlign },
  content: (heading.content ?? []).map(n =>
    n.type === 'text' && !n.marks?.some(m => m.type === 'bold')
      ? { ...n, marks: [...(n.marks ?? []), { type: 'bold' }] }
      : n,
  ),
});

/** A table where tables cannot be: a line of text per row, the cells' text one after the other. */
const flattenTable = (table: DocNode): DocNode[] =>
  (table.content ?? []).flatMap(row => {
    const line = (row.content ?? [])
      .map(c => textOf(c).replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join(' ');
    return line ? [{ type: 'paragraph', content: [{ type: 'text', text: line }] }] : [];
  });

/** `child` as what `parent` may hold: itself, what it turns into (see above), or nothing. */
const fit = (child: DocNode, parent: string): DocNode[] => {
  if (ALLOWED_CHILDREN[parent]?.has(child?.type)) return [child];
  if (NARROW.has(parent)) {
    if (child?.type === 'heading') return [boldParagraph(child)];
    if (child?.type === 'table') return flattenTable(child);
  }
  return [];
};

const sanitizeChildren = (
  children: DocNode[] | undefined,
  depth: number,
  parent: string,
): DocNode[] =>
  (Array.isArray(children) ? children : []).flatMap(child =>
    fit(child, parent).flatMap(c => {
      const clean = sanitizeNode(c, depth + 1);
      return clean ? [clean] : [];
    }),
  );

/** The section title: the doc's first node when it is a level-1 heading (the book prints it from `title`). */
const isTitle = (node: DocNode | undefined): node is DocNode =>
  node?.type === 'heading' && Number(node.attrs?.level ?? 1) === 1;

/** Does the doc start with a title line? */
export const hasTitleLine = (doc: DocNode): boolean => isTitle(doc.content?.[0]);

/**
 * A title in its normal form: runs of whitespace and control characters become one space, trimmed,
 * cut to MAX_TITLE UTF-16 units (what the API counts), dropping a high surrogate the cut left alone, and a trailing space it exposed.
 * A superset of what the API does, so its own pass over this output changes nothing. Compare titles
 * only in this form.
 */
export const normalizeTitle = (title: string): string =>
  title
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .trim()
    .slice(0, MAX_TITLE)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trimEnd(); // the cut can leave a space last

/** The title line's text in its normal form; '' when the doc has none. */
export const titleOf = (doc: DocNode): string =>
  isTitle(doc.content?.[0]) ? normalizeTitle(textOf(doc.content[0])) : '';

/** The doc with a title line first: kept when it already starts with a level-1 heading, else one built from `title`. */
export const ensureTitle = (doc: DocNode, title: string): DocNode => {
  if (isTitle(doc.content?.[0])) return doc;
  const text = normalizeTitle(title);
  const line: DocNode = {
    type: 'heading',
    attrs: { level: 1 },
    ...(text && { content: [{ type: 'text', text }] }),
  };
  return { ...doc, content: [line, ...(doc.content ?? [])] };
};

const sanitizeNode = (node: DocNode, depth: number): DocNode | null => {
  if (!node || typeof node !== 'object' || depth > MAX_DEPTH) return null;

  switch (node.type) {
    case 'text': {
      if (typeof node.text !== 'string' || node.text === '') return null;
      const marks = cleanMarks(node.marks);
      return marks.length
        ? { type: 'text', text: node.text, marks }
        : { type: 'text', text: node.text };
    }
    case 'hardBreak':
      return { type: 'hardBreak' };
    case 'pageBreak': {
      // a break that names an orientation starts a new page in it (the contract: exactly these two words, else a plain break)
      const orientation = cleanBreakOrientation(node.attrs?.orientation);
      return orientation ? { type: 'pageBreak', attrs: { orientation } } : { type: 'pageBreak' };
    }
    case 'checkbox':
      return { type: 'checkbox', attrs: { checked: node.attrs?.checked === true } };
    case 'paragraph': {
      const content = sanitizeChildren(node.content, depth, 'paragraph');
      const attrs = blockAttrs(node, true);
      return {
        type: 'paragraph',
        ...(Object.keys(attrs).length > 0 && { attrs }),
        ...(content.length > 0 && { content }),
      };
    }
    case 'heading': {
      const level = clampInt(node.attrs?.level, 1, 2, 1);
      const content = sanitizeChildren(node.content, depth, 'heading');
      // `bar`: the grey section bar of the short form; only `true` is kept
      const attrs = {
        level,
        ...blockAttrs(node, false),
        ...(node.attrs?.bar === true && { bar: true }),
      };
      return content.length ? { type: 'heading', attrs, content } : { type: 'heading', attrs };
    }
    case 'imageRow': {
      const clean = sanitizeChildren(node.content, depth, 'imageRow');
      if (!clean.length) return null;
      return {
        type: 'imageRow',
        attrs: { columns: clampInt(node.attrs?.columns, 1, 3, 1) },
        content: clean,
      };
    }
    case 'galleryImage': {
      const photoId = node.attrs?.photoId;
      if (typeof photoId !== 'string' || !UUID.test(photoId)) return null;
      const caption = typeof node.attrs?.caption === 'string' ? node.attrs.caption : '';
      const width = cleanImageWidth(node.attrs?.width);
      const align = cleanImageAlign(node.attrs?.align);
      return {
        type: 'galleryImage',
        attrs: {
          photoId,
          caption: caption.slice(0, MAX_CAPTION),
          ...(width && { width }),
          ...(align && { align }),
        },
      };
    }
    default: {
      if (CELLS.has(node.type)) {
        const content = sanitizeChildren(node.content, depth, node.type);
        const colspan = clampInt(node.attrs?.colspan, 1, MAX_SPAN, 1);
        const colwidth = cleanColwidth(node.attrs?.colwidth, colspan);
        return {
          type: node.type,
          attrs: {
            colspan,
            rowspan: clampInt(node.attrs?.rowspan, 1, MAX_SPAN, 1),
            ...(colwidth && { colwidth }),
          },
          content: content.length ? content : [{ type: 'paragraph' }],
        };
      }
      if (PLAIN_CONTAINERS.has(node.type)) {
        const content = sanitizeChildren(node.content, depth, node.type);
        // a list item starts with a paragraph (a list alone in it gets an empty one before it)
        if (node.type === 'listItem' && content.length && content[0].type !== 'paragraph')
          content.unshift({ type: 'paragraph' });
        if (!content.length) return null;
        // a table without borders (rows of label : value): only `true` is kept
        // `compact`: tight lines and padding, for the dense data tables; only `true` is kept, and only on a table
        if (node.type === 'table') {
          const attrs = {
            ...(node.attrs?.borderless === true && { borderless: true }),
            ...(node.attrs?.compact === true && { compact: true }),
          };
          return Object.keys(attrs).length
            ? { type: 'table', attrs, content }
            : { type: 'table', content };
        }
        return { type: node.type, content };
      }
      return null; // blockquote, codeBlock, image, link, ... : not on the whitelist
    }
  }
};

const sanitizeWhole = (doc: unknown, { untitled = false } = {}): DocNode => {
  const root = doc as DocNode | null;
  if (!root || typeof root !== 'object' || root.type !== 'doc') return emptyDoc();
  const content = sanitizeChildren(root.content, 0, 'doc');
  // An untitled page has no title line: a leading heading is an ordinary one, formatting kept.
  if (untitled) return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
  const [first, ...rest] = content;
  // The title line is plain text: the book prints its own styling and the numbered title.
  const titleText = isTitle(first)
    ? (first.content ?? [])
        .filter(n => n.type === 'text')
        .map(n => ({ type: 'text', text: n.text }))
    : [];
  const title =
    isTitle(first) && first.attrs?.level === 1
      ? {
          type: 'heading',
          attrs: { level: 1 },
          ...(titleText.length > 0 && { content: titleText }),
        }
      : first;
  return {
    type: 'doc',
    content: title ? [title, ...rest] : [{ type: 'paragraph' }],
  };
};

/** The title line is kept out of print when it says so (`hideTitle`): the part stays in the contents, its heading is not printed. */
const keepHideTitle = (raw: unknown, out: DocNode): DocNode => {
  const first = (raw as DocNode | null)?.content?.[0];
  const title = out.content?.[0];
  if (
    first?.type !== 'heading' ||
    first.attrs?.hideTitle !== true ||
    Number(first.attrs?.level ?? 1) !== 1 ||
    title?.type !== 'heading' ||
    title.attrs?.level !== 1
  )
    return out;
  return {
    ...out,
    content: [
      { ...title, attrs: { ...title.attrs, hideTitle: true } },
      ...(out.content ?? []).slice(1),
    ],
  };
};

/** A copy of `doc` holding only whitelisted nodes, marks and attributes; never throws. */
export const sanitizeDoc = (doc: unknown, options: { untitled?: boolean } = {}): DocNode =>
  keepHideTitle(doc, sanitizeWhole(doc, options));

/**
 * The saved `contentJson` (string or object, as the API sends it) as a clean doc. It was cleaned when
 * it was saved, and the title rule needs to know whether the page is untitled, which is not known
 * here: it is left to the editor and to `serializeSectionDoc`.
 */
export const parseSectionDoc = (contentJson: string | object | null | undefined): DocNode => {
  if (!contentJson) return emptyDoc();
  try {
    return sanitizeDoc(typeof contentJson === 'string' ? JSON.parse(contentJson) : contentJson, {
      untitled: true,
    });
  } catch {
    return emptyDoc();
  }
};

/** What goes into a POST/PUT/preview body; `untitled` for a page with no heading (see `sanitizeDoc`). */
export const serializeSectionDoc = (doc: DocNode, options?: { untitled?: boolean }): string =>
  JSON.stringify(sanitizeDoc(doc, options));

/**
 * A doc cleaned for comparison: without the empty paragraphs at its end. The editor keeps one there
 * whatever it is given (a table last gets one), so a doc without it and the same doc with it say the same.
 */
const forCompare = (doc: DocNode): DocNode => {
  const clean = sanitizeDoc(doc, { untitled: true });
  const content = [...(clean.content ?? [])];
  while (
    content.length > 1 &&
    content[content.length - 1].type === 'paragraph' &&
    !content[content.length - 1].content
  )
    content.pop();
  return { ...clean, content };
};

/** True when two docs say the same thing (both are cleaned first, without the title rule: a mark change counts). */
export const sameDoc = (a: DocNode, b: DocNode): boolean =>
  JSON.stringify(forCompare(a)) === JSON.stringify(forCompare(b));

/** Plain text of a node (a hard break is a newline); used by the paginator. */
export const textOf = (node: DocNode): string =>
  node.type === 'text'
    ? (node.text ?? '')
    : node.type === 'hardBreak'
      ? '\n'
      : (node.content ?? []).map(textOf).join('');
