import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { render, screen, within } from '@/test/test-utils';
import type { OutlineItem } from '../../api/reportBook';
import BookOutline from './BookOutline';

const sys = (key: string, title: string, extra: Partial<OutlineItem> = {}): OutlineItem => ({
  key,
  kind: 'system',
  title,
  status: 'printed',
  replaceable: false,
  insertable: true,
  ...extra,
});

const ITEMS: OutlineItem[] = [
  sys('intro', 'Purpose', { number: 1, pageLabel: '2' }),
  sys('location', 'Location', { status: 'replaced', replacedBySectionId: 'S1', replaceable: true }),
  {
    key: 'location',
    kind: 'custom',
    sectionId: 'S1',
    title: 'Location (custom)',
    number: 2,
    pageLabel: '3–5',
    status: 'printed',
    replaceable: false,
    insertable: true,
  },
  sys('title', 'Title deeds', { number: 3, pageLabel: '6', replaceable: true }),
  sys('analysis', 'Analysis', { number: 4, pageLabel: '7', pageApproximate: true }),
  sys('law', 'Laws', { status: 'skipped', replaceable: true }),
  sys('appendix', 'Appendix', { pageLabel: '13–20', insertable: false }),
];

/** The button that opens a row (the add / replace points are buttons too, and name the same title). */
const openRow = (title: string) =>
  screen.getByText(title, { selector: 'span.leading-snug' }).closest('button') as HTMLElement;

const setup = (props: Partial<Parameters<typeof BookOutline>[0]> = {}) => {
  const handlers = {
    onSelect: vi.fn(),
    onInsertAfter: vi.fn(),
    labelOf: (item: OutlineItem) => item.title,
    onReplace: vi.fn(),
    onRestore: vi.fn(),
    onDelete: vi.fn(),
    onHide: vi.fn(),
    onShow: vi.fn(),
    isReplacement: (item: OutlineItem) => item.key === 'location',
  };
  const utils = render(
    <BookOutline
      items={ITEMS}
      selectedId="s:intro"
      unsavedIds={new Set()}
      readOnly={false}
      {...handlers}
      {...props}
    />,
  );
  return { ...utils, ...handlers };
};

