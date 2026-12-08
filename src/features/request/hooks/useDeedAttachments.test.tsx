import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { FormProvider, useForm, type FieldValues, type UseFormReturn } from 'react-hook-form';
import toast from 'react-hot-toast';
import type { UploadedDocument } from '../types/document';
import { useDeedAttachments } from './useDeedAttachments';

const uploadDocument = vi.hoisted(() => vi.fn());
vi.mock('../api', () => ({
  MAX_UPLOAD_BYTES: 1024,
  useUploadDocument: () => ({ mutateAsync: uploadDocument }),
}));

const pdf = vi.hoisted(() => ({
  pageCount: 5,
  copyPages: vi.fn(async (_source: unknown, indices: number[]) =>
    indices.map(index => ({ index })),
  ),
  addPage: vi.fn(),
  create: vi.fn(),
}));
vi.mock('pdf-lib', () => ({
  PDFDocument: {
    load: async () => ({ getPageCount: () => pdf.pageCount }),
    create: async () => {
      pdf.create();
      return {
        copyPages: pdf.copyPages,
        addPage: pdf.addPage,
        save: async () => new Uint8Array([1, 2, 3]),
      };
    },
  },
}));
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));

const file = (name: string, type: string, size = 10) =>
  new File([new Uint8Array(size)], name, { type });
const image = file('deed.jpg', 'image/jpeg');
const report = file('report.pdf', 'application/pdf');
const slot = (): UploadedDocument => ({
  documentType: 'D013',
  fileName: null,
  uploadedAt: '',
  prefix: null,
  notes: null,
  filePath: null,
  createdWorkstation: null,
  isRequired: true,
  uploadedBy: null,
  uploadedByName: null,
  displayName: 'Title document',
});

let form: UseFormReturn<FieldValues>;
const setup = (
  titles: object[],
  getOrCreateSession: (() => Promise<string>) | null = async () => 'session-1',
) => {
  const Provider = ({ children }: { children: ReactNode }) => {
    form = useForm<FieldValues>({ defaultValues: { titles } });
    return <FormProvider {...form}>{children}</FormProvider>;
  };
  const { result } = renderHook(() => useDeedAttachments(getOrCreateSession ?? undefined), {
    wrapper: Provider,
  });
  return { attach: result.current };
};
const docs = (index: number) =>
  (form.getValues(`titles.${index}.documents`) ?? []) as UploadedDocument[];

beforeEach(() => {
  vi.clearAllMocks();
  pdf.pageCount = 5;
  uploadDocument.mockImplementation(async ({ file: sent }: { file: File }) => ({
    documentId: `id-${sent.name}`,
    fileName: sent.name,
  }));
});

