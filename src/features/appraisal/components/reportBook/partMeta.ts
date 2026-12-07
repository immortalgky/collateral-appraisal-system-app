import type { OutlineItem } from '../../api/reportBook';
import type { GalleryImage } from '../../types/gallery';

// What the FE knows about the book's system parts. The outline API gives key, title, status and pages;
// everything else here is presentation. A key not listed is a plain "from the system" part.

export const INTRO_KEY = 'intro';
/** Parts that close the book. */
const TAIL_KEYS = new Set(['appendix', 'attach']);
export const APPENDIX_KEY = 'appendix';
/** Front-matter parts the outline API may list (before that they are drawn as static rows). */
export const FRONT_KEYS = new Set(['cover', 'summary']);

/** The id a row is selected by: the section for a custom item, the part key for a system one. */
export const rowId = (item: OutlineItem): string =>
  item.kind === 'custom' && item.sectionId ? `c:${item.sectionId}` : `s:${item.key}`;

export const sectionIdOf = (id: string): string | undefined =>
  id.startsWith('c:') ? id.slice(2) : undefined;

/**
 * False for a system part the book does not print (it has no data); a replaced part stays, it carries
 * the restore action. The appendix always stays: it is where files are uploaded, so it must be
 * reachable while it is still empty (and so printing nothing).
 */
export const isShown = (item: OutlineItem): boolean =>
  !(item.kind === 'system' && item.status === 'skipped' && item.key !== APPENDIX_KEY);

export type OutlineGroup = 'front' | 'body' | 'tail';

/** Front matter = everything before the intro; the appendix closes the book. */
export const groupsOf = (items: OutlineItem[]): OutlineGroup[] => {
  const introAt = items.findIndex(i => i.kind === 'system' && i.key === INTRO_KEY);
  return items.map((item, index) =>
    item.kind === 'system' && TAIL_KEYS.has(item.key)
      ? 'tail'
      : introAt >= 0 && index < introAt
        ? 'front'
        : 'body',
  );
};

/** Where the app lets the user change what a system part prints. */
export type SourceLink = 'property' | 'summary' | 'documents';

export const LINK_BY_KEY: Record<string, SourceLink> = {
  location: 'property',
  title: 'property',
  property: 'property',
  law: 'property',
  summary: 'summary',
};

/** "<prefix> 3–5" from the API's plain label (or the start page and count); "~" when the page is approximate. */
export const pageText = (item: OutlineItem, prefix: string): string => {
  // The cover is unnumbered in the book: no label, though it has a start page to jump to.
  if (item.kind === 'system' && item.key === 'cover') return '';
  const last = (item.startPage ?? 0) + (item.pageCount ?? 0) - 1;
  const range =
    item.pageLabel ??
    (item.startPage && item.pageCount
      ? item.pageCount > 1
        ? `${item.startPage}–${last}`
        : String(item.startPage)
      : '');
  if (!range) return '';
  return `${item.pageApproximate ? '~' : ''}${prefix} ${range}`;
};

/** The number shown on the row; '–' marks a part that prints no number (skipped or replaced). */
export const numberText = (item: OutlineItem): string => {
  if (item.status !== 'printed' && item.kind === 'system') return '–';
  return item.number == null ? '' : String(item.number);
};

const IMAGE_FILE = /\.(jpe?g|png|gif|webp|heic|bmp|tiff?)$/i;

/**
 * The caption a photo brings into the book: the one the user gave it in the gallery, else empty. Some
 * upload paths fill the caption with the file name; that must not print, so it counts as none.
 */
export const captionOf = (photo: GalleryImage): string => {
  const caption = photo.caption?.trim() ?? '';
  return caption === photo.fileName || IMAGE_FILE.test(caption) ? '' : caption;
};

const ROMAN: [number, string][] = [
  [1000, 'm'],
  [900, 'cm'],
  [500, 'd'],
  [400, 'cd'],
  [100, 'c'],
  [90, 'xc'],
  [50, 'l'],
  [40, 'xl'],
  [10, 'x'],
  [9, 'ix'],
  [5, 'v'],
  [4, 'iv'],
  [1, 'i'],
];

const fromRoman = (text: string): number => {
  const values: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
  let total = 0;
  const chars = text.toLowerCase().split('');
  chars.forEach((c, i) => {
    const v = values[c];
    total += v < (values[chars[i + 1]] ?? 0) ? -v : v;
  });
  return total;
};

const toRoman = (n: number): string => {
  let out = '';
  let rest = n;
  for (const [value, glyph] of ROMAN) {
    while (rest >= value) {
      out += glyph;
      rest -= value;
    }
  }
  return out;
};

/**
 * The page label the book prints on the `index`-th page of a part, from the part's own label
 * ("5", "5–7" and the front matter's "ii" are all first-page labels): numbers count on, roman
 * numerals count on in roman, in the case they came in. No label, or one that is neither: none.
 */
export const printedPageLabel = (
  partLabel: string | null | undefined,
  index: number,
): string | undefined => {
  const first = partLabel?.split(/[–-]/)[0]?.trim();
  if (!first) return undefined;
  if (/^\d+$/.test(first)) return String(Number(first) + index);
  if (/^[ivxlcdm]+$/i.test(first)) {
    const next = toRoman(fromRoman(first) + index);
    return first === first.toUpperCase() ? next.toUpperCase() : next;
  }
  return undefined;
};