describe('BookOutline', () => {
  it('lists the parts in print order under front matter / content / end of book', () => {
    const { container } = setup();
    const rows = Array.from(container.querySelectorAll('li'), li => li.textContent ?? '');
    const order = [
      'Front matter',
      'Cover and covering letter',
      'Appraisal summary page',
      'Content',
      'Purpose',
      'Location',
      'Title deeds',
      'Analysis',
      'End of book',
      'Appendix',
    ];
    let at = -1;
    for (const label of order) {
      const next = rows.findIndex((r, i) => i > at && r.includes(label));
      expect(next, label).toBeGreaterThan(at);
      at = next;
    }
  });

  it('always starts with the cover and summary as static rows: no button, no page label', () => {
    setup();
    const rows = screen.getAllByTestId('static-row');
    expect(rows.map(r => r.textContent)).toEqual([
      'Cover and covering letterFrom the system',
      'Appraisal summary pageFrom the value summary',
    ]);
    for (const r of rows) expect(within(r).queryByRole('button')).toBeNull();
  });

  it('lists the cover and summary from the API when it has them, with page labels, instead of static rows', () => {
    setup({
      items: [
        sys('cover', 'Cover letter', {
          pageLabel: null,
          startPage: 1,
          pageCount: 1,
          insertable: false,
        }),
        sys('summary', 'Summary page', {
          pageLabel: 'II',
          startPage: 2,
          pageCount: 1,
          insertable: false,
        }),
        ...ITEMS,
      ],
    });
    expect(screen.queryAllByTestId('static-row')).toHaveLength(0);
    expect(screen.getAllByText('Front matter')).toHaveLength(1);
    // the cover is unnumbered in the book: no label, even though it has a start page
    expect(within(openRow('Cover letter')).queryByText(/p\./)).toBeNull();
    expect(within(openRow('Summary page')).getByText('p. II')).toBeInTheDocument();
    // and no insert point before or between them
    expect(
      screen.queryByRole('button', { name: /Add a section after (Cover|Summary)/ }),
    ).toBeNull();
  });

  it('shows page labels, numbers, and marks the open row', () => {
    setup();
    expect(screen.getByText('p. 2')).toBeInTheDocument();
    expect(screen.getByText('p. 3–5')).toBeInTheDocument();
    // a section that does not start its own page has an approximate one
    expect(screen.getByText('~p. 7')).toBeInTheDocument();
    expect(openRow('Purpose')).toHaveAttribute('aria-current', 'true');
  });

  it('shows a replaced part struck with what replaced it, and no page', () => {
    setup();
    const row = openRow('Location');
    expect(within(row).getByText('Using own version: Location (custom)')).toBeInTheDocument();
    expect(within(row).getByText('Location')).toHaveClass('line-through');
  });

  it('hides a part the book does not print, but keeps a replaced one for its restore action', () => {
    setup();
    expect(screen.queryByText('Laws')).not.toBeInTheDocument();
    expect(screen.queryByText('Not printed · no data yet')).not.toBeInTheDocument();
    expect(openRow('Location')).toBeInTheDocument(); // replaced
  });

  it('inserts after the visible part before a hidden one, with that part\u2019s own key', async () => {
    const { user, onInsertAfter } = setup();
    // Analysis is followed by the hidden Laws, then the Appendix: the point sits after Analysis
    await user.click(screen.getByRole('button', { name: 'Add a section after Analysis' }));
    expect(onInsertAfter).toHaveBeenCalledWith(expect.objectContaining({ key: 'analysis' }));
    expect(screen.queryByRole('button', { name: 'Add a section after Laws' })).toBeNull();
  });

  it('tags a custom section with its chip alone: no source line, not "Typed here" either', () => {
    setup();
    const row = openRow('Location (custom)');
    expect(within(row).getByText('Own')).toBeInTheDocument();
    expect(within(row).queryByText('Written by appraiser')).toBeNull();
    expect(within(row).queryByText('Typed here')).toBeNull();
    expect(within(row).queryByText('From the system')).toBeNull();
    // a system row still says where it comes from
    expect(within(openRow('Title deeds')).getByText('From the system')).toBeInTheDocument();
  });

  it('has no "checkbox" tag on any row: the short form prints values as text now', () => {
    setup();
    expect(screen.queryByText('checkbox')).toBeNull();
  });

  it('offers "replace" only on replaceable parts that are still in the book', async () => {
    const { user, onReplace } = setup();
    const buttons = screen.getAllByRole('button', { name: 'Write my own' });
    expect(buttons).toHaveLength(1); // Title deeds; not the replaced Location, not Purpose, not the hidden Laws
    await user.click(buttons[0]);
    expect(onReplace).toHaveBeenCalledWith(expect.objectContaining({ key: 'title' }));
  });

  it('offers "restore the original" on a replaced part', async () => {
    const { user, onRestore } = setup();
    await user.click(screen.getByRole('button', { name: 'Use system data' }));
    expect(onRestore).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'location', status: 'replaced' }),
    );
  });

  it('puts an "add section" point after insertable items only, none after a replaced part', async () => {
    const { user, onInsertAfter } = setup();
    expect(screen.queryByRole('button', { name: 'Add a section after Cover' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add a section after Appendix' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add a section after Location' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Add a section after Purpose' }));
    expect(onInsertAfter).toHaveBeenCalledWith(expect.objectContaining({ key: 'intro' }));
    expect(
      screen.getByRole('button', { name: 'Add a section after Location (custom)' }),
    ).toBeInTheDocument();
  });

  it('selects a row by its id: the part key, or the section for a custom one', async () => {
    const { user, onSelect } = setup();
    await user.click(openRow('Title deeds'));
    expect(onSelect).toHaveBeenLastCalledWith('s:title');
    await user.click(openRow('Location (custom)'));
    expect(onSelect).toHaveBeenLastCalledWith('c:S1');
  });

  it('tags a row with unsaved edits', () => {
    setup({ unsavedIds: new Set(['s:intro']) });
    expect(within(openRow('Purpose')).getByText('unsaved')).toBeInTheDocument();
  });

  it('is read-only after approval: no replace, restore or add', () => {
    setup({ readOnly: true });
    expect(screen.queryByRole('button', { name: 'Write my own' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use system data' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Add a section after/ })).toBeNull();
    // the rows can still be opened
    expect(openRow('Purpose')).toBeInTheDocument();
  });

  describe('untitled pages', () => {
    const PAGE: OutlineItem = {
      key: 'title',
      kind: 'custom',
      sectionId: 'S9',
      title: '',
      number: null,
      pageLabel: '7',
      status: 'printed',
      replaceable: false,
      insertable: true,
    };
    const items = [...ITEMS.slice(0, 5), PAGE, ...ITEMS.slice(5)];
    const label = (i: OutlineItem) =>
      i.kind === 'custom' && !i.title ? 'Inserted page · The first thirty chars…' : i.title;

    it('shows the row as a muted label with the start of its text, no number, tagged "Own"', () => {
      setup({ items, labelOf: label });
      const row = openRow('Inserted page · The first thirty chars…');
      expect(within(row).getByText('Inserted page · The first thirty chars…')).toHaveClass(
        'italic',
      );
      expect(within(row).getByText('Own')).toBeInTheDocument();
      expect(within(row).queryByText(/^\d+$/)).toBeNull();
    });

    it('names the rail button and its tooltip with the same label', () => {
      setup({ items, labelOf: label, collapsed: true });
      const button = screen.getByRole('button', {
        name: 'Inserted page · The first thirty chars…',
      });
      expect(button).toHaveAttribute('title', 'Inserted page · The first thirty chars…');
    });

    it('names the add point after an untitled page by that label', () => {
      setup({ items, labelOf: label });
      expect(
        screen.getByRole('button', {
          name: 'Add a section after Inserted page · The first thirty chars…',
        }),
      ).toBeInTheDocument();
    });
  });

  describe('row actions', () => {
    const HIDDEN: OutlineItem = {
      key: 'analysis',
      kind: 'system',
      title: 'Analysis',
      number: null,
      status: 'hidden',
      replaceable: true,
      insertable: true,
    };
    const withHidden = ITEMS.map(i => (i.key === 'analysis' ? HIDDEN : i));
    const rowOf = (title: string) => openRow(title).closest('li') as HTMLElement;

    it('a printed system part has a hide action on its row', async () => {
      const { user, onHide } = setup();
      await user.click(
        within(rowOf('Title deeds')).getByRole('button', {
          name: 'Hide (not printed in the book)',
        }),
      );
      expect(onHide).toHaveBeenCalledWith(expect.objectContaining({ key: 'title' }));
    });

    it('offers no hide on a printed part the API does not let the appraiser replace', () => {
      setup();
      expect(within(rowOf('Analysis')).queryByRole('button', { name: /Hide/ })).toBeNull();
    });

    it('offers no hide on a part that has a replacement, or on a custom row', () => {
      setup();
      expect(
        within(rowOf('Location')).queryByRole('button', { name: /Hide/ }), // replaced by the custom row
      ).toBeNull();
      expect(within(rowOf('Location (custom)')).queryByRole('button', { name: /Hide/ })).toBeNull();
    });

    it('a custom row has a delete action; a replacement says it goes back to the system data', async () => {
      const { user, onDelete } = setup();
      // Location (custom) replaces Location (isReplacement is true for its key); the intro-less
      // inserted kind is covered below
      await user.click(
        within(rowOf('Location (custom)')).getByRole('button', {
          name: 'Delete and use system data',
        }),
      );
      expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ sectionId: 'S1' }));
    });

    it('an inserted custom row says "Delete this section"', () => {
      setup({ isReplacement: () => false });
      expect(
        within(rowOf('Location (custom)')).getByRole('button', { name: 'Delete this section' }),
      ).toBeInTheDocument();
    });

    it('the actions show on hover or focus of the row', () => {
      setup();
      const box = within(rowOf('Title deeds')).getByRole('button', { name: /Hide/ }).parentElement;
      expect(box).toHaveClass(
        'opacity-0',
        'group-hover:opacity-100',
        'group-focus-within:opacity-100',
      );
    });

    it('the open row always shows them: touch has no hover', () => {
      setup({ selectedId: 's:title' });
      const box = within(rowOf('Title deeds')).getByRole('button', { name: /Hide/ }).parentElement;
      expect(box).toHaveClass('opacity-100');
      expect(box).not.toHaveClass('opacity-0');
    });

    it('a hidden row stays, greyed and struck, says so, and has "Show"', async () => {
      const { user, onShow } = setup({ items: withHidden });
      const row = rowOf('Analysis');
      expect(within(row).getByText('Analysis')).toHaveClass('line-through');
      expect(within(row).getByText('Hidden · not printed')).toBeInTheDocument();
      expect(within(row).queryByText(/^p\./)).toBeNull(); // no page, no number
      expect(within(row).queryByRole('button', { name: /Hide/ })).toBeNull();
      await user.click(within(row).getByRole('button', { name: 'Show' }));
      expect(onShow).toHaveBeenCalledWith(expect.objectContaining({ key: 'analysis' }));
    });

    it('a hidden item is greyed in the rail too', () => {
      setup({ items: withHidden, collapsed: true });
      expect(screen.getByRole('button', { name: 'Analysis' })).toHaveClass(
        'line-through',
        'opacity-50',
      );
    });

    it('read-only: no hide, delete or show', () => {
      setup({ readOnly: true, items: withHidden });
      expect(screen.queryByRole('button', { name: /Hide \(not printed|Delete|^Show$/ })).toBeNull();
    });
  });

  describe('an empty appendix', () => {
    const EMPTY_APPENDIX: OutlineItem = {
      key: 'appendix',
      kind: 'system',
      title: 'Appendix',
      number: null,
      status: 'skipped',
      replaceable: false,
      insertable: false,
    };

    it('is listed with a line saying it is empty and no page, while another skipped part is not', () => {
      setup({
        items: [
          ...ITEMS.filter(i => i.key !== 'appendix'),
          { ...EMPTY_APPENDIX, key: 'machine', title: 'Machines' },
          EMPTY_APPENDIX,
        ],
      });
      const row = openRow('Appendix');
      expect(within(row).getByText('No pictures or documents yet')).toBeInTheDocument();
      expect(within(row).queryByText(/^p\./)).toBeNull();
      expect(screen.queryByText('Machines')).toBeNull();
    });
  });

  describe('the intro, the part to fill in', () => {
    const intro = () => openRow('Purpose');

    it('is soft yellow while it is still the system’s (the row says "Typed here")', () => {
      setup({ selectedId: undefined });
      expect(intro()).toHaveClass('bg-(--palette-warn-wash)');
      expect(within(intro()).getByText('Typed here')).toBeInTheDocument();
      // an ordinary row is not
      expect(openRow('Title deeds')).not.toHaveClass('bg-(--palette-warn-wash)');
    });

    it('stays yellow when selected, with an accent edge, so the open row is still readable', () => {
      setup({ selectedId: 's:intro' });
      expect(intro()).toHaveClass('bg-(--palette-warn-wash)', 'ring-1', 'ring-(--palette-accent)');
      expect(intro()).toHaveAttribute('aria-current', 'true');
    });

    it('is plain once the appraiser’s own version stands in for it (the system row is struck)', () => {
      const replaced = ITEMS.map(i =>
        i.key === 'intro' ? { ...i, status: 'replaced' as const, replacedBySectionId: 'S1' } : i,
      );
      setup({ items: replaced });
      expect(intro()).not.toHaveClass('bg-(--palette-warn-wash)');
    });

    it('is yellow in the rail too', () => {
      setup({ collapsed: true });
      expect(screen.getByRole('button', { name: 'Purpose' })).toHaveClass(
        'bg-(--palette-warn-wash)',
      );
    });
  });
});
