import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { fireEvent, render, screen, waitFor, act } from '@/test/test-utils';
import type { GalleryImage } from '../../types/gallery';
import type { Editor } from '@tiptap/core';
import SectionEditor from './SectionEditor';
import { type DocNode, emptyDoc, ensureTitle, sanitizeDoc, titleOf } from './sectionDoc';

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@shared/api/axiosInstance', () => ({ default: { get: api.get } }));

const PHOTO = '0b8f6b2e-5d3a-4c1e-9a77-3f2b1c0d9e8f';
const photos = [
  {
    id: PHOTO,
    caption: 'Front',
    thumbnailSrc: 'http://x/t.jpg',
    src: 'http://x/f.jpg',
    alt: 'Front',
    photoNumber: 1,
  },
] as unknown as GalleryImage[];

// jsdom has no layout; ProseMirror asks for rects when it scrolls the caret into view.
beforeAll(() => {
  const empty = () => ({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
  });
  Range.prototype.getBoundingClientRect = empty;
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Element.prototype.scrollIntoView = () => {};
});

beforeEach(() => {
  api.get.mockReset().mockResolvedValue({
    data: [
      { key: 'customerName', label: 'Customer name', value: 'Somchai <b>Jaidee</b>' },
      { key: 'titleNumbers', label: 'Title numbers', value: '12345, 12346' },
      { key: 'empty', label: 'Empty one', value: '' },
    ],
  });
});

const WHITELIST = new Set([
  'doc',
  'paragraph',
  'heading',
  'text',
  'hardBreak',
  'bulletList',
  'orderedList',
  'listItem',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
  'pageBreak',
  'imageRow',
  'galleryImage',
]);
const types = (n: DocNode): string[] => [n.type, ...(n.content ?? []).flatMap(types)];

const setup = (
  props: {
    readOnly?: boolean;
    initialDoc?: DocNode;
    photos?: GalleryImage[];
    number?: string;
    titleMissing?: boolean;
    orientation?: 'Portrait' | 'Landscape';
    runningBands?: boolean;
  } = {},
) => {
  const onChange = vi.fn();
  let current: Editor | null = null;
  const utils = render(
    <SectionEditor
      appraisalId="A1"
      // the pane gives the editor a doc that already starts with the title line
      initialDoc={ensureTitle(props.initialDoc ?? emptyDoc(), 'Title')}
      number={props.number}
      orientation={props.orientation}
      runningBands={props.runningBands}
      titleMissing={props.titleMissing}
      onChange={onChange}
      onEditor={e => (current = e)}
      readOnly={props.readOnly ?? false}
      photos={props.photos ?? photos}
    />,
  );
  const lastDoc = (): DocNode => onChange.mock.calls[onChange.mock.calls.length - 1][0];
  return { ...utils, onChange, lastDoc, editor: () => current! };
};

/** Focus without a click: user-event puts a click's caret at the END of the text, and when the editor reads it is timing. */
const focusEditor = () =>
  act(() => {
    screen.getByRole('textbox').focus();
  });

/** The caret starts in the title line, where formatting is off: Enter takes it to the body. */
const toBody = async (user: ReturnType<typeof render>['user']) => {
  focusEditor();
  await user.keyboard('{Enter}');
};

