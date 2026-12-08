import { describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { deedAttachmentFile, pagesFileName, type DeedSourceCache } from './deedPages';

// The real pdf-lib: a five-page report with one distinguishable page size each.
const report = async () => {
  const doc = await PDFDocument.create();
  for (let page = 1; page <= 5; page++) doc.addPage([100 + page, 200]);
  return new File([(await doc.save()) as BlobPart], 'report.pdf', { type: 'application/pdf' });
};
// pdf-lib cannot encrypt, but a trailer that names an /Encrypt dictionary is all its loader checks.
const lockedReport = async () => {
  const doc = await PDFDocument.create();
  for (let page = 1; page <= 3; page++) doc.addPage([100 + page, 200]);
  doc.context.trailerInfo.Encrypt = doc.context.register(doc.context.obj({ Filter: 'Standard' }));
  const bytes = await doc.save({ useObjectStreams: false });
  return new File([bytes as BlobPart], 'locked.pdf', { type: 'application/pdf' });
};
const sizes = async (file: File) =>
  (await PDFDocument.load(await file.arrayBuffer())).getPages().map(page => page.getWidth());

describe('the file attached for a deed', () => {
  it('names a cut for its pages', () => {
    expect(pagesFileName('report.pdf', [29, 30, 31])).toBe('report_p29-30-31.pdf');
  });

  it('cuts the pages out of a PDF, in the order given', async () => {
    const cut = await deedAttachmentFile({ file: await report(), pages: [4, 2] });
    expect(cut.name).toBe('report_p4-2.pdf');
    expect(cut.type).toBe('application/pdf');
    expect(await sizes(cut)).toEqual([104, 102]);
  });

  it('returns a PDF that is wholly the deed as it is', async () => {
    const whole = await report();
    expect(await deedAttachmentFile({ file: whole, pages: [1, 2, 3, 4, 5] })).toBe(whole);
  });

  it('returns an image as it is, without reading it as a PDF', async () => {
    const image = new File([new Uint8Array([1])], 'deed.jpg', { type: 'image/jpeg' });
    expect(await deedAttachmentFile({ file: image, pages: [1] })).toBe(image);
  });

  it('refuses pages the file does not have', async () => {
    await expect(deedAttachmentFile({ file: await report(), pages: [6] })).rejects.toThrow();
  });

  it('reads each source file once, for however many deeds it holds', async () => {
    const file = await report();
    const spy = vi.spyOn(file, 'arrayBuffer');
    const cache: DeedSourceCache = new Map();
    await deedAttachmentFile({ file, pages: [1, 2] }, cache);
    await deedAttachmentFile({ file, pages: [3] }, cache);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('reads an encrypted file once per batch, whole or not', async () => {
    const locked = await lockedReport();
    const spy = vi.spyOn(locked, 'arrayBuffer');
    const cache: DeedSourceCache = new Map();
    await expect(deedAttachmentFile({ file: locked, pages: [1] }, cache)).rejects.toThrow();
    await expect(deedAttachmentFile({ file: locked, pages: [2] }, cache)).rejects.toThrow();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('attaches an encrypted PDF whole when the deed is all of it', async () => {
    const locked = await lockedReport();
    expect(await deedAttachmentFile({ file: locked, pages: [1, 2, 3] })).toBe(locked);
  });

  it('refuses to cut pages out of an encrypted PDF', async () => {
    await expect(deedAttachmentFile({ file: await lockedReport(), pages: [2] })).rejects.toThrow();
  });

  it('refuses a corrupt PDF, and never attaches it whole', async () => {
    const corrupt = new File([new Uint8Array([1, 2, 3, 4])], 'bad.pdf', {
      type: 'application/pdf',
    });
    await expect(deedAttachmentFile({ file: corrupt, pages: [1] })).rejects.toThrow();
  });
});
