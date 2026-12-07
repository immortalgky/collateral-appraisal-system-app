import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import toast from 'react-hot-toast';
import { act, render, screen, within } from '@/test/test-utils';
import { PageReadOnlyContext } from '@/shared/contexts/PageReadOnlyContext';
import { AppraisalProvider } from '../../context/AppraisalContext';
import { useReportPreviewStore } from '../../store/reportPreviewStore';
import type { OutlineItem, ReportSection } from '../../api/reportBook';
import ReportBookPage from './ReportBookPage';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() }));
vi.mock('@shared/api/axiosInstance', () => ({
  default: { get: api.get, post: api.post, put: api.put, delete: api.del },
}));
// No real network from an iframe in the test: the book PDF URL is built on this.
vi.mock('@/config', async importOriginal => ({
  ...(await importOriginal<typeof import('@/config')>()),
  API_URL: 'data:text/plain,x',
}));
// The leave dialog needs a data router (useBlocker); this stands in for it.
vi.mock('@shared/components/UnsavedChangesDialog', () => ({ default: () => null }));
vi.mock('../tabs/AppendixTab', () => ({
  default: ({ book }: { book?: { onReplace?: () => void } }) => (
    <div>
      appendix-form
      {book?.onReplace && <button onClick={book.onReplace}>appendix-replace</button>}
    </div>
  ),
}));
// A stub for the editor: its own test covers it; here only what the page hands it.
vi.mock('./SectionEditor', () => ({
  default: ({
    readOnly,
    initialDoc,
    onChange,
  }: {
    readOnly: boolean;
    initialDoc?: unknown;
    onChange?: (doc: unknown) => void;
  }) => (
    <div>
      editor readonly:{String(readOnly)}
      <span data-testid="editor-doc">{JSON.stringify(initialDoc)}</span>
      <button
        onClick={() =>
          onChange?.({
            type: 'doc',
            content: [
              {
                type: 'heading',
                attrs: { level: 1 },
                content: [{ type: 'text', text: 'My title' }],
              },
              { type: 'paragraph', content: [{ type: 'text', text: 'Typed by the appraiser' }] },
            ],
          })
        }
      >
        type in the editor
      </button>
    </div>
  ),
}));

const sys = (key: string, title: string, extra: Partial<OutlineItem> = {}): OutlineItem => ({
  key,
  kind: 'system',
  title,
  status: 'printed',
  replaceable: false,
  insertable: true,
  ...extra,
});
const SEED_HTML = '<html><body><p>Seed text of the part</p></body></html>';
const OUTLINE = {
  generatedAt: '2026-11-30T10:42:00',
  format: 'Short' as const,
  totalPages: 34,
  items: [
    sys('cover', 'Cover', { pageLabel: 'i', insertable: false }),
    sys('intro', 'Purpose', { number: 1, pageLabel: '2', startPage: 2 }),
    sys('location', 'Location', {
      status: 'replaced',
      replacedBySectionId: 'S1',
      replaceable: true,
    }),
    {
      key: 'location',
      kind: 'custom' as const,
      sectionId: 'S1',
      title: 'Location (custom)',
      number: 2,
      pageLabel: '3–5',
      startPage: 3,
      status: 'printed' as const,
      replaceable: false,
      insertable: true,
    },
    sys('title', 'Title deeds', { number: 3, pageLabel: '6', replaceable: true }),
    sys('appendix', 'Appendix', { pageLabel: '13', insertable: false }),
  ],
};
const SECTION: ReportSection = {
  id: 'S1',
  title: 'Location (custom)',
  contentJson: JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] }),
  anchorPartKey: 'location',
  replacesPartKey: 'location',
  startNewPage: true,
  orientation: 'Portrait',
  sortOrder: 0,
};

beforeAll(() => {
  URL.createObjectURL = vi.fn(() => 'about:blank');
  URL.revokeObjectURL = vi.fn();
});

beforeEach(() => {
  useReportPreviewStore.setState({ previews: new Map() });
  api.get.mockReset().mockImplementation(async (url: string) => {
    if (url.endsWith('/report-book/outline')) return { data: OUTLINE };
    if (url.endsWith('/report-book'))
      return { data: { reportFormat: 'Short', sections: [SECTION] } };
    if (url.endsWith('/gallery')) return { data: { photos: [] } };
    if (url.includes('/report-book/parts/')) return { data: SEED_HTML };
    throw new Error(`unanswered ${url}`);
  });
  api.post.mockReset().mockResolvedValue({ data: new Blob(['%PDF']) });
  api.put.mockReset().mockResolvedValue({});
  api.del.mockReset().mockResolvedValue({});
});

const renderPage = (opts: { status?: string; readOnly?: boolean; allowGenerate?: boolean } = {}) =>
  render(
    <AppraisalProvider
      value={{
        appraisal: { appraisalId: 'A1', requestId: 'R1', status: opts.status },
        isLoading: false,
        isError: false,
        error: null,
      }}
    >
      <PageReadOnlyContext.Provider value={opts.readOnly ?? false}>
        <ReportBookPage allowGenerate={opts.allowGenerate} />
      </PageReadOnlyContext.Provider>
    </AppraisalProvider>,
  );

const untitled: ReportSection = {
  ...SECTION,
  id: 'S7',
  title: '',
  sortOrder: 5, // a gap: the API never renumbers after a removal
  anchorPartKey: 'title',
  replacesPartKey: null,
  contentJson: JSON.stringify({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'Attached: the survey plan of the plot, scale 1:500' }],
      },
    ],
  }),
};
const serveUntitled = () =>
  api.get.mockImplementation(async (url: string) =>
    url.endsWith('/report-book/outline')
      ? {
          data: {
            ...OUTLINE,
            items: [
              ...OUTLINE.items.slice(0, 5),
              {
                key: 'title',
                kind: 'custom',
                sectionId: 'S7',
                title: '',
                number: null,
                pageLabel: '7',
                status: 'printed',
                replaceable: false,
                insertable: true,
              },
              ...OUTLINE.items.slice(5),
            ],
          },
        }
      : url.endsWith('/report-book')
        ? { data: { reportFormat: 'Short', sections: [SECTION, untitled] } }
        : url === '/reports/jobs'
          ? { data: [] }
          : url.includes('/report-book/parts/')
            ? { data: SEED_HTML }
            : { data: { photos: [] } },
  );
const LABEL = 'Inserted page · Attached: the survey plan of t…';

/** The page is up: it opens on the cover, whose preview is the system's own. */
const ready = () => screen.findByTitle('This section as printed');
/** Opens the intro: with no replacement, a draft of the system's text. */
const openIntro = async (user: ReturnType<typeof renderPage>['user']) =>
  user.click(
    (await screen.findByText('Purpose', { selector: 'span.leading-snug' })).closest('button')!,
  );

