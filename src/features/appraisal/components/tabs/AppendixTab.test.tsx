import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { fireEvent, render, screen } from '@/test/test-utils';
import { PageReadOnlyContext } from '@/shared/contexts/PageReadOnlyContext';
import { AppraisalProvider } from '../../context/AppraisalContext';
import AppendixTab from './AppendixTab';

const h = vi.hoisted(() => ({
  addDocument: vi.fn(),
  removeDocument: vi.fn(),
  updateLayout: vi.fn(),
  updateTopic: vi.fn(),
  uploadDocument: vi.fn(),
  download: vi.fn(),
  openViewer: vi.fn(),
}));

const appendices = {
  items: [
    {
      id: 'a1',
      appendixTypeId: 't1',
      appendixTypeCode: 'LAND_MAP',
      appendixTypeName: 'Land Map',
      sortOrder: 1,
      layoutColumns: 2,
      documents: [
        {
          id: 'p1',
          documentId: 'dp1',
          displaySequence: 1,
          fileName: 'map.png',
          mimeType: 'image/png',
          fileSizeBytes: 2048,
        },
        {
          id: 'p2',
          documentId: 'dp2',
          displaySequence: 2,
          fileName: 'plan.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 4096,
        },
      ],
    },
    {
      id: 'a2',
      appendixTypeId: 't2',
      appendixTypeCode: 'CITY_PLAN',
      appendixTypeName: 'City Plan',
      sortOrder: 2,
      layoutColumns: 1,
      documents: [],
    },
  ],
};