describe('SectionEditor', () => {
  it('inserts the CURRENT system value as plain text, never as HTML', async () => {
    const { user, lastDoc } = setup();
    await user.click(screen.getByRole('button', { name: '{ } System value' }));
    await user.click(await screen.findByRole('button', { name: /Customer name/ }));
    await waitFor(() => expect(lastDoc()).toBeDefined());
    const doc = lastDoc();
    expect(JSON.stringify(doc)).toContain('Somchai <b>Jaidee</b>');
    // the markup in the value stayed text: there is no bold mark and no element
    expect(JSON.stringify(doc)).not.toContain('"bold"');
    expect(api.get).toHaveBeenCalledWith('/appraisals/A1/report-book/values');
  });

  it('lists a value with no data as unavailable', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: '{ } System value' }));
    expect(await screen.findByRole('button', { name: /Empty one/ })).toBeDisabled();
  });

  it('emits only whitelisted nodes, from every toolbar action', async () => {
    const { user, lastDoc, editor } = setup();
    await toBody(user);
    const click = (name: string | RegExp) => user.click(screen.getByRole('button', { name }));
    await click('Paragraph style');
    await user.click(screen.getByRole('menuitemradio', { name: 'Heading 1' }));
    await click('Bold');
    await click('Underline');
    await click('Center');
    await click('Font size');
    await user.click(screen.getByRole('menuitemradio', { name: '18' }));
    await click('Text color');
    await user.click(screen.getByRole('menuitemradio', { name: 'Red' }));
    await click('Page break');
    await user.click(screen.getByRole('menuitem', { name: 'New page · landscape' }));
    act(() => {
      editor().commands.focus('end'); // below the break: the break is not a place for a table
    });
    await click('Table');
    await click('Bullets');
    await waitFor(() => expect(lastDoc()).toBeDefined());
    const used = types(lastDoc());
    expect(used.filter(t => !WHITELIST.has(t))).toEqual([]);
    expect(used).toEqual(expect.arrayContaining(['table', 'pageBreak']));
    expect(lastDoc()).toEqual(sanitizeDoc(lastDoc())); // already clean: nothing left for the API to reject
  });

  it('the page break menu inserts a plain break, or one that turns the paper, with exactly the contract\u2019s attrs', async () => {
    const { user, lastDoc, editor } = setup();
    await toBody(user);
    for (const item of ['New page', 'New page · landscape', 'New page · portrait']) {
      await user.click(screen.getByRole('button', { name: 'Page break' }));
      await user.click(screen.getByRole('menuitem', { name: item }));
      await waitFor(() => expect(lastDoc()).toBeDefined());
      act(() => {
        editor().commands.focus('end'); // below the break just made, not on it
      });
    }
    const breaks = lastDoc().content!.filter(n => n.type === 'pageBreak');
    // a plain break carries no attrs at all (not null); the other two name the paper
    expect(breaks).toEqual([
      { type: 'pageBreak' },
      { type: 'pageBreak', attrs: { orientation: 'landscape' } },
      { type: 'pageBreak', attrs: { orientation: 'portrait' } },
    ]);
    // and the rules say what they do
    const lines = [...document.querySelectorAll('.rb-page-break')].map(e =>
      e.getAttribute('data-label'),
    );
    expect(lines).toEqual([
      '— page break —',
      '— new page (landscape) —',
      '— new page (portrait) —',
    ]);
    expect(lastDoc()).toEqual(sanitizeDoc(lastDoc()));
  });

  it('the table toolbar has a compact toggle that sets and clears the attribute', async () => {
    const { user, lastDoc, editor } = setup();
    await toBody(user);
    await user.click(screen.getByRole('button', { name: 'Table' }));
    const toggle = () => screen.getByRole('button', { name: 'Compact table' });
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle());
    await waitFor(() =>
      expect(lastDoc().content!.find(n => n.type === 'table')!.attrs).toMatchObject({
        compact: true,
      }),
    );
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    expect(editor().view.dom.querySelector('.rb-compact')).not.toBeNull();
    await user.click(toggle());
    await waitFor(() =>
      expect(lastDoc().content!.find(n => n.type === 'table')!.attrs).toBeUndefined(),
    );
  });

  it('inserts the picked gallery photos as one image row with the chosen columns', async () => {
    const { user, lastDoc } = setup();
    await toBody(user);
    await user.click(screen.getByRole('button', { name: 'Gallery photos' }));
    await user.click(await screen.findByRole('button', { name: /Front/ }));
    await user.click(screen.getByRole('radio', { name: '3 per row' }));
    await user.click(screen.getByRole('button', { name: 'Insert 1 photos' }));
    await waitFor(() => expect(lastDoc()).toBeDefined());
    const row = lastDoc().content?.find(n => n.type === 'imageRow');
    expect(row).toMatchObject({
      attrs: { columns: 3 },
      content: [{ type: 'galleryImage', attrs: { photoId: PHOTO, caption: 'Front' } }],
    });
  });

  it('inserts the picked photos into a table cell as single pictures, one under another (not a row), after the paragraph that holds the caret', async () => {
    const {
      user,
      lastDoc,
      editor: ed,
    } = setup({
      initialDoc: {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'T' }] },
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  {
                    type: 'tableCell',
                    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'cell' }] }],
                  },
                  {
                    type: 'tableCell',
                    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'next' }] }],
                  },
                ],
              },
            ],
          },
        ],
      },
    });
    focusEditor();
    let pos = -1;
    ed().state.doc.descendants((n, p) => {
      if (pos < 0 && n.isText && n.text === 'cell') pos = p + n.nodeSize;
    });
    act(() => {
      ed().commands.setTextSelection(pos);
    });
    await user.click(screen.getByRole('button', { name: 'Gallery photos' }));
    await user.click(await screen.findByRole('button', { name: /Front/ }));
    await user.click(screen.getByRole('button', { name: 'Insert 1 photos' }));
    await waitFor(() => expect(lastDoc()).toBeDefined());
    const table = lastDoc().content!.find(n => n.type === 'table')!;
    const cell = table.content![0].content![0];
    expect(cell.content!.map(n => n.type)).toEqual(['paragraph', 'galleryImage']);
    expect(cell.content![1]).toMatchObject({ attrs: { photoId: PHOTO, caption: 'Front' } });
    expect(table.content![0].content![1].content!.map(n => n.type)).toEqual(['paragraph']); // the other cell is as it was
    expect(JSON.stringify(lastDoc())).not.toContain('imageRow');
    expect(lastDoc()).toEqual(sanitizeDoc(lastDoc()));
  });

  it('puts the photo\u2019s own caption on the image, and nothing when the caption is a file name', async () => {
    const { user, lastDoc } = setup({
      photos: [
        {
          ...photos[0],
          caption: 'Bangkok Night Aerial View.png',
          fileName: 'Bangkok Night Aerial View.png',
        },
      ] as GalleryImage[],
    });
    await toBody(user);
    await user.click(screen.getByRole('button', { name: 'Gallery photos' }));
    await user.click(await screen.findByRole('button', { name: /Bangkok Night/ }));
    await user.click(screen.getByRole('button', { name: 'Insert 1 photos' }));
    await waitFor(() => expect(lastDoc()).toBeDefined());
    const image = lastDoc().content?.find(n => n.type === 'imageRow')?.content?.[0];
    expect(image?.attrs).toEqual({ photoId: PHOTO, caption: '' });
  });

  it('is read-only after approval: the toolbar is off and nothing can be inserted', async () => {
    const { user, onChange } = setup({ readOnly: true });
    for (const name of [
      'Paragraph style',
      'Undo',
      'Center',
      'Font size',
      'Text color',
      'Bold',
      'Table',
      'Page break',
      'Gallery photos',
      '{ } System value',
    ]) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
    await user.click(screen.getByRole('button', { name: 'Table' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox')).toHaveAttribute('contenteditable', 'false');
  });

  it('keeps what the toolbar sets on the paragraph, as contract values only', async () => {
    const { user, lastDoc } = setup();
    await toBody(user);
    await user.click(screen.getByRole('button', { name: 'Center' }));
    await user.click(screen.getByRole('button', { name: 'Font size' }));
    await user.click(screen.getByRole('menuitemradio', { name: '28' }));
    await user.click(screen.getByRole('button', { name: 'Text color' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Dark blue' }));
    await waitFor(() => expect(lastDoc().content?.[1].attrs).toEqual({ textAlign: 'center' }));
    // the toolbar says what is set: the size number and the pressed alignment
    expect(screen.getByRole('button', { name: 'Font size' })).toHaveTextContent('28');
    expect(screen.getByRole('button', { name: 'Center' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Align left' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('shows undo and redo state, and undoes', async () => {
    const { user, lastDoc } = setup();
    await toBody(user);
    const undo = screen.getByRole('button', { name: 'Undo' });
    const redo = screen.getByRole('button', { name: 'Redo' });
    expect(undo).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Center' }));
    await waitFor(() => expect(undo).toBeEnabled());
    expect(lastDoc().content?.[1].attrs).toEqual({ textAlign: 'center' });
    await user.click(undo);
    await waitFor(() => expect(redo).toBeEnabled());
    expect(lastDoc().content?.[1].attrs).toBeUndefined();
  });

  it('shows the table tools only inside a table, and they change the table', async () => {
    const { user, lastDoc } = setup();
    await toBody(user);
    expect(screen.queryByRole('toolbar', { name: 'Table tools' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Table' }));
    const tools = await screen.findByRole('toolbar', { name: 'Table tools' });
    expect(tools).toBeInTheDocument();
    const rowsNow = () => lastDoc().content?.find(n => n.type === 'table')?.content?.length;

    await user.click(screen.getByRole('button', { name: 'Row' }));
    await user.click(screen.getByRole('menuitem', { name: 'Insert row below' }));
    await waitFor(() => expect(rowsNow()).toBe(4));

    await user.click(screen.getByRole('button', { name: 'Column' }));
    await user.click(screen.getByRole('menuitem', { name: 'Insert column right' }));
    const cols = () =>
      lastDoc().content?.find(n => n.type === 'table')?.content?.[0].content?.length;
    await waitFor(() => expect(cols()).toBe(3));

    // borders: on to begin with; the toggle takes them off, and back
    const borders = screen.getByRole('button', { name: 'Table borders' });
    expect(borders).toHaveAttribute('aria-pressed', 'true');
    await user.click(borders);
    const tableAttrs = () => lastDoc().content?.find(n => n.type === 'table')?.attrs;
    await waitFor(() => expect(tableAttrs()).toEqual({ borderless: true }));
    expect(screen.getByRole('button', { name: 'Table borders' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await user.click(screen.getByRole('button', { name: 'Table borders' }));
    await waitFor(() => expect(tableAttrs()).toBeUndefined());

    // one cell is selected: nothing to merge or split
    await user.click(screen.getByRole('button', { name: 'Cell' }));
    expect(screen.getByRole('menuitem', { name: 'Merge cells' })).toBeDisabled();
    expect(screen.getByRole('menuitem', { name: 'Split cell' })).toBeDisabled();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Row' }));
    const header = screen.getByRole('menuitemradio', { name: 'Header row' });
    expect(header).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Delete table' }));
    await waitFor(() => expect(lastDoc().content?.some(n => n.type === 'table')).toBe(false));
    expect(screen.queryByRole('toolbar', { name: 'Table tools' })).not.toBeInTheDocument();
  });

  it('keeps Tab inside the editor, and Esc lets go so Tab can leave', async () => {
    const { user, lastDoc } = setup();
    const box = screen.getByRole('textbox');
    // the hint is the editor's description
    expect(box).toHaveAccessibleDescription('Press Esc, then Tab, to leave the editor');
    await toBody(user);
    expect(box).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(box).toHaveFocus(); // Tab did not move focus away
    await waitFor(() => expect(lastDoc().content?.[1].attrs).toEqual({ indent: 1 }));
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(box).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(box).not.toHaveFocus();
    // focus waits on the hint, after the editor: the next Tab goes on from there
    expect(screen.getByText('Press Esc, then Tab, to leave the editor')).toHaveFocus();
  });

  it('shows the font size as a number, the body size 10.5 as the default', async () => {
    const { user } = setup();
    await toBody(user);
    const trigger = screen.getByRole('button', { name: 'Font size' });
    expect(trigger).toHaveTextContent('10.5');
    await user.click(trigger);
    const sizes = screen.getAllByRole('menuitemradio').map(i => i.textContent);
    expect(sizes).toEqual([
      '6',
      '6.5',
      '7',
      '7.5',
      '8',
      '9',
      '10',
      '10.5 (default)',
      '11',
      '12',
      '14',
      '16',
      '18',
      '20',
      '22',
      '24',
      '26',
      '28',
      '36',
    ]);
    expect(screen.getByRole('menuitemradio', { name: '10.5 (default)' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('has Word’s colour picker: automatic, 10 theme columns of 6, 10 standard colours, more colours', async () => {
    const { user } = setup();
    await toBody(user);
    await user.click(screen.getByRole('button', { name: 'Text color' }));
    expect(screen.getByRole('menuitem', { name: 'Automatic' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'More colors…' })).toBeInTheDocument();
    const swatches = screen.getAllByRole('menuitemradio');
    expect(swatches).toHaveLength(60 + 10); // the theme grid, the standard colours; none used yet
    expect(swatches.every(b => b.getAttribute('aria-label') && b.getAttribute('title'))).toBe(true);
    // a theme variation is named after its column and its shade
    expect(screen.getByRole('menuitemradio', { name: 'Blue, 80% lighter' })).toHaveStyle({
      backgroundColor: '#deebf7',
    });
    expect(screen.getByRole('menuitemradio', { name: 'White, 5% darker' })).toBeInTheDocument();
    // a standard colour is applied, and marked as the current one
    await user.click(screen.getByRole('menuitemradio', { name: 'Dark red' }));
    await user.click(screen.getByRole('button', { name: 'Text color' }));
    expect(screen.getByRole('menuitemradio', { name: 'Dark red' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('menuitemradio', { name: 'Red' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('adds a colour from the browser’s own picker, applies it, and remembers it for next time', async () => {
    localStorage.removeItem('cas.reportBook.recentColors');
    const { user, unmount } = setup();
    await toBody(user);
    fireEvent.change(screen.getByLabelText('More colors…'), { target: { value: '#12ABEF' } });
    expect(JSON.parse(localStorage.getItem('cas.reportBook.recentColors')!)).toEqual(['#12abef']);
    // the trigger's underline shows the colour in use
    await user.click(screen.getByRole('button', { name: 'Text color' }));
    const recent = screen.getByRole('menuitemradio', { name: '#12abef' });
    expect(recent).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{Escape}');
    // the list keeps the last 8, newest first, with no repeats
    for (const c of [
      '#000001',
      '#000002',
      '#000003',
      '#000004',
      '#000005',
      '#000006',
      '#000007',
      '#000008',
      '#12abef',
    ]) {
      fireEvent.change(screen.getByLabelText('More colors…'), { target: { value: c } });
    }
    expect(JSON.parse(localStorage.getItem('cas.reportBook.recentColors')!)).toEqual([
      '#12abef',
      '#000008',
      '#000007',
      '#000006',
      '#000005',
      '#000004',
      '#000003',
      '#000002',
    ]);
    unmount();
    // a new editor reads it back
    setup();
    await user.click(screen.getByRole('button', { name: 'Text color' }));
    expect(screen.getAllByRole('menuitemradio', { name: /^#/ })).toHaveLength(8);
  });

  it('survives a storage that is blocked', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { user } = setup();
    await toBody(user);
    fireEvent.change(screen.getByLabelText('More colors…'), { target: { value: '#aa00bb' } });
    await user.click(screen.getByRole('button', { name: 'Text color' }));
    // the colour is still applied and listed for this session, only not stored
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(71);
    get.mockRestore();
    set.mockRestore();
  });

  it('starts on the title line, which takes plain text only: formatting and inserts are off there', async () => {
    const { user, lastDoc } = setup({ number: '5.' });
    focusEditor();
    for (const name of [
      'Bold',
      'Center',
      'Font size',
      'Text color',
      'Table',
      'Page break',
      'Bullets',
    ]) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
    expect(screen.getByRole('button', { name: 'Paragraph style' })).toHaveTextContent(
      'Section title',
    );
    // typing in it reaches the save payload as the first node
    // jsdom cannot type into a contenteditable; a paste goes through the editor's own input path
    fireEvent.paste(screen.getByRole('textbox'), {
      clipboardData: {
        getData: (type: string) => (type === 'text/plain' ? ' more' : ''),
        types: ['text/plain'],
      },
    });
    await waitFor(() =>
      expect(lastDoc().content?.[0]).toMatchObject({ type: 'heading', attrs: { level: 1 } }),
    );
    expect(titleOf(lastDoc())).toBe(' moreTitle'.trim());
    // Enter leaves it for the body, where the tools work
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'Bold' })).toBeEnabled();
    expect(document.querySelector('h1.rb-title')).toHaveAttribute('data-number', '5.');
  });

  it('says so under the toolbar when the title is empty', () => {
    setup({ titleMissing: true });
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a section title before saving');
  });

  it('keeps the Esc hint for screen readers only', () => {
    setup();
    const hint = screen.getByText('Press Esc, then Tab, to leave the editor');
    expect(hint).toHaveClass('sr-only');
    expect(screen.queryByText(/Photos come from this appraisal/)).not.toBeInTheDocument();
  });
});

describe('the page view', () => {
  const sheet = () => screen.getByTestId('page-sheet');
  const para = (text: string): DocNode => ({
    type: 'paragraph',
    content: [{ type: 'text', text }],
  });
  const docOf = (...content: DocNode[]): DocNode => ({ type: 'doc', content });

  // jsdom has no layout: every block of the editor is given a height, stacked one under the other
  const realRect = Element.prototype.getBoundingClientRect;
  const stack = (height: number) => {
    Element.prototype.getBoundingClientRect = function () {
      const parent = this.parentElement;
      const base = { x: 0, left: 0, right: 0, width: 0, toJSON: () => ({}) };
      if (parent?.classList.contains('ProseMirror')) {
        const top = Array.from(parent.children).indexOf(this) * height;
        return { ...base, y: top, top, bottom: top + height, height } as DOMRect;
      }
      return { ...base, y: 0, top: 0, bottom: 0, height: 0 } as DOMRect;
    };
  };
  afterEach(() => {
    Element.prototype.getBoundingClientRect = realRect;
  });

  it('is an A4 sheet: portrait 210mm wide, landscape 297mm, following the section’s paper', () => {
    const { unmount } = setup();
    expect(sheet()).toHaveAttribute('data-orientation', 'Portrait');
    expect(parseFloat(sheet().style.width)).toBeCloseTo(793.7, 0);
    unmount();
    setup({ orientation: 'Landscape' });
    expect(sheet()).toHaveAttribute('data-orientation', 'Landscape');
    expect(parseFloat(sheet().style.width)).toBeCloseTo(1122.5, 0);
    // the book's margins: 15mm at the sides and 24mm above, 10mm at the sides on a landscape page
    expect(parseFloat(sheet().style.paddingTop)).toBeCloseTo(90.7, 0);
    expect(parseFloat(sheet().style.paddingLeft)).toBeCloseTo(37.8, 0);
  });

  it('draws the running header and footer of each page, unless told not to', () => {
    const { unmount } = setup();
    expect(screen.getAllByTestId('running-bands')[0]).toBeInTheDocument();
    unmount();
    setup({ runningBands: false });
    expect(screen.queryByTestId('running-bands')).toBeNull();
  });

  it('is one page with no gap while the text is short', () => {
    stack(100);
    setup({ initialDoc: docOf(para('a'), para('b')) });
    expect(sheet()).toHaveAttribute('data-pages', '1');
    expect(screen.queryByTestId('page-gap')).toBeNull();
  });

  it('draws a gap, named by the next page, once the text runs past the page', async () => {
    stack(300); // the title and seven paragraphs: 2400 px, a page holds three blocks
    setup({
      initialDoc: docOf(
        para('a'),
        para('b'),
        para('c'),
        para('d'),
        para('e'),
        para('f'),
        para('g'),
      ),
    });
    await waitFor(() => expect(sheet()).toHaveAttribute('data-pages', '3'));
    const gaps = screen.getAllByTestId('page-gap');
    expect(gaps.map(g => g.textContent)).toEqual(['Page 2', 'Page 3']);
  });

  it('a page break starts a new page, however little came before it', async () => {
    stack(50);
    setup({
      initialDoc: docOf(para('a'), { type: 'pageBreak' }, para('b')),
    });
    await waitFor(() => expect(sheet()).toHaveAttribute('data-pages', '2'));
    expect(screen.getAllByTestId('page-gap')).toHaveLength(1);
  });

  it('the toolbar still works on the sheet, and sits above it', async () => {
    const { user, lastDoc } = setup();
    await toBody(user);
    await user.click(screen.getByRole('button', { name: 'Center' }));
    await waitFor(() => expect(lastDoc().content?.[1].attrs).toEqual({ textAlign: 'center' }));
    const toolbar = screen.getByRole('toolbar', { name: 'Content tools' });
    expect(
      toolbar.compareDocumentPosition(sheet()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(sheet().contains(toolbar)).toBe(false); // it is not part of the scrolled page
  });
});

describe('the short-form tools', () => {
  it('inserts a checkbox, and a blank dotted line, from the Insert row', async () => {
    const { user, lastDoc } = setup();
    await toBody(user);
    await user.click(screen.getByRole('button', { name: 'Checkbox ☐' }));
    await user.click(screen.getByRole('button', { name: 'Blank dotted line' }));
    await waitFor(() => expect(JSON.stringify(lastDoc())).toContain('"checkbox"'));
    const para = lastDoc().content?.[1];
    expect(para?.content?.[0]).toEqual({ type: 'checkbox', attrs: { checked: false } });
    expect(para?.content?.[1]).toEqual({
      type: 'text',
      text: '\u00a0'.repeat(20),
      marks: [{ type: 'dotted' }],
    });
    expect(lastDoc()).toEqual(sanitizeDoc(lastDoc()));
  });

  it('the dotted underline button toggles, and shows when it is on', async () => {
    const { user } = setup();
    await toBody(user);
    const button = screen.getByRole('button', { name: 'Dotted underline' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await user.click(button);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Dotted underline' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Dotted underline' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Dotted underline' })).toHaveAttribute(
        'aria-pressed',
        'false',
      ),
    );
  });

  it('"Grey bar heading" is a style of the dropdown: it makes a bar, and Heading 2 takes it away', async () => {
    const { user, lastDoc } = setup();
    await toBody(user);
    await user.click(screen.getByRole('button', { name: 'Paragraph style' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Grey bar heading' }));
    await waitFor(() =>
      expect(lastDoc().content?.[1]).toMatchObject({
        type: 'heading',
        attrs: { level: 2, bar: true },
      }),
    );
    expect(screen.getByRole('button', { name: 'Paragraph style' })).toHaveTextContent(
      'Grey bar heading',
    );
    await user.click(screen.getByRole('button', { name: 'Paragraph style' }));
    expect(screen.getByRole('menuitemradio', { name: 'Grey bar heading' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('menuitemradio', { name: 'Heading 2' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await user.click(screen.getByRole('menuitemradio', { name: 'Heading 2' }));
    await waitFor(() => expect(lastDoc().content?.[1].attrs).toEqual({ level: 2 }));
    expect(document.querySelector('[data-bar]')).toBeNull();
  });

  it('the short-form tools are off on the title line, as the other inserts are', async () => {
    setup();
    focusEditor();
    for (const name of ['Checkbox ☐', 'Blank dotted line', 'Dotted underline']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  });

  it('the blank line renders as an element with the dotted class and 20 no-break spaces; selected text shows it too', async () => {
    const { user } = setup({
      initialDoc: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Name ' }] }],
      },
    });
    await toBody(user);
    await user.click(screen.getByRole('button', { name: 'Blank dotted line' }));
    await waitFor(() => expect(document.querySelector('.rb-dotted')).not.toBeNull());
    const blank = document.querySelector('.rb-dotted') as HTMLElement;
    expect(blank.textContent).toBe('\u00a0'.repeat(20)); // non-empty: it has width
    expect(blank.getAttribute('data-dotted')).toBe('true');
    expect(blank.tagName).toBe('SPAN');
    // a mark on some text draws the same
    await user.click(screen.getByRole('button', { name: 'Dotted underline' }));
    expect(document.querySelectorAll('.rb-dotted').length).toBeGreaterThanOrEqual(1);
  });

  it('turns off headings, table and page break in a cell or a list item, and photos in a list item (a cell takes them), with the reason', async () => {
    const { user, editor: ed } = setup({
      initialDoc: {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'T' }] },
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  {
                    type: 'tableCell',
                    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'cell' }] }],
                  },
                ],
              },
            ],
          },
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'item' }] }],
              },
            ],
          },
          { type: 'paragraph', content: [{ type: 'text', text: 'plain' }] },
        ],
      },
    });
    const at = (needle: string) => {
      focusEditor();
      const editor = ed();
      let pos = -1;
      editor.state.doc.descendants((n, p) => {
        if (pos < 0 && n.isText && n.text === needle) pos = p + n.nodeSize;
      });
      act(() => {
        editor.commands.setTextSelection(pos);
      });
    };
    const off = () => ({
      table: screen.getByRole('button', { name: 'Table' }).hasAttribute('disabled'),
      pageBreak: screen.getByRole('button', { name: 'Page break' }).hasAttribute('disabled'),
      gallery: screen.getByRole('button', { name: 'Gallery photos' }).hasAttribute('disabled'),
    });
    at('plain');
    expect(off()).toEqual({ table: false, pageBreak: false, gallery: false });
    for (const [where, gallery] of [
      ['cell', false], // a picture can go in a cell
      ['item', true],
    ] as const) {
      at(where);
      await waitFor(() => expect(off()).toEqual({ table: true, pageBreak: true, gallery }));
      if (gallery)
        expect(
          screen.getByRole('button', { name: 'Gallery photos' }).closest('[title]'),
        ).toHaveAttribute('title', "Pictures can't be inserted in a list");
      await user.click(screen.getByRole('button', { name: 'Paragraph style' }));
      expect(screen.getByRole('menuitemradio', { name: 'Heading 1' })).toBeDisabled();
      expect(screen.getByRole('menuitemradio', { name: 'Heading 2' })).toBeDisabled();
      expect(screen.getByRole('menuitemradio', { name: 'Paragraph' })).toBeEnabled();
      await user.keyboard('{Escape}');
    }
    at('plain');
    await waitFor(() => expect(off().gallery).toBe(false));
  });

  describe('zoom', () => {
    beforeEach(() => localStorage.removeItem('cas.sheetZoom'));
    const sheet = () => screen.getByTestId('page-sheet');
    const scaleOfSheet = () => Number(/scale\(([\d.]+)\)/.exec(sheet().style.transform)?.[1]);

    it('lays the page out at its real width and scales only the picture; the frame takes the scaled width', () => {
      setup();
      expect(parseFloat(sheet().style.width)).toBeCloseTo(793.7, 0);
      expect(scaleOfSheet()).toBe(1); // fit (no pane width in jsdom: the page itself)
      expect(parseFloat(screen.getByTestId('page-frame').style.width)).toBeCloseTo(793.7, 0);
    });

    it('Ctrl+= and Ctrl+- zoom the sheet, Ctrl+0 fits it; the text is still the same width', async () => {
      setup();
      const box = screen.getByRole('textbox');
      fireEvent.keyDown(box, { key: '=', ctrlKey: true });
      expect(scaleOfSheet()).toBeCloseTo(1.1, 2);
      expect(parseFloat(sheet().style.width)).toBeCloseTo(793.7, 0); // laid out at A4, not at the zoom
      expect(parseFloat(screen.getByTestId('page-frame').style.width)).toBeCloseTo(793.7 * 1.1, 0);
      fireEvent.keyDown(box, { key: '-', ctrlKey: true });
      fireEvent.keyDown(box, { key: '-', metaKey: true });
      expect(scaleOfSheet()).toBeCloseTo(0.9, 2); // 110 -> 100 -> 90
      fireEvent.keyDown(box, { key: '0', ctrlKey: true });
      expect(scaleOfSheet()).toBe(1);
    });

    it('does not touch the editor’s own keys: a plain = or -, or Ctrl+Shift combinations of the editor, change nothing', () => {
      const { lastDoc } = setup();
      const box = screen.getByRole('textbox');
      fireEvent.keyDown(box, { key: '=' });
      fireEvent.keyDown(box, { key: '-' });
      fireEvent.keyDown(box, { key: 'b', ctrlKey: true }); // bold: the editor's
      expect(scaleOfSheet()).toBe(1);
      expect(lastDoc).toBeDefined();
    });

    it('the sheet scrolls sideways beyond fit (the canvas scrolls; the toolbar is not in it)', () => {
      setup();
      const canvas = screen.getByTestId('page-frame').parentElement as HTMLElement;
      expect(canvas.className).toContain('overflow-auto');
      expect(canvas).toHaveAttribute('role', 'group');
      expect(canvas.contains(screen.getByRole('toolbar', { name: 'Content tools' }))).toBe(false);
    });
  });
});