describe('ReportBookPage', () => {
  it('shows the book header, the outline and opens on the cover', async () => {
    renderPage();
    expect(await ready()).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Short' })).toBeChecked();
    // what Short does moved into the group's tooltip (and a hint read out for assistive tech)
    expect(
      screen.getByText(/^Short: sections 2–4 in short form, selected values only\./),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate book preview' })).toBeEnabled();
    expect(screen.getByText(/Last preview/)).toBeInTheDocument();
    expect(screen.getByText('34 pages')).toBeInTheDocument(); // the book status line
  });

  it('opens on the cover, not on section 1', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Cover' })).toBeInTheDocument();
    const row = screen.getByText('Cover', { selector: 'span.leading-snug' }).closest('button')!;
    expect(row).toHaveAttribute('aria-current', 'true');
    expect(
      screen.getByText('Purpose', { selector: 'span.leading-snug' }).closest('button'),
    ).not.toHaveAttribute('aria-current');
  });

  it('falls back to the first shown row when the book has no cover', async () => {
    api.get.mockImplementation(async (url: string) =>
      url.endsWith('/report-book/outline')
        ? { data: { ...OUTLINE, items: OUTLINE.items.filter(i => i.key !== 'cover') } }
        : url.endsWith('/report-book')
          ? { data: { reportFormat: 'Short', sections: [SECTION] } }
          : url.includes('/report-book/parts/')
            ? { data: SEED_HTML }
            : url === '/reports/jobs'
              ? { data: [] }
              : { data: { photos: [] } },
    );
    renderPage();
    const first = await screen.findByText('Purpose', { selector: 'span.leading-snug' });
    expect(first.closest('button')).toHaveAttribute('aria-current', 'true');
  });

  it('keeps the header to one slim row: the format group has no visible label, the icon buttons are named and have tooltips', async () => {
    renderPage();
    await ready();
    expect(screen.queryByText('Book format')).toBeNull();
    expect(screen.getByRole('radiogroup', { name: 'Book format' })).toBeInTheDocument();
    // a labelled secondary button, not a bare icon; the time sits left of the two buttons: dd/MM/yyyy HH:mm
    expect(screen.getByRole('button', { name: 'Open book PDF' })).toHaveTextContent(
      'Open book PDF',
    );
    expect(screen.getByText('Last preview 30/11/2026 10:42')).toBeInTheDocument();
    // no preview column any more: nothing to hide or show
    expect(screen.queryByRole('button', { name: /Hide preview|Show preview/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Generate book preview' })).toHaveTextContent(
      'Generate book preview',
    );
  });

  it('says the preview is out of date when the API reports stale pages', async () => {
    api.get.mockImplementation(async (url: string) =>
      url.endsWith('/report-book/outline')
        ? { data: { ...OUTLINE, totalPages: null, pagesStale: true } }
        : url.endsWith('/report-book')
          ? { data: { reportFormat: 'Short', sections: [SECTION] } }
          : url.includes('/report-book/parts/')
            ? { data: SEED_HTML }
            : { data: { photos: [] } },
    );
    useReportPreviewStore.setState({
      previews: new Map([['A1', { status: 'ready', pdfUrl: 'data:application/pdf,x' }]]),
    });
    renderPage();
    // a dot on "Open book PDF", and the sentence on it; no yellow box in the page
    const dot = await screen.findByRole('img', {
      name: 'Sections or the format changed after the preview, so page numbers may be off',
    });
    expect(dot.closest('span.relative')).toContainElement(
      screen.getByRole('button', { name: 'Open book PDF' }),
    );
    expect(screen.queryByText(/page numbers may be off/)).toBeNull(); // only as a label and a tooltip
  });

  it('opens a custom section in the editor, saved and with its settings', async () => {
    const { user } = renderPage();
    await user.click(
      (await screen.findByText('Location (custom)', { selector: 'span.leading-snug' })).closest(
        'button',
      )!,
    );
    expect(await screen.findByText('editor readonly:false')).toBeInTheDocument();
    // the settings (page, paper, what it replaces) sit in a popover; delete is an icon button
    await user.click(screen.getByRole('button', { name: 'Section settings' }));
    expect(await screen.findByText(/Own version of:/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    // a replacement goes back to the system data from the "System text" menu (the trash icon is for inserted sections)
    await user.click(screen.getByRole('button', { name: 'System text' }));
    expect(
      await screen.findByRole('menuitem', { name: 'Go back to the system data' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled(); // nothing changed yet
    // the section is not previewed live any more: no request is made for it
    expect(api.post).not.toHaveBeenCalledWith(
      '/appraisals/A1/report-book/sections/preview',
      expect.anything(),
      expect.anything(),
    );
  });

  it('opens the book PDF in a large dialog at the open section’s page, and Esc closes it', async () => {
    useReportPreviewStore.setState({
      previews: new Map([['A1', { status: 'ready', pdfUrl: 'data:application/pdf,x' }]]),
    });
    const rect = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 0, 100, 100));
    const { user } = renderPage();
    await user.click(
      (await screen.findByText('Location (custom)', { selector: 'span.leading-snug' })).closest(
        'button',
      )!,
    );
    expect(await screen.findByText('editor readonly:false')).toBeInTheDocument();
    expect(screen.queryByTitle('Appraisal Book Preview')).toBeNull(); // not on the page: no column
    await user.click(screen.getByRole('button', { name: 'Open book PDF' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Appraisal book PDF')).toBeInTheDocument();
    expect(within(dialog).getByTitle('Appraisal Book Preview')).toHaveAttribute(
      'src',
      'data:application/pdf,x#page=3',
    );
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
    // the same PDF in a tab of its own
    const newTab = within(dialog).getByRole('link', { name: 'Open in new tab' });
    expect(newTab).toHaveAttribute('href', 'data:application/pdf,x#page=3');
    expect(newTab).toHaveAttribute('target', '_blank');
    expect(newTab.getAttribute('rel')).toMatch(/noopener/);
    expect(newTab.getAttribute('rel')).toMatch(/noreferrer/);
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await vi.waitFor(() =>
      expect(screen.getByRole('button', { name: 'Open book PDF' })).toHaveFocus(),
    );
    expect(api.post.mock.calls.some(([url]) => String(url).includes('/sections/preview'))).toBe(
      false,
    );
    rect.mockRestore();
  });

  it('"Open book PDF" is off until a book has been generated', async () => {
    renderPage();
    await ready();
    expect(screen.getByRole('button', { name: 'Open book PDF' })).toBeDisabled();
  });

  it('"Generate book preview" starts the job; while it runs the button spins and is off', async () => {
    const { user } = renderPage();
    await ready();
    const generate = vi.fn();
    useReportPreviewStore.setState({ generate });
    await user.click(screen.getByRole('button', { name: 'Generate book preview' }));
    expect(generate).toHaveBeenCalledWith('A1');
    act(() =>
      useReportPreviewStore.setState({
        previews: new Map([['A1', { status: 'generating', pdfUrl: null }]]),
      }),
    );
    const busy = await screen.findByRole('button', { name: 'Generating the book…' });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute('aria-busy', 'true');
  });

  it('a render that fails says so with a toast', async () => {
    const spy = vi.spyOn(toast, 'error').mockImplementation(() => '');
    renderPage();
    await ready();
    act(() =>
      useReportPreviewStore.setState({
        previews: new Map([['A1', { status: 'error', pdfUrl: null }]]),
      }),
    );
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    spy.mockRestore();
  });

  it('PUTs the stored anchor and replaces key with the edit, so the API accepts the save', async () => {
    const { user } = renderPage();
    await user.click(
      (await screen.findByText('Location (custom)', { selector: 'span.leading-snug' })).closest(
        'button',
      )!,
    );
    await user.click(screen.getByRole('button', { name: 'Section settings' }));
    expect(screen.getByRole('radio', { name: /Portrait/ })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /Landscape/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.put).toHaveBeenCalledWith('/appraisals/A1/report-book/sections/S1', {
      title: 'Location (custom)',
      // the doc starts with the title line, built from the stored title
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 1 },
            content: [{ type: 'text', text: 'Location (custom)' }],
          },
          { type: 'paragraph' },
        ],
      }),
      startNewPage: true,
      orientation: 'Landscape',
      anchorPartKey: 'location',
      replacesPartKey: 'location',
    });
  });

  it('shows the latest existing book preview on open, not the empty state', async () => {
    api.get.mockImplementation(async (url: string) => {
      if (url.endsWith('/report-book/outline')) return { data: OUTLINE };
      if (url.endsWith('/report-book'))
        return { data: { reportFormat: 'Short', sections: [SECTION] } };
      if (url.endsWith('/gallery')) return { data: { photos: [] } };
      if (url === '/reports/jobs')
        return {
          data: [
            {
              jobId: 'OLD',
              reportTypeKey: 'appraisal-book',
              entityId: 'A1',
              status: 'Completed',
              completedAt: '2026-11-29T10:00:00',
            },
            {
              jobId: 'J2',
              reportTypeKey: 'appraisal-book',
              entityId: 'A1',
              status: 'Completed',
              completedAt: '2026-11-30T10:42:00',
            },
            {
              jobId: 'OTHER',
              reportTypeKey: 'appraisal-book',
              entityId: 'A2',
              status: 'Completed',
              completedAt: '2026-12-01T10:00:00',
            },
          ],
        };
      if (url === '/reports/jobs/J2')
        return { data: { jobId: 'J2', status: 'Completed', fileName: 'book.pdf' } };
      if (url.startsWith('/reports/jobs/J2/download')) return { data: new Blob(['%PDF']) };
      if (url.includes('/report-book/parts/')) return { data: SEED_HTML };
      throw new Error(`unanswered ${url}`);
    });
    const rect = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 0, 100, 100));
    const { user } = renderPage();
    const open = await screen.findByRole('button', { name: 'Open book PDF' });
    await vi.waitFor(() => expect(open).toBeEnabled()); // the earlier PDF is found on open
    await user.click(open);
    const frame = await screen.findByTitle('Appraisal Book Preview');
    expect(frame.getAttribute('src')).toContain('/reports/jobs/J2/download/book.pdf?inline=true');
    // the cover has no page of its own to open at: the book opens at its start
    expect(frame.getAttribute('src')).not.toMatch(/#page=/);
    rect.mockRestore();
  });

  it('loads a preview named by the outline straight from the download, without the owner-only status call', async () => {
    api.get.mockImplementation(async (url: string) => {
      if (url.endsWith('/report-book/outline')) return { data: { ...OUTLINE, previewJobId: 'J9' } };
      if (url.endsWith('/report-book'))
        return { data: { reportFormat: 'Short', sections: [SECTION] } };
      if (url.endsWith('/gallery')) return { data: { photos: [] } };
      if (url.startsWith('/reports/jobs/J9/download')) return { data: new Blob(['%PDF']) };
      if (url.includes('/report-book/parts/')) return { data: SEED_HTML };
      throw new Error(`unanswered ${url}`);
    });
    const rect = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 0, 100, 100));
    const { user } = renderPage();
    const open = await screen.findByRole('button', { name: 'Open book PDF' });
    await vi.waitFor(() => expect(open).toBeEnabled());
    await user.click(open);
    const frame = await screen.findByTitle('Appraisal Book Preview');
    expect(frame.getAttribute('src')).toContain(
      '/reports/jobs/J9/download/appraisal-book.pdf?inline=true',
    );
    rect.mockRestore();
    const asked = api.get.mock.calls.map(c => c[0] as string);
    expect(asked).not.toContain('/reports/jobs/J9'); // a non-owner would get 404 here
    expect(asked).not.toContain('/reports/jobs'); // and the caller's own job list is not needed
  });

  it('opens a replaced system part as a read-only notice with "restore"', async () => {
    const { user } = renderPage();
    await user.click(
      (await screen.findByText('Location', { selector: 'span.leading-snug' })).closest('button')!,
    );
    const notice = await screen.findByText(/This section uses the appraiser/);
    expect(within(notice).getByText('Location (custom)')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Use system data' }).length).toBeGreaterThan(0);
  });

  it('is read-only once approved: banner, no add / replace / restore, the editor is off', async () => {
    const { user } = renderPage({ status: 'Completed', readOnly: true });
    expect(
      await screen.findByText('Approved: edit through Appraisal Correction.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Go to Appraisal Correction/ })).toHaveAttribute(
      'href',
      '/standalone/appraisal-data-correction/A1',
    );
    expect(screen.getByRole('radio', { name: 'Full' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('button', { name: /Add a section after/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Write my own' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use system data' })).toBeNull();
    // drawn, but off: the book is locked
    expect(screen.getByRole('button', { name: 'Generate book preview' })).toBeDisabled();

    await user.click(
      screen.getByText('Location (custom)', { selector: 'span.leading-snug' }).closest('button')!,
    );
    expect(await screen.findByText('editor readonly:true')).toBeInTheDocument();
    expect(screen.getByText('Approved · locked')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete and use system data' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Section settings' })).toBeDisabled();
    expect(api.put).not.toHaveBeenCalled();
    expect(api.post).not.toHaveBeenCalledWith(
      '/appraisals/A1/report-book/sections',
      expect.anything(),
    );
  });

  it('adds a section where the user pointed: POST at that anchor, then the new row opens', async () => {
    api.post.mockImplementation(async (url: string) =>
      url.endsWith('/sections') ? { data: { id: 'S2' } } : { data: new Blob(['%PDF']) },
    );
    const { user } = renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Add a section after Title deeds' }),
    );
    expect(api.post).toHaveBeenCalledWith(
      '/appraisals/A1/report-book/sections',
      expect.objectContaining({
        title: 'New section',
        anchorPartKey: 'title',
        replacesPartKey: null,
        startNewPage: true,
        orientation: 'Portrait',
      }),
    );
  });

  describe('a section added after a row that already has sections', () => {
    const add = async (user: ReturnType<typeof renderPage>['user']) => {
      api.post.mockResolvedValue({ data: { id: 'S2' } });
      await user.click(
        await screen.findByRole('button', { name: 'Add a section after Title deeds' }),
      );
    };

    it('is created without a sortOrder (the API appends it), then moved: PUT .../sections/order', async () => {
      serveUntitled();
      const { user } = renderPage();
      await add(user);
      await vi.waitFor(() => expect(api.put).toHaveBeenCalled());
      expect(api.post).toHaveBeenCalledWith(
        '/appraisals/A1/report-book/sections',
        expect.objectContaining({ anchorPartKey: 'title' }),
      );
      expect(api.post.mock.calls[0][1]).not.toHaveProperty('sortOrder');
      expect(api.put).toHaveBeenCalledWith('/appraisals/A1/report-book/sections/order', [
        { id: 'S2', anchorPartKey: 'title', sortOrder: 0 },
        { id: 'S7', anchorPartKey: 'title', sortOrder: 1 },
      ]);
    });

    it('says the real reason when the move is refused, else that it was added but not moved', async () => {
      const spy = vi.spyOn(toast, 'error').mockImplementation(() => '');
      api.put.mockRejectedValueOnce(
        Object.assign(new Error('409'), { apiError: { errorCode: 'APPRAISAL_CLOSED' } }),
      );
      serveUntitled();
      const { user } = renderPage();
      await add(user);
      await vi.waitFor(() =>
        expect(spy).toHaveBeenCalledWith(
          'The appraisal is closed: the book can no longer be changed.',
          expect.anything(),
        ),
      );
      spy.mockClear();
      api.put.mockRejectedValueOnce(new Error('network'));
      await user.click(
        await screen.findByRole('button', { name: 'Add a section after Title deeds' }),
      );
      await vi.waitFor(() =>
        expect(spy).toHaveBeenCalledWith(
          'The section was added, but it could not be moved to the spot you chose. Check its position in the outline.',
          expect.anything(),
        ),
      );
      spy.mockRestore();
    });
  });

  describe('"Write my own" starts from what the system prints', () => {
    const CREATED: ReportSection = {
      ...SECTION,
      id: 'S2',
      title: 'My title',
      anchorPartKey: 'intro',
      replacesPartKey: 'intro',
    };
    /** The API as it is before and after the first save: the new section appears in both reads. */
    const serve = (
      opts: { created?: () => boolean; seed404?: boolean; intro?: Partial<OutlineItem> } = {},
    ) =>
      api.get.mockImplementation(async (url: string) => {
        const created = opts.created?.() ?? false;
        if (url.endsWith('/report-book/outline'))
          return {
            data: {
              ...OUTLINE,
              items: [
                ...OUTLINE.items.map(i => (i.key === 'intro' ? { ...i, ...opts.intro } : i)),
                ...(created
                  ? [
                      {
                        key: 'intro',
                        kind: 'custom',
                        sectionId: 'S2',
                        title: 'My title',
                        number: 1,
                        pageLabel: '2',
                        status: 'printed',
                        replaceable: false,
                        insertable: true,
                      },
                    ]
                  : []),
              ],
            },
          };
        if (url.endsWith('/report-book'))
          return {
            data: { reportFormat: 'Short', sections: created ? [SECTION, CREATED] : [SECTION] },
          };
        if (url.includes('/report-book/parts/')) {
          if (opts.seed404 && url.includes('/parts/intro/')) throw { response: { status: 404 } };
          return { data: SEED_HTML };
        }
        return url === '/reports/jobs' ? { data: [] } : { data: { photos: [] } };
      });
    const doc = () => screen.findByTestId('editor-doc');

    it('opens the intro as a draft of the system text: the title, then the seeded text', async () => {
      serve();
      const { user } = renderPage();
      await openIntro(user);
      const text = (await doc()).textContent ?? '';
      expect(text).toContain('Purpose'); // the title line
      expect(text).toContain('Seed text of the part');
      expect(api.get).toHaveBeenCalledWith(
        '/appraisals/A1/report-book/parts/intro/html',
        expect.objectContaining({ params: { seed: true } }),
      );
      // nothing is saved by looking at it
      expect(api.post).not.toHaveBeenCalledWith(
        '/appraisals/A1/report-book/sections',
        expect.anything(),
      );
    });

    it('the intro starts from its title alone when the system has no text for it (404)', async () => {
      serve({ seed404: true });
      const { user } = renderPage();
      await openIntro(user);
      const text = (await doc()).textContent ?? '';
      expect(text).toContain('Purpose');
      expect(text).not.toContain('Seed text of the part');
    });

    it('the first save of the intro posts the replacement and moves to it', async () => {
      let created = false;
      serve({ created: () => created });
      api.post.mockImplementation(async (url: string) => {
        if (url.endsWith('/sections')) {
          created = true;
          return { data: { id: 'S2' } };
        }
        return { data: new Blob(['%PDF']) };
      });
      const { user } = renderPage();
      await openIntro(user);
      await doc();
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled(); // nothing changed yet
      await user.click(screen.getByRole('button', { name: 'type in the editor' }));
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await vi.waitFor(() =>
        expect(api.post).toHaveBeenCalledWith(
          '/appraisals/A1/report-book/sections',
          expect.objectContaining({
            anchorPartKey: 'intro',
            replacesPartKey: 'intro',
            title: 'My title',
          }),
        ),
      );
      // now a saved section: it has its settings, and the page is on it
      expect(await screen.findByRole('button', { name: 'Section settings' })).toBeInTheDocument();
    });

    it('cancelling an unedited draft of a part shows its system section again, and posts nothing', async () => {
      serve();
      const { user } = renderPage();
      await ready();
      await user.click(
        (await screen.findByText('Title deeds', { selector: 'span.leading-snug' })).closest(
          'button',
        )!,
      );
      await user.click((await screen.findAllByRole('button', { name: 'Write my own' })).at(-1)!);
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));
      expect(await screen.findByTitle('This section as printed')).toBeInTheDocument();
      expect(screen.queryByTestId('editor-doc')).toBeNull();
      expect(api.post).not.toHaveBeenCalledWith(
        '/appraisals/A1/report-book/sections',
        expect.anything(),
      );
    });

    it('cancelling an edited intro (after the confirm) starts it over from a fresh seed', async () => {
      serve();
      // jsdom lays nothing out, and Headless UI closes a dialog whose boxes are all 0x0
      const rect = vi
        .spyOn(Element.prototype, 'getBoundingClientRect')
        .mockReturnValue(new DOMRect(0, 0, 100, 100));
      const { user } = renderPage();
      await openIntro(user);
      await doc();
      await user.click(screen.getByRole('button', { name: 'type in the editor' }));
      expect((await screen.findAllByText('unsaved')).length).toBeGreaterThan(0); // the row says it is edited
      api.get.mockClear();
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(await screen.findByText('Discard your edits?')).toBeInTheDocument();
      await user.click(await screen.findByText('Discard'));
      await vi.waitFor(async () =>
        expect((await doc()).textContent).toContain('Seed text of the part'),
      );
      await vi.waitFor(() => expect(screen.queryByText('unsaved')).toBeNull()); // and it is clean again
      // a fresh seed: it was asked for again
      expect(api.get).toHaveBeenCalledWith(
        '/appraisals/A1/report-book/parts/intro/html',
        expect.objectContaining({ params: { seed: true } }),
      );
      rect.mockRestore();
    });

    it('the cover starts without a heading: its seed carries no title line', async () => {
      serve();
      api.get.mockImplementation(async (url: string) =>
        url.endsWith('/report-book/outline')
          ? {
              data: {
                ...OUTLINE,
                items: OUTLINE.items.map(i =>
                  i.key === 'cover' ? { ...i, title: 'Cover page' } : i,
                ),
              },
            }
          : url.endsWith('/report-book')
            ? { data: { reportFormat: 'Short', sections: [SECTION] } }
            : url.includes('/report-book/parts/')
              ? { data: SEED_HTML }
              : url === '/reports/jobs'
                ? { data: [] }
                : { data: { photos: [] } },
      );
      const { user } = renderPage();
      await ready();
      await user.click(
        (await screen.findByText('Cover page', { selector: 'span.leading-snug' })).closest(
          'button',
        )!,
      );
      await user.click((await screen.findAllByRole('button', { name: 'Write my own' })).at(-1)!);
      await vi.waitFor(async () =>
        expect((await doc()).textContent).toContain('Seed text of the part'),
      );
      expect((await doc()).textContent).not.toContain('Cover page');
      // an untitled seed is not an edit: the row is not marked unsaved just for being opened
      expect(screen.queryByText('unsaved')).toBeNull();
    });

    it('after "Use system data" on the intro, the intro is a fresh draft: its title, the seeded text, not edited', async () => {
      let restored = false;
      serve({
        created: () => !restored,
        intro: undefined,
      });
      // while the replacement exists the intro is replaced; once it is deleted it is a plain part again
      api.get.mockImplementation(async (url: string) => {
        if (url.endsWith('/report-book/outline'))
          return {
            data: {
              ...OUTLINE,
              items: [
                ...OUTLINE.items.map(i =>
                  i.key === 'intro' && !restored
                    ? { ...i, status: 'replaced', replacedBySectionId: 'S2' }
                    : i,
                ),
                ...(restored
                  ? []
                  : [
                      {
                        key: 'intro',
                        kind: 'custom',
                        sectionId: 'S2',
                        title: 'My title',
                        number: 1,
                        pageLabel: '2',
                        status: 'printed',
                        replaceable: false,
                        insertable: true,
                      },
                    ]),
              ],
            },
          };
        if (url.endsWith('/report-book'))
          return {
            data: { reportFormat: 'Short', sections: restored ? [SECTION] : [SECTION, CREATED] },
          };
        if (url.includes('/report-book/parts/')) return { data: SEED_HTML };
        return url === '/reports/jobs' ? { data: [] } : { data: { photos: [] } };
      });
      api.del.mockImplementation(async () => {
        restored = true;
        return {};
      });
      const rect = vi
        .spyOn(Element.prototype, 'getBoundingClientRect')
        .mockReturnValue(new DOMRect(0, 0, 100, 100));
      const { user } = renderPage();
      // the intro opens on its replacement; go back to the system data from its System text menu
      await openIntro(user);
      await user.click(await screen.findByRole('button', { name: 'System text' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Go back to the system data' }));
      await screen.findByText(/go back to the system data\? What is typed/);
      api.get.mockClear();
      await user.click(screen.getByText('Confirm'));
      // a fresh draft of the system text: the title line, the seeded body, nothing edited
      await vi.waitFor(async () => {
        const text = (await doc()).textContent ?? '';
        expect(text).toContain('Purpose');
        expect(text).toContain('Seed text of the part');
      });
      expect(screen.queryByText('(untitled section)')).toBeNull();
      expect(screen.queryByText('unsaved')).toBeNull();
      // the seed was asked for again after the delete, not reused from before
      expect(api.get).toHaveBeenCalledWith(
        '/appraisals/A1/report-book/parts/intro/html',
        expect.objectContaining({ params: { seed: true } }),
      );
      rect.mockRestore();
    });

    it('a saved replacement can load the system text again: it asks for the seed of the part it replaces', async () => {
      serve();
      const { user } = renderPage();
      await ready();
      await user.click(
        (await screen.findByText('Location (custom)', { selector: 'span.leading-snug' })).closest(
          'button',
        )!,
      );
      await user.click(await screen.findByRole('button', { name: 'System text' }));
      api.get.mockClear();
      await user.click(await screen.findByRole('menuitem', { name: 'Reload the system text' }));
      await vi.waitFor(() =>
        expect(api.get).toHaveBeenCalledWith(
          '/appraisals/A1/report-book/parts/location/html',
          expect.objectContaining({ params: { seed: true } }),
        ),
      );
    });

    it('opens a replaced intro on its replacement, not on a banner or a form', async () => {
      serve({
        created: () => true,
        intro: { status: 'replaced', replacedBySectionId: 'S2' },
      });
      const { user } = renderPage();
      await openIntro(user);
      expect(await screen.findByRole('button', { name: 'Section settings' })).toBeInTheDocument();
      expect(screen.queryByText(/so the book does not print the system data/)).toBeNull();
    });

    it('a read-only intro that is not replaced shows what it prints, not an editor', async () => {
      serve();
      const { user } = renderPage({ readOnly: true });
      await ready();
      await openIntro(user);
      expect(await screen.findByRole('heading', { name: '1. Purpose' })).toBeInTheDocument();
      expect(screen.queryByTestId('editor-doc')).toBeNull();
    });

    it('"Write my own" on another part opens a draft: the seeded text, and no POST until it is saved', async () => {
      serve();
      const { user } = renderPage();
      await ready();
      await user.click(
        (await screen.findByText('Title deeds', { selector: 'span.leading-snug' })).closest(
          'button',
        )!,
      );
      await user.click((await screen.findAllByRole('button', { name: 'Write my own' })).at(-1)!);
      await vi.waitFor(async () => expect((await doc()).textContent).toContain('Title deeds'));
      expect((await doc()).textContent).toContain('Seed text of the part');
      expect(api.get).toHaveBeenCalledWith(
        '/appraisals/A1/report-book/parts/title/html',
        expect.objectContaining({ params: { seed: true } }),
      );
      expect(api.post).not.toHaveBeenCalledWith(
        '/appraisals/A1/report-book/sections',
        expect.anything(),
      );
    });

    it('keeps an edited draft per part, and marks its row as unsaved', async () => {
      serve();
      const { user } = renderPage();
      await ready();
      const open = async (title: string) =>
        user.click(
          (await screen.findByText(title, { selector: 'span.leading-snug' })).closest('button')!,
        );
      await open('Title deeds');
      await user.click((await screen.findAllByRole('button', { name: 'Write my own' })).at(-1)!);
      await user.click(await screen.findByRole('button', { name: 'type in the editor' }));
      expect(
        within((await screen.findAllByText('unsaved'))[0].closest('button')!).getByText(
          'Title deeds',
        ),
      ).toBeInTheDocument();
      // away and back: the draft is still there, no second fetch of the seed
      await open('Cover');
      await open('Title deeds');
      expect((await doc()).textContent).toContain('My title');
    });
  });

  it('never leaves a hidden (not printed) part selected: it opens on the first shown row', async () => {
    api.get.mockImplementation(async (url: string) =>
      url.endsWith('/report-book/outline')
        ? {
            data: {
              ...OUTLINE,
              items: OUTLINE.items.map(i => (i.key === 'intro' ? { ...i, status: 'skipped' } : i)),
            },
          }
        : url.endsWith('/report-book')
          ? { data: { reportFormat: 'Short', sections: [SECTION] } }
          : url === '/reports/jobs'
            ? { data: [] }
            : url.includes('/report-book/parts/')
              ? { data: SEED_HTML }
              : { data: { photos: [] } },
    );
    renderPage();
    expect(await screen.findByText('Cover', { selector: 'span.leading-snug' })).toBeInTheDocument();
    expect(screen.queryByText('Purpose', { selector: 'span.leading-snug' })).toBeNull();
    expect(screen.queryByText('editor readonly:false')).toBeNull();
  });

  describe('the appendix part', () => {
    const serveAppendix = (extra: Partial<OutlineItem>) => {
      const custom: ReportSection = {
        ...SECTION,
        id: 'S8',
        title: 'Appendix (custom)',
        anchorPartKey: 'appendix',
        replacesPartKey: 'appendix',
      };
      api.get.mockImplementation(async (url: string) =>
        url.endsWith('/report-book/outline')
          ? {
              data: {
                ...OUTLINE,
                items: OUTLINE.items.map(i => (i.key === 'appendix' ? { ...i, ...extra } : i)),
              },
            }
          : url.endsWith('/report-book')
            ? { data: { reportFormat: 'Short', sections: [SECTION, custom] } }
            : url === '/reports/jobs'
              ? { data: [] }
              : url.includes('/report-book/parts/')
                ? { data: SEED_HTML }
                : { data: { photos: [] } },
      );
    };
    const openAppendix = async (user: ReturnType<typeof renderPage>['user']) =>
      user.click(
        (await screen.findByText('Appendix', { selector: 'span.leading-snug' })).closest('button')!,
      );

    it('can be written by hand from its header: a draft from its seed, nothing posted yet', async () => {
      serveAppendix({ replaceable: true });
      const { user } = renderPage();
      await openAppendix(user);
      await user.click(await screen.findByRole('button', { name: 'appendix-replace' }));
      await vi.waitFor(async () =>
        expect((await screen.findByTestId('editor-doc')).textContent).toContain(
          'Seed text of the part',
        ),
      );
      expect(screen.queryByText('appendix-form')).toBeNull();
      expect(api.post).not.toHaveBeenCalledWith(
        '/appraisals/A1/report-book/sections',
        expect.anything(),
      );
    });

    it('the middle pane does not scroll itself: each pane scrolls its own body, under its header', async () => {
      serveAppendix({ status: 'replaced', replacedBySectionId: 'S8', replaceable: true });
      const { user } = renderPage();
      await openAppendix(user);
      const banner = await screen.findByText(/so the book does not print the system data/);
      const pane = banner.closest('section') as HTMLElement;
      expect(pane).not.toHaveClass('overflow-y-auto');
      expect(pane).toHaveClass('overflow-hidden');
      expect(banner.closest('.overflow-y-auto')).not.toContainElement(
        within(pane).getByRole('heading', { name: 'Appendix' }),
      );
    });

    it('an empty appendix (it prints nothing, so the outline calls it skipped) is still listed and opens', async () => {
      serveAppendix({ status: 'skipped', pageLabel: null, replaceable: false });
      const { user } = renderPage();
      await openAppendix(user);
      expect(await screen.findByText('appendix-form')).toBeInTheDocument();
      expect(screen.getByText('No pictures or documents yet')).toBeInTheDocument();
    });

    it('offers no replace when the outline does not allow it', async () => {
      serveAppendix({ replaceable: false });
      const { user } = renderPage();
      await openAppendix(user);
      expect(await screen.findByText('appendix-form')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'appendix-replace' })).toBeNull();
    });

    it('when replaced, shows the banner with restore and none of the appendix groups', async () => {
      serveAppendix({ status: 'replaced', replacedBySectionId: 'S8', replaceable: true });
      const { user } = renderPage();
      await openAppendix(user);
      expect(
        await screen.findByText(/so the book does not print the system data/),
      ).toBeInTheDocument();
      expect(screen.queryByText('appendix-form')).toBeNull();
      const pane = screen
        .getByText(/so the book does not print the system data/)
        .closest('section')!;
      await user.click(within(pane).getByRole('button', { name: 'Use system data' }));
      expect(await screen.findByText(/go back to the system data/)).toBeInTheDocument();
    });
  });

  describe('layout follows the container width', () => {
    const box = vi.hoisted(() => ({ width: 0, observers: new Set<() => void>() }));
    let realObserver: typeof ResizeObserver;
    beforeAll(() => {
      realObserver = global.ResizeObserver;
      global.ResizeObserver = class {
        constructor(cb: () => void) {
          box.observers.add(cb);
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver;
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
        configurable: true,
        get: () => box.width,
      });
      // jsdom lays nothing out, and Headless UI closes a dialog whose boxes are all 0x0
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 100, 100),
      );
    });
    afterAll(() => {
      global.ResizeObserver = realObserver;
      delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
      vi.restoreAllMocks();
    });
    const resizeTo = (width: number) => {
      box.width = width;
      act(() => box.observers.forEach(cb => cb()));
    };
    const outlineToggle = () =>
      screen.queryByRole('button', { name: /^(Collapse|Expand) the outline$/ });

    it('wide: the outline is full and the middle pane has the rest: no right column', async () => {
      box.width = 1400;
      renderPage();
      await ready();
      expect(screen.getByText('Book outline')).toBeInTheDocument();
      expect(outlineToggle()).toHaveAccessibleName('Collapse the outline');
      expect(screen.queryByText('Book preview')).toBeNull();
      expect(document.getElementById('report-book-preview')).toBeNull();
      // two columns: the outline and the pane
      const grid = screen.getByText('Book outline').closest('div.grid') as HTMLElement;
      expect(grid.style.gridTemplateColumns.trim().split(/\s+(?![^(]*\))/)).toHaveLength(2);
    });

    it('wide: the outline toggle makes a rail of numbers whose buttons carry the titles', async () => {
      box.width = 1400;
      const { user } = renderPage();
      await ready();
      await user.click(outlineToggle()!);
      expect(screen.queryByText('Book outline')).toBeNull();
      expect(outlineToggle()).toHaveAccessibleName('Expand the outline');
      expect(outlineToggle()).toHaveAttribute('aria-expanded', 'false');
      const row = screen.getByRole('button', { name: 'Title deeds' });
      expect(row).toHaveAttribute('title', 'Title deeds');
      expect(row).toHaveTextContent('3');
      await user.click(row); // still selects the part
      expect(row).toHaveAttribute('aria-current', 'true');
    });

    it('between 800 and 1100 the outline is still full: the preview column is gone, so there is room', async () => {
      box.width = 1000;
      renderPage();
      await ready();
      expect(screen.getByText('Book outline')).toBeInTheDocument();
      expect(outlineToggle()).toHaveAccessibleName('Collapse the outline');
    });

    it('below 800: the outline is a rail on its own; a manual choice holds until the width crosses again', async () => {
      box.width = 700;
      const { user } = renderPage();
      await ready();
      expect(outlineToggle()).toHaveAccessibleName('Expand the outline');
      await user.click(outlineToggle()!); // the user opens it
      expect(screen.getByText('Book outline')).toBeInTheDocument();
      resizeTo(650); // same side of the threshold: the choice holds
      expect(screen.getByText('Book outline')).toBeInTheDocument();
      resizeTo(1400);
      expect(screen.getByText('Book outline')).toBeInTheDocument();
      resizeTo(700); // crossed twice: automatic again
      expect(outlineToggle()).toHaveAccessibleName('Expand the outline');
    });

    it('below 640: the outline becomes a select above the pane, and picking opens that part', async () => {
      box.width = 600;
      const { user } = renderPage();
      await ready();
      expect(outlineToggle()).toBeNull();
      const select = screen.getByRole('combobox', { name: 'Go to section' });
      expect(
        within(select)
          .getAllByRole('option')
          .map(o => o.textContent),
      ).toEqual([
        'Cover',
        '1. Purpose',
        'Location', // replaced: it stays, for its restore action
        '2. Location (custom)',
        '3. Title deeds',
        'Appendix',
      ]);
      await user.selectOptions(select, 's:title');
      expect(await screen.findByRole('heading', { name: '3. Title deeds' })).toBeInTheDocument();
      // the outline's add point is kept, for the open part
      expect(
        screen.getByRole('button', { name: 'Add a section after Title deeds' }),
      ).toBeInTheDocument();
    });

    it('uses the same label in the stacked select and its add button', async () => {
      serveUntitled();
      box.width = 600;
      const { user } = renderPage();
      const select = await screen.findByRole('combobox', { name: 'Go to section' });
      expect(within(select).getByRole('option', { name: LABEL })).toBeInTheDocument();
      await user.selectOptions(select, 'c:S7');
      api.post.mockResolvedValue({ data: { id: 'S2' } });
      const add = await screen.findByRole('button', { name: `Add a section after ${LABEL}` });
      expect(add).toHaveTextContent('+ Insert page');
      await user.click(add);
      // one plain action: a titled section, as before
      await vi.waitFor(() =>
        expect(api.post).toHaveBeenCalledWith(
          '/appraisals/A1/report-book/sections',
          expect.objectContaining({ title: 'New section', anchorPartKey: 'title' }),
        ),
      );
    });

    it('uses the same label as the rail tooltip', async () => {
      serveUntitled();
      box.width = 700;
      renderPage();
      const rail = await screen.findByRole('button', { name: LABEL });
      expect(rail).toHaveAttribute('title', LABEL);
    });
  });

  describe('the book status line and the system pane lists', () => {
    const serve = (patch: (items: OutlineItem[]) => OutlineItem[], extra = {}) =>
      api.get.mockImplementation(async (url: string) =>
        url.endsWith('/report-book/outline')
          ? { data: { ...OUTLINE, ...extra, items: patch(OUTLINE.items) } }
          : url.endsWith('/report-book')
            ? { data: { reportFormat: 'Short', sections: [SECTION] } }
            : url === '/reports/jobs'
              ? { data: [] }
              : url.includes('/report-book/parts/')
                ? { data: SEED_HTML }
                : { data: { photos: [] } },
      );
    const withTitle = (extra: Partial<OutlineItem>) => (items: OutlineItem[]) =>
      items.map(i => (i.key === 'title' && i.kind === 'system' ? { ...i, ...extra } : i));

    it('counts the pages, the printed sections and the custom ones, from the outline', async () => {
      renderPage();
      await ready();
      // printed: cover, intro, the custom section, title, appendix (the replaced Location is not)
      expect(screen.getByText('34 pages')).toBeInTheDocument();
      expect(screen.getByText('5 sections')).toBeInTheDocument();
      expect(screen.getByText('Own 1')).toBeInTheDocument();
      // no part tracks blanks in this outline: no blanks count
      expect(screen.queryByText(/Blank fields/)).toBeNull();
    });

    it('hides the page count when the pages are stale', async () => {
      serve(items => items, { pagesStale: true });
      renderPage();
      await ready();
      expect(screen.queryByText('34 pages')).toBeNull();
      expect(screen.getByText('5 sections')).toBeInTheDocument();
    });

    it('sums the blank fields; clicking the count opens the first part that has some', async () => {
      serve(withTitle({ blanks: ['Owner', 'Area'] }));
      const { user } = renderPage();
      await ready();
      const count = await screen.findByRole('button', { name: 'Blank fields 2' });
      await user.click(count);
      expect(await screen.findByRole('heading', { name: '3. Title deeds' })).toBeInTheDocument();
      expect(
        screen.getByText('Blank fields 2 · highlighted yellow in the preview'),
      ).toBeInTheDocument();
    });

    it('shows a plain "Blank fields 0" when the parts track blanks and none are blank', async () => {
      serve(withTitle({ blanks: [] }));
      renderPage();
      await ready();
      expect(screen.getByText('Blank fields 0')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Blank fields 0' })).toBeNull();
    });

    it('shows the part itself in the middle pane: its html in a sandboxed sheet, no list of subs', async () => {
      serve(withTitle({ blanks: ['Owner'], pageCount: 1 }));
      const { user } = renderPage();
      await user.click(
        (await screen.findByText('Title deeds', { selector: 'span.leading-snug' })).closest(
          'button',
        )!,
      );
      const frame = await screen.findByTitle('This section as printed');
      expect(frame.getAttribute('sandbox')).not.toContain('allow-scripts');
      expect(api.get).toHaveBeenCalledWith(
        '/appraisals/A1/report-book/parts/title/html',
        expect.anything(),
      );
      expect(
        screen.getByText('Blank fields 1 · highlighted yellow in the preview'),
      ).toBeInTheDocument();
    });
  });

  describe('untitled pages', () => {
    it('labels an untitled page "Inserted page" and the first 30 characters of its text', async () => {
      serveUntitled();
      renderPage();
      const label = await screen.findByText(LABEL, { selector: 'span.leading-snug' });
      expect(label).toHaveClass('italic');
      expect(within(label.closest('button')!).getByText('Own')).toBeInTheDocument();
    });
  });

  describe('row actions: delete a custom section, hide a system one', () => {
    const serveWith = (patch: (items: OutlineItem[]) => OutlineItem[]) =>
      api.get.mockImplementation(async (url: string) =>
        url.endsWith('/report-book/outline')
          ? { data: { ...OUTLINE, items: patch(OUTLINE.items) } }
          : url.endsWith('/report-book')
            ? { data: { reportFormat: 'Short', sections: [SECTION], hiddenPartKeys: [] } }
            : url.includes('/report-book/parts/')
              ? { data: SEED_HTML }
              : url === '/reports/jobs'
                ? { data: [] }
                : { data: { photos: [] } },
      );
    const rowOf = async (title: string) =>
      (await screen.findByText(title, { selector: 'span.leading-snug' })).closest(
        'li',
      ) as HTMLElement;
    // jsdom lays nothing out, and Headless UI closes a dialog whose boxes are all 0x0
    const withLayout = () =>
      vi
        .spyOn(Element.prototype, 'getBoundingClientRect')
        .mockReturnValue(new DOMRect(0, 0, 100, 100));

    it('hides a system part after the confirm: PUT .../parts/{key}/hidden', async () => {
      const rect = withLayout();
      const { user } = renderPage();
      await ready();
      await user.click(
        within(await rowOf('Title deeds')).getByRole('button', {
          name: 'Hide (not printed in the book)',
        }),
      );
      expect(api.put).not.toHaveBeenCalled(); // asked first
      expect(await screen.findByText('Hide this section?')).toBeInTheDocument();
      await user.click(await screen.findByText('Hide'));
      await vi.waitFor(() =>
        expect(api.put).toHaveBeenCalledWith('/appraisals/A1/report-book/parts/title/hidden'),
      );
      rect.mockRestore();
    });

    it('keeps the page up when a refetch of the outline fails after a successful change', async () => {
      const rect = withLayout();
      const { user } = renderPage();
      await ready();
      const served = api.get.getMockImplementation()!;
      api.get.mockImplementation(async (url: string) => {
        if (url.endsWith('/report-book/outline')) throw new Error('refetch failed');
        return served(url);
      });
      await user.click(
        within(await rowOf('Title deeds')).getByRole('button', {
          name: 'Hide (not printed in the book)',
        }),
      );
      await user.click(await screen.findByText('Hide'));
      await vi.waitFor(() => expect(api.put).toHaveBeenCalled());
      await vi.waitFor(() =>
        expect(
          api.get.mock.calls.filter(([url]) => String(url).endsWith('/report-book/outline')).length,
        ).toBeGreaterThan(1),
      );
      expect(screen.queryByText('Could not load the report book')).toBeNull();
      expect(await rowOf('Title deeds')).toBeInTheDocument();
      rect.mockRestore();
    });

    it('the hide confirm says unsaved edits of the part will be discarded', async () => {
      const rect = withLayout();
      const { user } = renderPage();
      await ready();
      await user.click((await rowOf('Title deeds')).querySelector('button')!);
      await user.click((await screen.findAllByRole('button', { name: 'Write my own' })).at(-1)!);
      await user.click(await screen.findByRole('button', { name: 'type in the editor' }));
      await user.click(
        within(await rowOf('Title deeds')).getByRole('button', {
          name: 'Hide (not printed in the book)',
        }),
      );
      expect(
        await screen.findByText(/Your unsaved edits to this part will be discarded/),
      ).toBeInTheDocument();
      rect.mockRestore();
    });

    it('a hidden row is greyed with "Show", which DELETEs the mark at once, no confirm', async () => {
      serveWith(items =>
        items.map(i => (i.key === 'title' ? { ...i, status: 'hidden', number: null } : i)),
      );
      const { user } = renderPage();
      await ready();
      const row = await rowOf('Title deeds');
      expect(within(row).getByText('Title deeds')).toHaveClass('line-through');
      expect(within(row).getByText('Hidden · not printed')).toBeInTheDocument();
      await user.click(within(row).getByRole('button', { name: 'Show' }));
      await vi.waitFor(() =>
        expect(api.del).toHaveBeenCalledWith('/appraisals/A1/report-book/parts/title/hidden'),
      );
    });

    it('selecting a hidden row shows a banner and "Show this section", not the preview', async () => {
      serveWith(items =>
        items.map(i => (i.key === 'title' ? { ...i, status: 'hidden', number: null } : i)),
      );
      const { user } = renderPage();
      await ready();
      await user.click((await rowOf('Title deeds')).querySelector('button')!);
      expect(
        await screen.findByText('This section is hidden, so the book does not print it.'),
      ).toBeInTheDocument();
      expect(screen.queryByTitle('This section as printed')).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Show this section' }));
      await vi.waitFor(() =>
        expect(api.del).toHaveBeenCalledWith('/appraisals/A1/report-book/parts/title/hidden'),
      );
    });

    it('hides from the pane header too (the rail and the stacked layout have no row actions)', async () => {
      const rect = withLayout();
      const { user } = renderPage();
      await ready();
      await user.click((await rowOf('Title deeds')).querySelector('button')!);
      const pane = (await screen.findByTitle('This section as printed')).closest('section')!;
      await user.click(
        within(pane).getByRole('button', { name: 'Hide (not printed in the book)' }),
      );
      expect(await screen.findByText('Hide this section?')).toBeInTheDocument();
      rect.mockRestore();
    });

    it('deletes a custom section from its row, after the confirm, with the same call as before', async () => {
      const rect = withLayout();
      const { user } = renderPage();
      await ready();
      // Location (custom) replaces Location: its delete is "use system data"
      await user.click(
        within(await rowOf('Location (custom)')).getByRole('button', {
          name: 'Delete and use system data',
        }),
      );
      expect(api.del).not.toHaveBeenCalled();
      expect(
        await screen.findByText(/go back to the system data\? What is typed/),
      ).toBeInTheDocument();
      await user.click(screen.getByText('Confirm'));
      await vi.waitFor(() =>
        expect(api.del).toHaveBeenCalledWith('/appraisals/A1/report-book/sections/S1'),
      );
      rect.mockRestore();
    });

    it('read-only: no hide, delete or show anywhere', async () => {
      serveWith(items =>
        items.map(i => (i.key === 'title' ? { ...i, status: 'hidden', number: null } : i)),
      );
      renderPage({ readOnly: true });
      await ready();
      expect(screen.queryByRole('button', { name: /Hide \(not printed|Delete|^Show$/ })).toBeNull();
    });
  });

  describe('pending: the screen answers at once while a request is on its way', () => {
    /** The API, with the new section appearing only once `made()` is true, and the seed held back until released. */
    const hold = () => {
      const state = {
        made: false,
        releaseSeed: () => {},
        releasePost: (() => {}) as (value: unknown) => void,
      };
      api.get.mockImplementation(async (url: string, cfg?: { params?: { seed?: boolean } }) => {
        if (url.endsWith('/report-book/outline'))
          return {
            data: {
              ...OUTLINE,
              items: [
                ...OUTLINE.items,
                ...(state.made
                  ? [
                      {
                        key: 'title',
                        kind: 'custom',
                        sectionId: 'S9',
                        title: 'New section',
                        number: 4,
                        pageLabel: '7',
                        status: 'printed',
                        replaceable: false,
                        insertable: true,
                      },
                    ]
                  : []),
              ],
            },
          };
        if (url.endsWith('/report-book'))
          return { data: { reportFormat: 'Short', sections: [SECTION] } };
        if (url.includes('/report-book/parts/')) {
          if (cfg?.params?.seed)
            await new Promise<void>(res => {
              state.releaseSeed = res;
            });
          return { data: SEED_HTML };
        }
        return url === '/reports/jobs' ? { data: [] } : { data: { photos: [] } };
      });
      api.post.mockImplementation(
        (url: string) =>
          new Promise((resolve, reject) => {
            if (!url.endsWith('/sections')) return resolve({ data: new Blob(['%PDF']) });
            state.releasePost = (v: unknown) => (v instanceof Error ? reject(v) : resolve(v));
          }),
      );
      return state;
    };
    const addAfterTitle = () =>
      screen.findByRole('button', { name: 'Add a section after Title deeds' });

    it('adding: the button disables and spins, a placeholder row is selected, the pane is a skeleton', async () => {
      hold();
      const { user } = renderPage();
      await ready();
      const add = await addAfterTitle();
      await user.click(add);
      expect(add).toBeDisabled();
      expect(add).toHaveAttribute('aria-busy', 'true');
      expect(within(add).getByText('Adding…')).toBeInTheDocument();
      // said by the placeholder row below, not by a pill straddling the row above it and sitting on its chips
      expect(within(add).getByText('Adding…')).toHaveClass('sr-only');
      const row = await screen.findByTestId('pending-row');
      expect(within(row).getByText('New page…')).toBeInTheDocument();
      expect(row.previousElementSibling).toBe(add.closest('li')); // right after the row it was asked on
      expect(screen.getByRole('status', { name: 'Loading the section' })).toBeInTheDocument();
      expect(screen.queryByTitle('This section as printed')).toBeNull(); // the cover's pane is out of the way
    });

    it('a second click while it is on its way does nothing: one POST', async () => {
      hold();
      const { user } = renderPage();
      await ready();
      await user.click(await addAfterTitle());
      await screen.findByTestId('pending-row');
      for (const add of screen.getAllByRole('button', { name: /^Add a section after/ })) {
        expect(add).toBeDisabled();
        await user.click(add);
      }
      const posts = api.post.mock.calls.filter(([u]) => String(u).endsWith('/sections'));
      expect(posts).toHaveLength(1);
    });

    it('on success the placeholder is replaced by the real row, which is open', async () => {
      const state = hold();
      const { user } = renderPage();
      await ready();
      await user.click(await addAfterTitle());
      await screen.findByTestId('pending-row');
      state.made = true;
      await act(async () => state.releasePost({ data: { id: 'S9' } }));
      await vi.waitFor(() => expect(screen.queryByTestId('pending-row')).toBeNull());
      expect(
        (await screen.findByText('New section', { selector: 'span.leading-snug' })).closest(
          'button',
        ),
      ).toBeTruthy();
      expect(screen.queryByRole('status', { name: 'Loading the section' })).toBeNull();
    });

    it('on error the placeholder is removed and the page is where it was', async () => {
      const state = hold();
      const { user } = renderPage();
      await ready();
      await user.click(await addAfterTitle());
      await screen.findByTestId('pending-row');
      await act(async () => state.releasePost(new Error('boom')));
      await vi.waitFor(() => expect(screen.queryByTestId('pending-row')).toBeNull());
      expect(
        screen.getByText('Cover', { selector: 'span.leading-snug' }).closest('button'),
      ).toHaveAttribute('aria-current', 'true');
      expect(await addAfterTitle()).toBeEnabled(); // and adding works again
    });

    it('"Write my own": the button spins and the body is a skeleton until the text has arrived', async () => {
      const state = hold();
      const { user } = renderPage();
      await ready();
      await user.click(
        (await screen.findByText('Title deeds', { selector: 'span.leading-snug' })).closest(
          'button',
        )!,
      );
      const pane = (await screen.findByTitle('This section as printed')).closest('section')!;
      const own = within(pane).getByRole('button', { name: 'Write my own' });
      await user.click(own);
      await vi.waitFor(() => expect(own).toBeDisabled());
      expect(within(pane).getByRole('status', { name: 'Loading the section' })).toBeInTheDocument();
      // the row's own button waits too, and a second click does not ask again
      for (const b of screen.getAllByRole('button', { name: 'Write my own' }))
        expect(b).toBeDisabled();
      const seedCalls = () =>
        api.get.mock.calls.filter(
          ([u, c]) => String(u).includes('/parts/title/') && c?.params?.seed,
        ).length;
      await user.click(own);
      expect(seedCalls()).toBe(1);
      await act(async () => state.releaseSeed());
      expect((await screen.findByTestId('editor-doc')).textContent).toContain(
        'Seed text of the part',
      );
    });

    it('"System text" reload: a skeleton covers the pane while the text is fetched', async () => {
      const state = hold();
      const { user } = renderPage();
      await ready();
      await user.click(
        (await screen.findByText('Location (custom)', { selector: 'span.leading-snug' })).closest(
          'button',
        )!,
      );
      await user.click(await screen.findByRole('button', { name: 'System text' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Reload the system text' }));
      expect(
        await screen.findByRole('status', { name: 'Loading the section' }),
      ).toBeInTheDocument();
      await act(async () => state.releaseSeed());
      await vi.waitFor(() =>
        expect(screen.queryByRole('status', { name: 'Loading the section' })).toBeNull(),
      );
    });
  });
});