vi.mock('@features/appraisal/api', () => ({
  useGetAppendices: () => ({ data: appendices, isLoading: false, isError: false }),
  useAddAppendixDocument: () => ({ mutateAsync: h.addDocument }),
  useRemoveAppendixDocument: () => ({ mutate: h.removeDocument, isPending: false }),
  useUpdateAppendixLayout: () => ({ mutate: h.updateLayout }),
  useAddGalleryPhoto: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('../../api/photo', () => ({
  useGetPhotoTopics: () => ({
    data: {
      topics: [
        {
          id: 'tp1',
          topicName: 'Collateral photos',
          sortOrder: 1,
          displayColumns: 2,
          photoCount: 1,
          photos: [{ id: 'ph1', documentId: 'dph1', photoNumber: 1, caption: null }],
        },
      ],
    },
  }),
  useUpdatePhotoTopic: () => ({ mutate: h.updateTopic }),
}));
vi.mock('../../api/gallery', () => ({
  useGetGalleryPhotos: () => ({ data: { photos: [] }, isError: false }),
}));
vi.mock('@features/request/api/documents', () => ({
  createUploadSession: vi.fn().mockResolvedValue({ sessionId: 's1' }),
  useUploadDocument: () => ({ mutateAsync: h.uploadDocument }),
  useDownloadDocument: () => ({ mutateAsync: h.download }),
}));
vi.mock('../documentShared', async importOriginal => ({
  ...(await importOriginal<typeof import('../documentShared')>()),
  openDocumentViewer: h.openViewer,
}));
vi.mock('@/features/appraisal/utils/marketComparableFormat', () => ({ thumbnailUrl: () => '' }));
// The modals have their own tests; the stubs only say they are open.
vi.mock('../PhotoSourceModal', () => ({
  default: ({ isOpen, title }: { isOpen: boolean; title: string }) =>
    isOpen ? <div role="dialog">photo-source: {title}</div> : null,
}));
vi.mock('../GallerySelectionModal', () => ({ default: () => null }));
vi.mock('../AppendixChooserModal', () => ({
  default: ({
    isOpen,
    appendices: options,
  }: {
    isOpen: boolean;
    appendices: { appendixTypeName: string }[];
  }) =>
    isOpen ? (
      <div role="dialog">chooser: {options.map(o => o.appendixTypeName).join('|')}</div>
    ) : null,
}));

const renderTab = (
  readOnly = false,
  book: React.ComponentProps<typeof AppendixTab>['book'] = { title: 'Appendix' },
) =>
  render(
    <AppraisalProvider
      value={{
        appraisal: { appraisalId: 'A1', requestId: 'R1' },
        isLoading: false,
        isError: false,
        error: null,
      }}
    >
      <PageReadOnlyContext.Provider value={readOnly}>
        <AppendixTab book={book} />
      </PageReadOnlyContext.Provider>
    </AppraisalProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  // jsdom lays nothing out, so every box is 0x0 and Headless UI's dialog closes at once
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
});
afterEach(() => vi.restoreAllMocks());

describe('AppendixTab', () => {
  it('opens the photo source for a type from its row, and the chooser from "Add Files"', async () => {
    const { user } = renderTab();
    await user.click(screen.getByRole('button', { name: 'Add a file to Land Map' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('photo-source: Add Land Map');
  });

  it('asks which appendix first from "Add Files"', async () => {
    const { user } = renderTab();
    await user.click(screen.getByRole('button', { name: 'Add Files' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('chooser: Land Map|City Plan');
  });

  it('takes a PDF dropped on an empty type\'s "+ type" chip into that appendix', async () => {
    h.uploadDocument.mockResolvedValue({ documentId: 'new-doc' });
    h.addDocument.mockResolvedValue({});
    renderTab();
    const chip = screen.getByRole('button', { name: '+ City Plan' });
    const pdf = new File(['x'], 'plan.pdf', { type: 'application/pdf' });
    const transfer = { types: ['Files'], files: [pdf] };
    fireEvent.dragOver(chip, { dataTransfer: transfer });
    fireEvent.drop(chip, { dataTransfer: transfer });
    await vi.waitFor(() => expect(h.addDocument).toHaveBeenCalled());
    expect(h.addDocument).toHaveBeenCalledWith({
      appraisalId: 'A1',
      appendixId: 'a2',
      body: { documentId: 'new-doc', displaySequence: 1 },
    });
  });

  it('is view-only when read-only: no layout, upload, edit, delete, drop or Add Files', async () => {
    renderTab(true);
    expect(screen.queryByRole('group', { name: 'Layout' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add a file to/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Files' })).not.toBeInTheDocument();
  });

  it('in the report book: groups in the outline order, with layout, add and chooser on the same behaviour', async () => {
    const pages = [
      { appendixId: 'a2', startPage: 1, pageCount: 1, pageLabel: '1', endPageLabel: '1' },
      { appendixId: 'a1', startPage: 2, pageCount: 2, pageLabel: '2', endPageLabel: '3' },
    ];
    const { user } = renderTab(false, { title: 'Appendix', pages });
    expect(screen.getByText('p. 2–3')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '3 per row' }));
    expect(h.updateLayout).toHaveBeenCalledWith(
      { appraisalId: 'A1', appendixId: 'a1', layoutColumns: 3 },
      expect.any(Object),
    );
    await user.click(screen.getByRole('button', { name: 'Add a file to Land Map' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('photo-source: Add Land Map');
  });

  it('in the report book: the chip of an empty type opens the photo source for that type', async () => {
    const { user } = renderTab(false, { title: 'Appendix' });
    await user.click(screen.getByRole('button', { name: '+ City Plan' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('photo-source: Add City Plan');
  });

  it('in the report book: a Photos-tab topic saves its photos per row with its own name and position', async () => {
    const pages = [
      {
        kind: 'photoTopic' as const,
        appendixId: null,
        topicId: 'tp1',
        title: 'Collateral photos',
        startPage: 1,
        pageCount: 1,
        pageLabel: '1',
        endPageLabel: '1',
      },
    ];
    const { user } = renderTab(false, { title: 'Appendix', pages });
    await user.click(screen.getAllByRole('radio', { name: '3 per row' })[0]);
    expect(h.updateTopic).toHaveBeenCalledWith(
      {
        appraisalId: 'A1',
        topicId: 'tp1',
        topicName: 'Collateral photos',
        sortOrder: 1,
        displayColumns: 3,
      },
      expect.any(Object),
    );
  });
});