describe('attaching a deed’s pages to its title', () => {
  it('sends an image as it is, as the title document row, marked uploading until it lands', async () => {
    const { attach } = setup([{ collateralType: '01', documents: [] }]);
    let release!: () => void;
    uploadDocument.mockImplementationOnce(
      ({ file: sent }: { file: File }) =>
        new Promise(resolve => {
          release = () => resolve({ documentId: 'doc-1', fileName: sent.name });
        }),
    );

    let done!: Promise<void>;
    act(() => {
      done = attach([{ index: 0, source: { file: image, pages: [1] } }]);
    });
    // The row is in the form straight away, so the page's wait-for-uploads guards see it
    expect(docs(0)).toHaveLength(1);
    expect(docs(0)[0]).toMatchObject({
      documentType: 'D013',
      fileName: 'deed.jpg',
      isUploading: true,
    });

    await vi.waitFor(() => expect(uploadDocument).toHaveBeenCalled());
    await act(async () => {
      release();
      await done;
    });
    expect(uploadDocument).toHaveBeenCalledWith({
      uploadSessionId: 'session-1',
      file: image,
      documentType: 'D013',
      documentCategory: 'support',
    });
    expect(docs(0)).toHaveLength(1);
    expect(docs(0)[0]).toMatchObject({ documentId: 'doc-1', isUploading: false, file: image });
    expect(pdf.create).not.toHaveBeenCalled();
  });

  it('cuts a multi-deed PDF down to the deed’s own pages, in order, named for them', async () => {
    const { attach } = setup([{ collateralType: '01', documents: [] }]);
    await act(() => attach([{ index: 0, source: { file: report, pages: [2, 3] } }]));

    expect(pdf.copyPages).toHaveBeenCalledWith(expect.anything(), [1, 2]);
    expect(pdf.addPage).toHaveBeenCalledTimes(2);
    const sent = uploadDocument.mock.calls[0][0].file as File;
    expect(sent.name).toBe('report_p2-3.pdf');
    expect(sent.type).toBe('application/pdf');
    expect(docs(0)[0]).toMatchObject({ fileName: 'report_p2-3.pdf', isUploading: false });
  });

  it('sends a PDF that is wholly one deed as it is', async () => {
    const { attach } = setup([{ collateralType: '01', documents: [] }]);
    await act(() => attach([{ index: 0, source: { file: report, pages: [1, 2, 3, 4, 5] } }]));

    expect(uploadDocument.mock.calls[0][0].file).toBe(report);
    expect(pdf.create).not.toHaveBeenCalled();
  });

  it('files a deed and a condo under the same title-document type, filling the checklist slot', async () => {
    const { attach } = setup([
      { collateralType: '01', documents: [] },
      { collateralType: '08', documents: [slot()] },
    ]);
    await act(() =>
      attach([
        { index: 0, source: { file: image, pages: [1] } },
        { index: 1, source: { file: file('condo.png', 'image/png'), pages: [1] } },
      ]),
    );

    expect(uploadDocument.mock.calls.map(([params]) => params.documentType)).toEqual([
      'D013',
      'D013',
    ]);
    // The condo's empty D013 slot took the file; no second row beside it
    expect(docs(1)).toHaveLength(1);
    expect(docs(1)[0]).toMatchObject({
      fileName: 'condo.png',
      isRequired: true,
      displayName: 'Title document',
    });
  });

  it('drops only the attachment whose upload failed, and keeps the title and the others', async () => {
    const { attach } = setup([
      { collateralType: '01', titleNumber: 'T1', documents: [] },
      { collateralType: '01', titleNumber: 'T2', documents: [] },
    ]);
    uploadDocument.mockImplementationOnce(async () => {
      throw new Error('boom');
    });
    const second = file('second.jpg', 'image/jpeg');
    await act(() =>
      attach([
        { index: 0, source: { file: image, pages: [1] } },
        { index: 1, source: { file: second, pages: [1] } },
      ]),
    );

    expect(docs(0)).toEqual([]);
    expect(form.getValues('titles.0.titleNumber')).toBe('T1');
    expect(docs(1)[0]).toMatchObject({ fileName: 'second.jpg', isUploading: false });
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('skips a file over the size limit with a toast, without uploading it', async () => {
    const { attach } = setup([{ collateralType: '01', documents: [] }]);
    await act(() =>
      attach([{ index: 0, source: { file: file('big.jpg', 'image/jpeg', 2048), pages: [1] } }]),
    );

    expect(uploadDocument).not.toHaveBeenCalled();
    expect(docs(0)).toEqual([]);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('opens the upload session itself when the upload starts, as a manual attach does', async () => {
    // A new request has no session yet: the page's getOrCreateSession makes one on first use
    const getOrCreateSession = vi.fn(async () => 'fresh-session');
    const { attach } = setup([{ collateralType: '01', documents: [] }], getOrCreateSession);
    expect(getOrCreateSession).not.toHaveBeenCalled();

    await act(() => attach([{ index: 0, source: { file: image, pages: [1] } }]));
    expect(getOrCreateSession).toHaveBeenCalledTimes(1);
    expect(uploadDocument.mock.calls[0][0].uploadSessionId).toBe('fresh-session');
  });

  it('drops the attachment, keeping the title, when the session cannot be opened', async () => {
    const { attach } = setup(
      [{ collateralType: '01', titleNumber: 'T1', documents: [] }],
      async () => {
        throw new Error('no session');
      },
    );
    await act(() => attach([{ index: 0, source: { file: image, pages: [1] } }]));

    expect(uploadDocument).not.toHaveBeenCalled();
    expect(docs(0)).toEqual([]);
    expect(form.getValues('titles.0.titleNumber')).toBe('T1');
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('does nothing only when it was given no way to open a session (a form outside its page)', async () => {
    const { attach } = setup([{ documents: [] }], null);
    await act(() => attach([{ index: 0, source: { file: image, pages: [1] } }]));
    expect(uploadDocument).not.toHaveBeenCalled();
    expect(docs(0)).toEqual([]);
  });
});
