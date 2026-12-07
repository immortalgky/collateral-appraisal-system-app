import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { act, render, screen } from '@/test/test-utils';
import { AppraisalProvider } from '../../context/AppraisalContext';
import type { OutlineItem } from '../../api/reportBook';
import SystemSectionPane from './SystemSectionPane';

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@shared/api/axiosInstance', () => ({ default: { get: api.get } }));

const PART_HTML = '<html><body><p class="bk-blank">-</p><p>Owner Somchai</p></body></html>';
beforeEach(() => {
  api.get.mockReset().mockResolvedValue({ data: PART_HTML });
});

const item = (extra: Partial<OutlineItem> = {}): OutlineItem => ({
  key: 'location',
  kind: 'system',
  title: 'Location',
  number: 2,
  pageLabel: '3–5',
  status: 'printed',
  replaceable: true,
  insertable: true,
  ...extra,
});

const setup = (
  it_: OutlineItem,
  props: {
    readOnly?: boolean;
    format?: 'Full' | 'Short';
  } = {},
) => {
  const onReplace = vi.fn();
  const onRestore = vi.fn();
  const utils = render(
    <AppraisalProvider
      value={{
        appraisal: { appraisalId: 'A1', requestId: 'R1' },
        isLoading: false,
        isError: false,
        error: null,
      }}
    >
      <SystemSectionPane
        item={it_}
        format={props.format ?? 'Full'}
        readOnly={props.readOnly ?? false}
        replacedByTitle="Location (custom)"
        onReplace={onReplace}
        onRestore={onRestore}
      />
    </AppraisalProvider>,
  );
  return { ...utils, onReplace, onRestore };
};

