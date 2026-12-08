import type { DeedPageSource } from '../api/titleImport';

/** The title-level title-document slot of the checklist: D013 เอกสารสิทธิ์ (deed and condominium alike). */
export const DEED_DOCUMENT_TYPE = 'D013';

const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

/** `report.pdf` + pages 29, 30, 31 -> `report_p29-30-31.pdf`. */
export const pagesFileName = (name: string, pages: number[]) =>
  `${name.replace(/\.[^.]+$/, '')}_p${pages.join('-')}.pdf`;

type Pdf = Awaited<ReturnType<(typeof import('pdf-lib'))['PDFDocument']['load']>>;

/** What reading a source PDF came to: the parsed file, or why not (with its page count, if known). */
type Source = { pdf: Pdf } | { error: unknown; lockedCount: number | null };

/**
 * One reading per source file for a batch of deeds, however many deeds a file holds. The caller
 * owns it and drops it when the batch ends, so the parsed PDFs do not outlive the attaching.
 */
export type DeedSourceCache = Map<File, Promise<Source>>;

async function readSource(file: File): Promise<Source> {
  const { PDFDocument } = await import('pdf-lib');
  const bytes = await file.arrayBuffer();
  try {
    return { pdf: await PDFDocument.load(bytes) };
  } catch (error) {
    // Any other failure (a corrupt file) is the deed's own problem: never attach that whole.
    // (By message: pdf-lib's errors are ES5 classes, so `instanceof EncryptedPDFError` is false.)
    if (!(error instanceof Error && /\bencrypted\b/i.test(error.message)))
      return { error, lockedCount: null };
    // pdf-lib refuses to copy from an encrypted PDF, even a permissions-only one. Only its page
    // count is read past that, never its pages; null when even that fails.
    let lockedCount: number | null = null;
    try {
      lockedCount = (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
    } catch {
      // unreadable either way: no count
    }
    return { error, lockedCount };
  }
}

const isWholeFile = (pages: number[], count: number) =>
  pages.length === count && pages.every((page, at) => page === at + 1);

/**
 * The file to attach for one deed: an image, or a PDF that is wholly this deed, goes as it is;
 * otherwise a new PDF holding just its pages, in the order given. pdf-lib is loaded only for a
 * PDF (counting its pages needs it), and never for an image. An encrypted PDF cannot be cut, so
 * it is attached whole when the deed is all of it; otherwise this throws, as it does when the
 * pages cannot be read. Pass one `cache` for all the deeds of a batch to read each file once.
 */
export async function deedAttachmentFile(
  { file, pages }: DeedPageSource,
  cache: DeedSourceCache = new Map(),
): Promise<File> {
  if (!isPdf(file)) return file;

  let reading = cache.get(file);
  if (!reading) cache.set(file, (reading = readSource(file)));
  const read = await reading;
  if ('error' in read) {
    if (read.lockedCount !== null && isWholeFile(pages, read.lockedCount)) return file;
    throw read.error;
  }
  const source = read.pdf;
  const count = source.getPageCount();
  if (pages.some(page => !Number.isInteger(page) || page < 1 || page > count))
    throw new Error(`Pages ${pages.join(',')} are not in a ${count}-page file`);
  if (isWholeFile(pages, count)) return file;

  const { PDFDocument } = await import('pdf-lib');
  const part = await PDFDocument.create();
  for (const copied of await part.copyPages(
    source,
    pages.map(page => page - 1),
  ))
    part.addPage(copied);
  return new File([(await part.save()) as BlobPart], pagesFileName(file.name, pages), {
    type: 'application/pdf',
  });
}
