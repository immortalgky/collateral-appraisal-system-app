import { describe, expect, it } from 'vitest';
import type { GalleryImage } from '../../types/gallery';
import type { OutlineItem } from '../../api/reportBook';
import { captionOf, isShown, printedPageLabel } from './partMeta';

const photo = (caption: string | null, fileName = 'Bangkok Night Aerial View.png') =>
  ({ caption, fileName }) as GalleryImage;

describe('captionOf', () => {
  it('keeps the caption the user gave the photo', () => {
    expect(captionOf(photo('Front of the house'))).toBe('Front of the house');
  });

  it('is empty when there is none', () => {
    expect(captionOf(photo(null))).toBe('');
    expect(captionOf(photo('  '))).toBe('');
  });

  it('never carries a file name into the book', () => {
    expect(captionOf(photo('Bangkok Night Aerial View.png'))).toBe('');
    expect(captionOf(photo('IMG_0042.JPG', 'other.jpg'))).toBe('');
    expect(captionOf(photo('scan.heic', null as unknown as string))).toBe('');
  });
});

describe('printedPageLabel', () => {
  it('counts on from the part’s first page: numbers in numbers, front matter in roman, in its case', () => {
    expect(printedPageLabel('5', 0)).toBe('5');
    expect(printedPageLabel('5', 2)).toBe('7');
    expect(printedPageLabel('5–7', 1)).toBe('6'); // a range label: its first page
    expect(printedPageLabel('5-7', 1)).toBe('6');
    expect(printedPageLabel('II', 0)).toBe('II');
    expect(printedPageLabel('II', 2)).toBe('IV');
    expect(printedPageLabel('iii', 1)).toBe('iv');
    expect(printedPageLabel('viii', 1)).toBe('ix');
    expect(printedPageLabel('ix', 1)).toBe('x');
  });

  it('draws nothing without a label, or with one that is neither a number nor roman', () => {
    expect(printedPageLabel(undefined, 0)).toBeUndefined();
    expect(printedPageLabel(null, 1)).toBeUndefined();
    expect(printedPageLabel('', 0)).toBeUndefined();
    expect(printedPageLabel('~5', 0)).toBeUndefined();
    expect(printedPageLabel('cover', 0)).toBeUndefined();
  });
});

describe('isShown', () => {
  const part = (key: string, status: OutlineItem['status']): OutlineItem => ({
    key,
    kind: 'system',
    title: key,
    status,
    replaceable: true,
    insertable: true,
  });

  it('hides a system part the book does not print', () => {
    expect(isShown(part('machine', 'skipped'))).toBe(false);
    expect(isShown(part('law', 'skipped'))).toBe(false);
  });

  it('keeps the appendix even when it prints nothing: that is where files are uploaded', () => {
    expect(isShown(part('appendix', 'skipped'))).toBe(true);
    expect(isShown(part('appendix', 'printed'))).toBe(true);
  });

  it('keeps replaced and hidden parts, which carry their restore and show actions', () => {
    expect(isShown(part('title', 'replaced'))).toBe(true);
    expect(isShown(part('title', 'hidden'))).toBe(true);
  });
});