describe('SystemSectionPane', () => {
  it('puts "Write my own" in the header, beside the pages, and it replaces the part', async () => {
    const { user, onReplace } = setup(item());
    expect(screen.getByRole('heading', { name: '2. Location' })).toBeInTheDocument();
    expect(screen.getByText('page 3–5 in the preview')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Write my own' }));
    expect(onReplace).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the outline says it is not replaceable', item({ replaceable: false }), false],
    ['the part is already replaced', item({ status: 'replaced', replaceable: true }), false],
    ['the page is read-only', item(), true],
  ])('has no replace button when %s', (_why, part, readOnly) => {
    setup(part, { readOnly });
    expect(screen.queryByRole('button', { name: 'Write my own' })).toBeNull();
  });

  it('offers replace on the cover and the summary page too (no number in the title)', () => {
    const { unmount } = setup(
      item({ key: 'cover', title: 'Cover', number: null, pageLabel: null }),
    );
    expect(screen.getByRole('heading', { name: 'Cover' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Write my own' })).toBeInTheDocument();
    unmount();
    setup(item({ key: 'summary', title: 'Summary', number: null }));
    expect(screen.getByRole('button', { name: 'Write my own' })).toBeInTheDocument();
  });

  it('says nothing about a checkbox page: the short form prints values as text', () => {
    setup(item(), { format: 'Short' });
    expect(screen.queryByText(/checkbox/i)).toBeNull();
  });

  it('shows the "replaced by" banner with restore for a replaced part, and no pill', async () => {
    const { user, onRestore } = setup(item({ status: 'replaced' }), { format: 'Short' });
    expect(screen.getByText(/so the book does not print the system data/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Use system data' }));
    expect(onRestore).toHaveBeenCalledTimes(1);
  });
});

describe('SystemSectionPane: the live preview of the part', () => {
  const sheet = () => screen.findByTitle('This section as printed');

  it('fetches the part’s own html for the appraisal, the part key and the format', async () => {
    setup(item({ key: 'title' }), { format: 'Short' });
    await sheet();
    expect(api.get).toHaveBeenCalledWith(
      '/appraisals/A1/report-book/parts/title/html',
      expect.objectContaining({ responseType: 'text' }),
    );
  });

  it('shows it in an iframe fed through srcdoc, never from a URL', async () => {
    setup(item());
    const frame = await sheet();
    expect(frame.tagName).toBe('IFRAME');
    expect(frame).toHaveAttribute('srcdoc', PART_HTML);
    expect(frame).not.toHaveAttribute('src');
  });

  it('allows the same origin (to read its height) but never scripts', async () => {
    setup(item());
    const flags = ((await sheet()).getAttribute('sandbox') ?? '').split(/\s+/);
    expect(flags).toContain('allow-same-origin');
    expect(flags).not.toContain('allow-scripts');
  });

  describe('a part that is a page box of its own (the cover) takes the height of its document', () => {
    // what the stubbed document measures, given the frame it sits in
    let height: (frame: HTMLIFrameElement) => number = () => 0;
    const observers: (() => void)[] = [];
    let realObserver: typeof ResizeObserver;
    beforeEach(() => {
      realObserver = global.ResizeObserver;
      global.ResizeObserver = class {
        constructor(cb: () => void) {
          observers.push(cb);
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver;
      Object.defineProperty(HTMLIFrameElement.prototype, 'contentDocument', {
        configurable: true,
        get() {
          const frame = this as HTMLIFrameElement;
          return {
            readyState: 'complete',
            documentElement: {},
            body: {
              get scrollHeight() {
                return height(frame);
              },
            },
          };
        },
      });
    });
    afterEach(() => {
      global.ResizeObserver = realObserver;
      delete (HTMLIFrameElement.prototype as { contentDocument?: unknown }).contentDocument;
      observers.length = 0;
    });

    it('grows to its content, with no inner scrolling and no page-count guess', async () => {
      height = () => 2400;
      setup(item({ key: 'cover', pageCount: 1 }));
      const frame = await sheet();
      expect(frame).toHaveAttribute('scrolling', 'no');
      await vi.waitFor(() => expect(frame).toHaveStyle({ width: '794px', height: '2400px' }));
    });

    it('swaps the skeleton for the sheet once it is laid out, at the same size', async () => {
      height = () => 1500;
      setup(item({ key: 'cover' }));
      const frame = await sheet();
      await vi.waitFor(() =>
        expect(screen.queryByRole('status', { name: 'Loading the preview' })).toBeNull(),
      );
      expect(frame.parentElement).not.toHaveClass('invisible');
      expect(frame.parentElement).toHaveStyle({ transform: 'scale(1)' });
    });

    it('is never shorter than one A4 page', async () => {
      height = () => 300;
      setup(item({ key: 'cover' }));
      await vi.waitFor(async () => expect(await sheet()).toHaveStyle({ height: '1123px' }));
    });

    it('measures again when the document lays out again (late fonts and images)', async () => {
      height = () => 1500;
      setup(item({ key: 'cover' }));
      const frame = await sheet();
      await vi.waitFor(() => expect(frame).toHaveStyle({ height: '1500px' }));
      height = () => 3000;
      act(() => observers.forEach(cb => cb()));
      await vi.waitFor(() => expect(frame).toHaveStyle({ height: '3000px' }));
    });

    it('does not grow without end for a document that sizes itself from the frame (vh, height:100%)', async () => {
      // the content is always 10px taller than the frame it is measured in
      height = frame => parseFloat(frame.style.height) + 10;
      setup(item({ key: 'cover' }));
      const frame = await sheet();
      await vi.waitFor(() => expect(frame).toHaveStyle({ height: '1133px' }));
      for (let i = 0; i < 12; i++) act(() => observers.forEach(cb => cb()));
      // measured in a one-page viewport every time, so it settles at one page and a bit, not 12 more
      expect(frame).toHaveStyle({ height: '1133px' });
    });

    it('stops at 20 pages whatever the document says', async () => {
      height = () => 1_000_000;
      setup(item({ key: 'cover' }));
      await vi.waitFor(async () => expect(await sheet()).toHaveStyle({ height: `${1123 * 20}px` }));
    });
  });

  it('shows a page-shaped skeleton while the html is on its way', async () => {
    setup(item());
    const skeleton = screen.getByRole('status', { name: 'Loading the preview' });
    expect(skeleton).toHaveAttribute('aria-busy', 'true');
    // an A4 sheet at 100%, with a header band and bars of text
    expect(parseFloat(skeleton.style.width)).toBeCloseTo(794, 0);
    expect(parseFloat(skeleton.style.height)).toBeCloseTo(1123, 0);
    expect(skeleton.querySelectorAll('.shimmer').length).toBeGreaterThan(5);
    expect(screen.queryByTitle('This section as printed')).toBeNull();
    // the html is here, but the frame has not been laid out: still the skeleton, the frame out of sight
    const frame = await sheet();
    expect(screen.getByRole('status', { name: 'Loading the preview' })).toBeInTheDocument();
    expect(frame.parentElement).toHaveClass('invisible');
  });

  it('shows an error with a retry that asks again', async () => {
    api.get.mockRejectedValueOnce(new Error('boom'));
    const { user } = setup(item());
    expect(
      await screen.findByText('Could not load the preview of this section'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await sheet();
    expect(
      api.get.mock.calls.filter(([u]) => String(u).endsWith('/parts/location/html')),
    ).toHaveLength(2);
  });

  it('says how many fields are blank, above the sheet; nothing when none are', async () => {
    const { unmount } = setup(item({ blanks: ['Owner', 'Area'] }));
    expect(
      screen.getByText('Blank fields 2 · highlighted yellow in the preview'),
    ).toBeInTheDocument();
    await sheet();
    unmount();
    setup(item({ blanks: [] }));
    expect(screen.queryByText(/Blank fields/)).toBeNull();
    await sheet();
  });

  it('shows the banner and asks for no html when the part is replaced', () => {
    setup(item({ status: 'replaced', blanks: ['Owner'] }));
    expect(screen.getByText(/so the book does not print the system data/)).toBeInTheDocument();
    expect(screen.queryByTitle('This section as printed')).toBeNull();
    expect(screen.queryByText(/Blank fields/)).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('has no source card and no list of what prints: the preview is the content', async () => {
    setup(item({ blanks: [] }));
    await sheet();
    expect(screen.queryByText(/Data comes from/)).toBeNull();
    expect(screen.queryByText('Printed in this section')).toBeNull();
  });

  it('puts the link to the data right after the title, on its line, and keeps the right side for the buttons', async () => {
    setup(item());
    const link = screen.getByRole('link', { name: 'Go to property information →' });
    const heading = screen.getByRole('heading', { name: '2. Location' });
    expect(heading.parentElement).toContainElement(link);
    expect(link.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(link).toHaveClass('text-xs');
    // the buttons are on the other side of the header
    expect(link.parentElement).not.toContainElement(
      screen.getByRole('button', { name: 'Write my own' }),
    );
    await screen.findByTitle('This section as printed');
  });

  it('keeps the link to where the data is edited in the header', async () => {
    setup(item());
    expect(screen.getByRole('link', { name: 'Go to property information →' })).toHaveAttribute(
      'href',
      '/appraisals/A1/property',
    );
    await sheet();
  });

  it('keeps its header outside the scrolling body: the sheet scrolls, the title and buttons stay', async () => {
    setup(item());
    const heading = screen.getByRole('heading', { name: '2. Location' });
    const scroller = (await screen.findByTitle('This section as printed')).closest(
      '.overflow-y-auto',
    );
    expect(scroller).not.toBeNull();
    expect(scroller).not.toContainElement(heading);
    expect(scroller).not.toContainElement(screen.getByRole('button', { name: 'Write my own' }));
    // the header is the one that holds its place if the page itself scrolls (stacked)
    expect(heading.closest('.sticky')).not.toBeNull();
  });

  it('a replaced part keeps its header outside the scrolling body, too', () => {
    setup(item({ status: 'replaced' }));
    const heading = screen.getByRole('heading', { name: 'Location' }); // a replaced part has no number
    const scroller = screen
      .getByText(/so the book does not print the system data/)
      .closest('.overflow-y-auto');
    expect(scroller).not.toContainElement(heading);
  });

  it('has the zoom in its header, before "Write my own"; zoomed past fit the sheet scrolls sideways under it', async () => {
    const { user } = setup(item());
    const frame = await screen.findByTitle('This section as printed');
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
    const own = screen.getByRole('button', { name: 'Write my own' });
    expect(zoomIn.compareDocumentPosition(own) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(zoomIn.closest('.overflow-y-auto')).toBeNull(); // in the header, not in the scrolling body
    // fit is the full page in a layout-less test (100%); one step up is 110%
    await user.click(zoomIn);
    const sheet = frame.parentElement as HTMLElement; // the scaled page
    expect(sheet.style.transform).toBe('scale(1.1)');
    expect(frame).toHaveStyle({ width: '794px' }); // the document is still laid out at the page width
    expect(frame.closest('.overflow-x-auto')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Fit width' }));
    expect(sheet.style.transform).toBe('scale(1)');
  });

  it('has no zoom on a replaced part: there is no sheet to zoom', () => {
    setup(item({ status: 'replaced' }));
    expect(screen.queryByRole('button', { name: 'Zoom in' })).toBeNull();
  });

  it('draws the running header and footer on the page, faint and inert, as the PDF stamps them', async () => {
    api.get.mockImplementation(async (url: string) =>
      url.endsWith('/report-book/values')
        ? { data: [{ key: 'reportNumber', label: 'Report number', value: '69000150' }] }
        : { data: PART_HTML },
    );
    setup(item({ pageLabel: '3–5' }));
    await sheet();
    const bands = await screen.findByTestId('running-bands');
    expect(bands).toHaveClass('pointer-events-none');
    expect(bands).toHaveAttribute('aria-hidden', 'true');
    expect(bands).toHaveTextContent('รายงานเลขที่ : 69000150');
    expect(bands).toHaveTextContent('- 3 -');
  });

  it('draws none on the cover, which is a page of its own', async () => {
    setup(item({ key: 'cover', pageLabel: 'i' }));
    await sheet();
    expect(screen.queryByTestId('running-bands')).toBeNull();
  });

  it('draws no page number when the part’s page is not known yet', async () => {
    setup(item({ pageLabel: undefined }));
    await sheet();
    expect(await screen.findByTestId('running-bands')).not.toHaveTextContent(/- \d+ -/);
  });

  it('prints the book’s own labels in the footer: the first page of the part, then on; roman for front matter', async () => {
    const first = setup(item({ pageLabel: '5–7' }));
    expect(await screen.findByTestId('running-bands')).toHaveTextContent('- 5 -'); // not the PDF's physical page
    first.unmount();
    setup(item({ key: 'summary', title: 'Summary', number: null, pageLabel: 'II' }));
    expect(await screen.findByTestId('running-bands')).toHaveTextContent('- II -');
  });
});
