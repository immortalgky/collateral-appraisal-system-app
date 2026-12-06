import { useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { fireEvent, render, screen, waitFor, act } from '@/test/test-utils';
import type { OutlineItem, ReportSection } from '../../api/reportBook';
import CustomSectionPane, { type DraftSeed, type SectionDraft } from './CustomSectionPane';
import { draftFromSeed, seedDocFromPartHtml } from './seedDoc';
import { type DocNode, parseSectionDoc, sameDoc } from './sectionDoc';
import { settled } from './seedDoc';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() }));
vi.mock('@shared/api/axiosInstance', () => ({
  default: { get: api.get, post: api.post, put: api.put, delete: api.del },
}));

// jsdom has no layout; ProseMirror asks for rects when it scrolls the caret into view.
beforeAll(() => {
  const rect = {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
  };
  Range.prototype.getBoundingClientRect = () => rect;
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Element.prototype.scrollIntoView = () => {};
});

const OLD_DOC = JSON.stringify({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Old body' }] }],
});
const section = (over: Partial<ReportSection> = {}): ReportSection => ({
  id: 'S1',
  title: 'Location',
  contentJson: OLD_DOC,
  anchorPartKey: 'location',
  replacesPartKey: null,
  startNewPage: true,
  orientation: 'Portrait',
  sortOrder: 0,
  ...over,
});
const item = (number: number | null): OutlineItem =>
  ({
    kind: 'custom',
    key: 'S1',
    sectionId: 'S1',
    title: 'Location',
    number,
    pageLabel: '3',
    startPage: 3,
    status: 'printed',
  }) as unknown as OutlineItem;

const onDeleted = vi.fn();

/** The page's part: it keeps the draft, and says whether it differs from what is saved. */
const Harness = ({
  s,
  number = 2,
  readOnly = false,
  replacesTitle = '',
}: {
  s: ReportSection;
  number?: number | null;
  readOnly?: boolean;
  replacesTitle?: string;
}) => {
  const [draft, setDraft] = useState<SectionDraft>({
    title: s.title,
    doc: parseSectionDoc(s.contentJson),
    startNewPage: s.startNewPage,
    orientation: s.orientation,
  });
  const dirty =
    draft.title.trim() !== s.title ||
    draft.startNewPage !== s.startNewPage ||
    draft.orientation !== s.orientation ||
    JSON.stringify(draft.doc) !== JSON.stringify(parseSectionDoc(s.contentJson));
  return (
    <CustomSectionPane
      appraisalId="A1"
      section={s}
      item={item(number)}
      draft={draft}
      dirty={dirty}
      readOnly={readOnly}
      replacesTitle={replacesTitle}
      photos={[]}
      onDraft={patch => setDraft(d => ({ ...d, ...patch }))}
      onDeleted={onDeleted}
    />
  );
};

const paste = (text: string) =>
  fireEvent.paste(screen.getByRole('textbox'), {
    clipboardData: {
      getData: (t: string) => (t === 'text/plain' ? text : ''),
      types: ['text/plain'],
    },
  });

/** Focus without a click: user-event puts a click's caret at the END of the text, and when the editor reads it is timing. */
const focusEditor = () =>
  act(() => {
    screen.getByRole('textbox').focus();
  });

beforeEach(() => {
  api.get.mockReset().mockResolvedValue({ data: [] });
  api.put.mockReset().mockResolvedValue({});
  api.post.mockReset().mockResolvedValue({ data: { id: 'NEW1' } });
  api.del.mockReset().mockResolvedValue({});
  onDeleted.mockReset();
});

describe('CustomSectionPane', () => {
  it('has no separate title input: the title is the first line of the editor', () => {
    render(<Harness s={section()} />);
    expect(screen.queryByRole('textbox', { name: 'Section title' })).toBeNull();
    expect(screen.queryByText('Photos come from this appraisal', { exact: false })).toBeNull();
    expect(document.querySelector('h1.rb-title')).toHaveTextContent('Location'); // the stored title
    expect(document.querySelector('h1.rb-title')).toHaveAttribute('data-number', '2.');
  });

  it('gives an older section (no title line) one, and saves it first in the doc', async () => {
    const { user } = render(<Harness s={section()} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled(); // opening it changes nothing
    await user.click(screen.getByRole('button', { name: 'Section settings' }));
    await user.click(screen.getByRole('switch', { name: 'Start on a new page' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const [url, body] = api.put.mock.calls[0];
    expect(url).toBe('/appraisals/A1/report-book/sections/S1');
    expect(body.title).toBe('Location');
    expect(JSON.parse(body.contentJson).content).toEqual([
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Location' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Old body' }] },
    ]);
    expect(body.startNewPage).toBe(false);
  });

  it('sends the typed title as `title`, trimmed, and as the first node of contentJson', async () => {
    const { user } = render(<Harness s={section()} />);
    focusEditor(); // the caret starts in the title line
    paste('  New ');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('2. New Location'); // the header follows
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const body = api.put.mock.calls[0][1];
    expect(body.title).toBe('New Location');
    expect(JSON.parse(body.contentJson).content[0]).toMatchObject({
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: '  New Location' }],
    });
  });

  it('blocks save while the title is empty, and says so on the editor', async () => {
    const empty = JSON.stringify({
      type: 'doc',
      content: [{ type: 'heading', attrs: { level: 1 } }, { type: 'paragraph' }],
    });
    const { user } = render(<Harness s={section({ title: '', contentJson: empty })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a section title before saving');
    await user.click(screen.getByRole('button', { name: 'Section settings' }));
    await user.click(screen.getByRole('switch', { name: 'Start on a new page' })); // something is dirty
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(api.put).not.toHaveBeenCalled();
  });

  it('settings: a popover with the new-page switch and paper, that Esc closes and gives focus back', async () => {
    const { user } = render(<Harness s={section()} />);
    const button = screen.getByRole('button', { name: 'Section settings' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    // nothing differs from the defaults: nothing is said under the title
    expect(screen.queryByText(/Landscape|Same page/)).toBeNull();
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute('aria-controls');
    const panel = document.getElementById(button.getAttribute('aria-controls')!)!;
    expect(panel).toBeInTheDocument();
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true)); // focus moved in
    await user.click(screen.getByRole('radio', { name: /Landscape/ }));
    await user.click(screen.getByRole('switch', { name: 'Start on a new page' }));
    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
    // what differs is shown without opening it
    expect(screen.getByText('Landscape · Same page')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('has the zoom control in the header, before Save, and it zooms the editor’s sheet', async () => {
    localStorage.removeItem('cas.sheetZoom');
    const { user } = render(<Harness s={section()} />);
    expect(screen.getByRole('group', { name: 'Zoom' })).toBeInTheDocument();
    const scale = () =>
      Number(/scale\(([\d.]+)\)/.exec(screen.getByTestId('page-sheet').style.transform)?.[1]);
    expect(scale()).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(scale()).toBeCloseTo(1.1, 2);
    expect(screen.getByText('110%')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Zoom out' }));
    await user.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(scale()).toBeCloseTo(0.9, 2);
    const zoom = screen.getByRole('group', { name: 'Zoom' });
    expect(
      zoom.compareDocumentPosition(screen.getByRole('button', { name: 'Save' })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Page view' })).toBeInTheDocument(); // the sheet's own group has another name
    localStorage.removeItem('cas.sheetZoom');
  });

  it('settings: the replaced part, with the section number note only when it has a number', async () => {
    const { user, rerender } = render(
      <Harness s={section({ replacesPartKey: 'location' })} replacesTitle="Location" />,
    );
    await user.click(screen.getByRole('button', { name: 'Section settings' }));
    expect(screen.getByText(/Own version of:/)).toHaveTextContent('same section number');
    await user.keyboard('{Escape}');
    rerender(
      <Harness
        s={section({ replacesPartKey: 'location' })}
        replacesTitle="Location"
        number={null}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Section settings' }));
    expect(screen.getByText(/Own version of:/)).not.toHaveTextContent('section number');
    expect(screen.getByText(/Own version of:/)).toHaveTextContent('System data is not printed');
  });

  it('delete: an icon button with the confirm kept; confirming deletes and tells the page', async () => {
    const { user } = render(<Harness s={section()} />);
    await user.click(screen.getByRole('button', { name: 'Delete this section' }));
    expect(
      await screen.findByText(/Delete this section and what is typed in it/),
    ).toBeInTheDocument();
    expect(api.del).not.toHaveBeenCalled();
    await user.click(screen.getByText(i18n.t('common:actions.confirm')));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(api.del).toHaveBeenCalledWith('/appraisals/A1/report-book/sections/S1');
  });

  it('a replacement has no trash icon: it goes back to the system data from the System text menu', async () => {
    const { user } = render(
      <Harness s={section({ replacesPartKey: 'location' })} replacesTitle="Location" />,
    );
    expect(screen.queryByRole('button', { name: 'Delete this section' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete and use system data' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'System text' }));
    await user.click(screen.getByRole('menuitem', { name: 'Go back to the system data' }));
    // the existing confirm, then the delete of the own version
    expect(
      await screen.findByText(/go back to the system data\? What is typed/),
    ).toBeInTheDocument();
    expect(api.del).not.toHaveBeenCalled();
    await user.click(screen.getByText(i18n.t('common:actions.confirm')));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(api.del).toHaveBeenCalledWith('/appraisals/A1/report-book/sections/S1');
  });

  it('an inserted section keeps the trash icon and has no System text menu', () => {
    render(<Harness s={section()} />);
    expect(screen.getByRole('button', { name: 'Delete this section' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'System text' })).toBeNull();
  });

  it('read-only: no save, no delete, the settings button is off but the values still show', () => {
    render(<Harness s={section({ orientation: 'Landscape' })} readOnly />);
    expect(screen.getByRole('button', { name: 'Section settings' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete this section' })).toBeNull();
    expect(screen.getByText('Landscape')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveAttribute('contenteditable', 'false');
  });

  describe('a page with no heading', () => {
    const openSettings = (user: ReturnType<typeof render>['user']) =>
      user.click(screen.getByRole('button', { name: 'Section settings' }));
    const printTitle = () => screen.getByRole('switch', { name: /Print a heading/ });

    it('turning the heading off drops the title line and saves title "" with no title node', async () => {
      const { user } = render(<Harness s={section()} />);
      expect(document.querySelector('h1.rb-title')).not.toBeNull();
      await openSettings(user);
      expect(printTitle()).toBeChecked();
      await user.click(printTitle());
      expect(document.querySelector('h1.rb-title')).toBeNull();
      expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(
        'Inserted page (no heading)',
      );
      expect(screen.queryByRole('alert')).toBeNull(); // an untitled page needs no title
      await user.click(screen.getByRole('button', { name: 'Save' }));
      const body = api.put.mock.calls[0][1];
      expect(body.title).toBe('');
      expect(JSON.parse(body.contentJson).content).toEqual([
        { type: 'paragraph', content: [{ type: 'text', text: 'Old body' }] },
      ]);
    });

    it('opens a saved untitled page without a title line, with its own header', () => {
      render(<Harness s={section({ title: '' })} />);
      expect(document.querySelector('h1.rb-title')).toBeNull();
      expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(
        'Inserted page (no heading)',
      );
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled(); // nothing changed
    });

    it('saves an untitled page\u2019s leading heading as an ordinary heading, formatting kept', async () => {
      const styled = JSON.stringify({
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 1, textAlign: 'center' },
            content: [{ type: 'text', text: 'Big', marks: [{ type: 'bold' }] }],
          },
          { type: 'paragraph', content: [{ type: 'text', text: 'x' }] },
        ],
      });
      const { user } = render(<Harness s={section({ title: '', contentJson: styled })} />);
      expect(document.querySelector('h1.rb-title')).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Section settings' }));
      await user.click(screen.getByRole('switch', { name: 'Start on a new page' }));
      await user.click(screen.getByRole('button', { name: 'Save' }));
      const body = api.put.mock.calls[0][1];
      expect(body.title).toBe('');
      expect(JSON.parse(body.contentJson).content[0]).toEqual({
        type: 'heading',
        attrs: { level: 1, textAlign: 'center' },
        content: [{ type: 'text', text: 'Big', marks: [{ type: 'bold' }] }],
      });
    });

    it('an untitled REPLACEMENT is headed by the part it replaces; an inserted page keeps its own heading', () => {
      const { unmount } = render(
        <Harness
          s={section({ title: '', replacesPartKey: 'cover' })}
          number={null}
          replacesTitle="Cover and letter"
        />,
      );
      expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(
        'Cover and letter · no heading',
      );
      unmount();
      render(<Harness s={section({ title: '' })} />);
      expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(
        'Inserted page (no heading)',
      );
    });

    it('draws the running header and footer, except on a cover replacement (it prints raw)', () => {
      const { unmount } = render(
        <Harness s={section({ replacesPartKey: 'location' })} replacesTitle="Location" />,
      );
      expect(screen.getAllByTestId('running-bands')[0]).toBeInTheDocument();
      unmount();
      const cover = render(
        <Harness
          s={section({ title: '', replacesPartKey: 'cover' })}
          number={null}
          replacesTitle="Cover"
        />,
      );
      expect(screen.queryByTestId('running-bands')).toBeNull();
      expect(screen.getByTestId('page-sheet')).toBeInTheDocument(); // still the A4 sheet
      cover.unmount();
      // an inserted page and a draft of another part have them
      render(<Harness s={section()} />);
      expect(screen.getAllByTestId('running-bands')[0]).toBeInTheDocument();
    });

    it('turning it back on brings back an empty title line that must be filled before saving', async () => {
      const { user } = render(<Harness s={section({ title: '' })} />);
      await openSettings(user);
      expect(printTitle()).not.toBeChecked();
      await user.click(printTitle());
      const line = document.querySelector('h1.rb-title');
      expect(line).toHaveClass('rb-empty'); // empty, with its placeholder
      expect(line).toHaveAttribute('data-number', '2.');
      expect(screen.getByRole('alert')).toHaveTextContent('Enter a section title before saving');
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      expect(api.put).not.toHaveBeenCalled();
      // the page's own text is still below the title line
      expect(screen.getByRole('textbox')).toHaveTextContent('Old body');
    });

    it('a numbered replacement can leave its heading out of print: the title line stays, marked hideTitle, and the title is kept', async () => {
      const { user } = render(
        <Harness s={section({ replacesPartKey: 'location' })} replacesTitle="Location" />,
      );
      await openSettings(user);
      expect(printTitle()).toBeEnabled();
      expect(printTitle()).toBeChecked();
      expect(screen.getByText(/Turn off to leave the heading out of the body/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      await user.click(printTitle());
      // the line is still there (the contents need it), said to be left out of print
      const line = document.querySelector('h1.rb-title')!;
      expect(line).not.toBeNull();
      expect(line).toHaveClass('rb-title-hidden');
      expect(line).toHaveAttribute(
        'data-hidden-note',
        'Not printed in the body · still in the contents',
      );
      expect(line).toHaveAttribute('data-hide-title', 'true');
      expect(printTitle()).not.toBeChecked();
      expect(screen.queryByRole('alert')).toBeNull();
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
      await user.click(screen.getByRole('button', { name: 'Save' }));
      const body = api.put.mock.calls[0][1];
      expect(body.title).toBe('Location'); // the contents still list it
      const first = JSON.parse(body.contentJson).content[0];
      expect(first).toMatchObject({ type: 'heading', attrs: { level: 1, hideTitle: true } });
      expect(first.content[0].text).toBe('Location');
    });

    it('switching it back on clears hideTitle, and the page is clean again', async () => {
      // a saved section holds its title line (the pane saves it that way)
      const titled = JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Location' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Old body' }] },
        ],
      });
      const { user } = render(
        <Harness
          s={section({ replacesPartKey: 'location', contentJson: titled })}
          replacesTitle="Location"
        />,
      );
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      await openSettings(user);
      await user.click(printTitle());
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
      await user.click(printTitle());
      expect(document.querySelector('h1.rb-title')).not.toHaveClass('rb-title-hidden');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
      // and saving a changed body after that sends no hideTitle
      focusEditor();
      paste('x ');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(JSON.parse(api.put.mock.calls[0][1].contentJson).content[0].attrs).toEqual({
        level: 1,
      });
    });

    it('a saved hidden title opens hidden (switch off), and still needs a title to save', async () => {
      const hidden = JSON.stringify({
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 1, hideTitle: true },
            content: [{ type: 'text', text: 'Location' }],
          },
          { type: 'paragraph', content: [{ type: 'text', text: 'Old body' }] },
        ],
      });
      const { user } = render(
        <Harness
          s={section({ replacesPartKey: 'location', contentJson: hidden })}
          replacesTitle="Location"
        />,
      );
      expect(document.querySelector('h1.rb-title')).toHaveClass('rb-title-hidden');
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled(); // as saved
      await openSettings(user);
      expect(printTitle()).not.toBeChecked();
      // the title can still be emptied: it is needed even when it is not printed
      focusEditor();
      for (let i = 0; i < 8; i++) await user.keyboard('{Backspace}');
      await user.keyboard('{Control>}a{/Control}{Backspace}');
      await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    });

    it('an unnumbered replacement or an insertion keeps its old behaviour: off removes the title line and empties the title', async () => {
      const { user } = render(
        <Harness s={section({ replacesPartKey: 'cover' })} replacesTitle="Cover" number={null} />,
      );
      await openSettings(user);
      expect(screen.queryByText(/Turn off to leave the heading out of the body/)).toBeNull();
      await user.click(printTitle());
      expect(document.querySelector('h1.rb-title')).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Save' }));
      const body = api.put.mock.calls[0][1];
      expect(body.title).toBe('');
      expect(JSON.stringify(JSON.parse(body.contentJson))).not.toContain('hideTitle');
    });
  });

  it('keeps Save open for a retry after a network or server error', async () => {
    api.put.mockRejectedValue(
      Object.assign(new Error('503'), { response: { status: 503 }, apiError: { detail: 'Busy' } }),
    );
    const { user } = render(
      <>
        <Toaster />
        <Harness s={section()} />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Section settings' }));
    await user.click(screen.getByRole('switch', { name: 'Start on a new page' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getAllByText('Busy')).toHaveLength(1));
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('does not send again what the API refused, until something in it changes', async () => {
    api.put.mockRejectedValue(
      Object.assign(new Error('400'), {
        response: { status: 400 },
        apiError: { detail: 'Invalid report section content.' },
      }),
    );
    const { user } = render(
      <>
        <Toaster />
        <Harness s={section()} />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Section settings' }));
    const newPage = screen.getByRole('switch', { name: 'Start on a new page' });
    await user.click(newPage);
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
    // one toast, and Save does not offer the same body again
    expect(screen.getAllByText('Invalid report section content.')).toHaveLength(1);
    // a change to the body makes it a different request
    await user.click(screen.getByRole('button', { name: 'Section settings' }));
    await user.click(screen.getByRole('radio', { name: /Landscape/ }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });
});

/** A draft: the system's text, and no section yet. */
const SEED: DraftSeed = {
  title: 'วัตถุประสงค์',
  doc: {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'วัตถุประสงค์' }] },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '1.1 การมอบหมาย' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'ข้อความตั้งต้นจากระบบ' }] },
    ],
  },
  anchorPartKey: 'intro',
  replacesPartKey: 'intro',
};
const onCreated = vi.fn();
const onCancelDraft = vi.fn();
const DraftHarness = ({
  readOnly = false,
  seed = SEED,
  cancelable = false,
  number = 1,
}: {
  readOnly?: boolean;
  seed?: DraftSeed;
  cancelable?: boolean;
  /** The part's number: a numbered part keeps its heading. */
  number?: number | null;
}) => {
  const [draft, setDraft] = useState<SectionDraft>(() => draftFromSeed(seed));
  return (
    <CustomSectionPane
      appraisalId="A1"
      seed={seed}
      onCancelDraft={cancelable ? onCancelDraft : undefined}
      item={item(number)}
      draft={draft}
      readOnly={readOnly}
      replacesTitle="วัตถุประสงค์"
      photos={[]}
      onDraft={patch => setDraft(d => ({ ...d, ...patch }))}
      onCreated={onCreated}
    />
  );
};

describe('CustomSectionPane: a draft from the system’s text', () => {
  beforeEach(() => {
    onCreated.mockReset();
    onCancelDraft.mockReset();
  });

  it('shows the seed in the editor, with the hint, and nothing is saved or sent', () => {
    render(<DraftHarness />);
    const editor = screen.getByRole('textbox');
    expect(editor).toHaveTextContent('1.1 การมอบหมาย');
    expect(editor).toHaveTextContent('ข้อความตั้งต้นจากระบบ');
    expect(document.querySelector('h1.rb-title')).toHaveTextContent('วัตถุประสงค์');
    expect(
      screen.getByText('System text to start from · not saved as your own version yet'),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalled();
  });

  it('has the settings but no delete: there is nothing to delete before the first save', () => {
    render(<DraftHarness />);
    expect(screen.getByRole('button', { name: 'Section settings' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete/ })).toBeNull();
  });

  describe('settings of a draft', () => {
    const openSettings = (user: ReturnType<typeof render>['user']) =>
      user.click(screen.getByRole('button', { name: 'Section settings' }));
    const printTitle = () => screen.getByRole('switch', { name: /Print a heading/ });

    it('print a heading off (an unnumbered part): the title line goes, and the first save sends title "" with no title node', async () => {
      const { user } = render(<DraftHarness number={null} />);
      expect(document.querySelector('h1.rb-title')).not.toBeNull();
      await openSettings(user);
      expect(printTitle()).toBeChecked();
      expect(printTitle()).toBeEnabled();
      await user.click(printTitle());
      expect(document.querySelector('h1.rb-title')).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull(); // an untitled page needs no title
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
      await user.click(screen.getByRole('button', { name: 'Save' }));
      const body = api.post.mock.calls[0][1];
      expect(body.title).toBe('');
      const content = JSON.parse(body.contentJson).content;
      expect(content[0]).toMatchObject({ type: 'heading', attrs: { level: 2 } }); // the seed's own sub-heading stays
      expect(textOfNode(content[0])).toBe('1.1 การมอบหมาย');
      expect(content.some((n: { attrs?: { level?: number } }) => n.attrs?.level === 1)).toBe(false);
    });

    it('a numbered part in a draft can leave its heading out of print: the line stays, and the first save sends hideTitle with the title', async () => {
      const { user } = render(<DraftHarness number={2} />);
      await openSettings(user);
      expect(printTitle()).toBeChecked();
      expect(printTitle()).toBeEnabled();
      await user.click(printTitle());
      expect(document.querySelector('h1.rb-title')).toHaveClass('rb-title-hidden');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
      await user.click(screen.getByRole('button', { name: 'Save' }));
      const body = api.post.mock.calls[0][1];
      expect(body.title).toBe('วัตถุประสงค์');
      expect(JSON.parse(body.contentJson).content[0].attrs).toMatchObject({
        level: 1,
        hideTitle: true,
      });
    });

    it('Cancel after hiding the title of a numbered draft drops everything', async () => {
      const { user } = render(<DraftHarness number={2} cancelable />);
      await openSettings(user);
      await user.click(printTitle());
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await user.click(await screen.findByText('Discard'));
      expect(onCancelDraft).toHaveBeenCalledTimes(1);
      expect(api.post).not.toHaveBeenCalled();
    });

    it('new page and paper are saved with the draft on the first save', async () => {
      const { user } = render(<DraftHarness number={null} />);
      await openSettings(user);
      await user.click(screen.getByRole('radio', { name: /Landscape/ }));
      await user.click(screen.getByRole('switch', { name: 'Start on a new page' }));
      await user.keyboard('{Escape}');
      // what differs from the defaults is said under the title, and the draft counts as edited
      expect(screen.getByText('Landscape · Same page')).toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(api.post.mock.calls[0][1]).toMatchObject({
        startNewPage: false,
        orientation: 'Landscape',
      });
    });

    it('Cancel after turning the heading off drops everything: nothing is created', async () => {
      const { user } = render(<DraftHarness number={null} cancelable />);
      await openSettings(user);
      await user.click(printTitle());
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await user.click(await screen.findByText('Discard'));
      expect(onCancelDraft).toHaveBeenCalledTimes(1);
      expect(api.post).not.toHaveBeenCalled();
    });

    it('an untitled seed can have its heading turned on: an empty title line, Save waits for a title', async () => {
      const untitled: DraftSeed = {
        ...SEED,
        untitled: true,
        title: 'ภาคผนวก',
        doc: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Body' }] }],
        },
      };
      const { user } = render(<DraftHarness seed={untitled} number={null} />);
      expect(document.querySelector('h1.rb-title')).toBeNull();
      await openSettings(user);
      expect(printTitle()).not.toBeChecked();
      await user.click(printTitle());
      expect(document.querySelector('h1.rb-title')).not.toBeNull();
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled(); // a title is needed
    });
  });

  it('"unsaved" is changed from the seed: clean as opened, dirty once edited', async () => {
    render(<DraftHarness />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    // a draft is never "Saved", and says nothing of being unsaved until it is edited
    expect(screen.queryByText('Saved')).toBeNull();
    expect(screen.queryByText('Unsaved changes')).toBeNull();
    focusEditor();
    paste(' more'); // the caret starts in the title line
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('a full book (TOO_MANY_SECTIONS) is not remembered as a refused body: Save stays open to retry', async () => {
    api.post.mockRejectedValueOnce(
      Object.assign(new Error('409'), {
        response: { status: 409 },
        apiError: { errorCode: 'TOO_MANY_SECTIONS' },
      }),
    );
    const { user } = render(<DraftHarness />);
    focusEditor();
    paste('New ');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('NEW1'));
  });

  it('the first save POSTs the replacement with what is in the editor, then tells the page', async () => {
    const { user } = render(<DraftHarness />);
    focusEditor();
    paste('New ');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('NEW1'));
    expect(api.put).not.toHaveBeenCalled(); // a create, not an update
    const [url, body] = api.post.mock.calls[0];
    expect(url).toBe('/appraisals/A1/report-book/sections');
    expect(body).toMatchObject({
      anchorPartKey: 'intro',
      replacesPartKey: 'intro',
      startNewPage: true,
      orientation: 'Portrait',
      title: 'New วัตถุประสงค์',
    });
    expect(body.appraisalId).toBeUndefined(); // it is in the url
    const doc = JSON.parse(body.contentJson).content;
    expect(doc[0]).toMatchObject({ type: 'heading', attrs: { level: 1 } });
    expect(textOfNode(doc[0])).toBe('New วัตถุประสงค์');
    expect(textOfNode(doc[1])).toBe('1.1 การมอบหมาย'); // the seed's own text came along
    expect(textOfNode(doc[2])).toBe('ข้อความตั้งต้นจากระบบ');
  });

  it('Cancel drops an untouched draft at once, and asks first when it was edited', async () => {
    const { user } = render(<DraftHarness cancelable />);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancelDraft).toHaveBeenCalledTimes(1);
    onCancelDraft.mockReset();
    focusEditor();
    paste('Edited ');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Discard your edits?')).toBeInTheDocument();
    expect(onCancelDraft).not.toHaveBeenCalled();
    await user.click(screen.getAllByText(i18n.t('common:actions.cancel')).at(-1)!); // the dialog's own: keep editing
    expect(onCancelDraft).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole('button', { name: 'Cancel' })[0]);
    await user.click(await screen.findByText('Discard'));
    expect(onCancelDraft).toHaveBeenCalledTimes(1);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('has no Cancel without onCancelDraft, and none once it is a saved section', () => {
    render(<DraftHarness />);
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  });

  it('an untitled seed (the cover) opens with no title line and "print a heading" off, and saves title ""', async () => {
    const untitled: DraftSeed = {
      ...SEED,
      untitled: true,
      title: 'หน้าปก',
      doc: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Cover text' }] }],
      },
      anchorPartKey: 'cover',
      replacesPartKey: 'cover',
    };
    const { user } = render(<DraftHarness seed={untitled} />);
    expect(document.querySelector('h1.rb-title')).toBeNull();
    expect(screen.getByRole('textbox')).toHaveTextContent('Cover text');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled(); // as opened: not changed
    focusEditor();
    await user.keyboard('{Enter}');
    paste(' more');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const body = api.post.mock.calls[0][1];
    expect(body.title).toBe('');
    expect(
      JSON.parse(body.contentJson).content.some((n: { type: string }) => n.type === 'heading'),
    ).toBe(false);
  });

  it('a seed that ends with a table: not "Unsaved" on open, and clean again when an edit is undone', async () => {
    const html = `<div class="cover"><div class="cover-title">Title</div></div><div class="letter"><table class="vt"><tr><td>a</td><td>b</td></tr></table></div>`;
    const doc = await seedDocFromPartHtml(html, 'Cover', { untitled: true });
    const seed: DraftSeed = {
      ...SEED,
      untitled: true,
      title: 'Cover',
      doc,
      anchorPartKey: 'cover',
      replacesPartKey: 'cover',
    };
    const { user } = render(<DraftHarness seed={seed} />);
    expect(screen.getByRole('textbox')).toHaveTextContent('Title');
    // the editor lays the pages out (and fixes the document up) a moment after it opens
    await new Promise(r => setTimeout(r, 400));
    expect(screen.queryByText('Unsaved changes')).toBeNull();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    // an edit, and the Undo of it: the document is the seed again, so it is not an edit any more
    focusEditor();
    paste('New ');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
    expect(screen.queryByText('Unsaved changes')).toBeNull();
  });

  it('read-only: the seed is shown, and cannot be saved', () => {
    render(<DraftHarness readOnly />);
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.getByRole('textbox')).toHaveAttribute('contenteditable', 'false');
  });
});

const textOfNode = (n: { text?: string; content?: unknown[] }): string =>
  n.text ?? (n.content ?? []).map(c => textOfNode(c as { text?: string })).join('');

describe('CustomSectionPane: the system text menu of a saved replacement', () => {
  const FRESH: DocNode = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Location' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Fresh system text' }] },
    ],
  };
  const Replacement = ({
    loadSeed,
    saved,
  }: {
    loadSeed?: () => Promise<DocNode>;
    saved?: DocNode;
  }) => {
    const s = section({
      replacesPartKey: 'location',
      ...(saved && { contentJson: JSON.stringify(saved) }),
    });
    const [draft, setDraft] = useState<SectionDraft>({
      title: s.title,
      doc: parseSectionDoc(s.contentJson),
      startNewPage: true,
      orientation: 'Portrait',
    });
    // as the page decides it
    const dirty =
      draft.title.trim() !== s.title || !sameDoc(draft.doc, parseSectionDoc(s.contentJson));
    return (
      <CustomSectionPane
        appraisalId="A1"
        section={s}
        item={item(2)}
        draft={draft}
        dirty={dirty}
        readOnly={false}
        replacesTitle="Location"
        photos={[]}
        onDraft={patch => setDraft(d => ({ ...d, ...patch }))}
        onDeleted={onDeleted}
        loadSeed={loadSeed}
      />
    );
  };
  const menu = (user: ReturnType<typeof render>['user']) =>
    user.click(screen.getByRole('button', { name: 'System text' }));

  it('reloads the system text into the editor, unsaved, and Undo brings the old text back', async () => {
    const loadSeed = vi.fn().mockResolvedValue(FRESH);
    const { user } = render(<Replacement loadSeed={loadSeed} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await menu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Reload the system text' }));
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveTextContent('Fresh system text'));
    expect(loadSeed).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Old body/)).toBeNull();
    // nothing was sent; it shows as unsaved
    expect(api.put).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    // one edit: Undo gives the old content back
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveTextContent('Old body'));
    // saving sends what is in the editor (the undo left it changed from the saved doc, so it asks first)
    await menu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Reload the system text' }));
    await user.click(await screen.findByText('Replace'));
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveTextContent('Fresh system text'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const body = api.put.mock.calls[0][1];
    expect(JSON.parse(body.contentJson).content[1]).toMatchObject({
      content: [{ text: 'Fresh system text' }],
    });
  });

  it('a table-heavy replacement reloads as one step: one Undo gives back exactly the saved doc, and it is clean', async () => {
    const t = (x: string) => ({ type: 'text', text: x });
    const cell = (x: string, w: number) => ({
      type: 'tableCell',
      attrs: { colspan: 1, rowspan: 1, colwidth: [w] },
      content: [{ type: 'paragraph', content: [t(x)] }],
    });
    const table = (...texts: string[]): DocNode => ({
      type: 'table',
      content: [{ type: 'tableRow', content: texts.map(x => cell(x, 120)) }],
    });
    const head = { type: 'heading', attrs: { level: 1 }, content: [t('Location')] };
    // it ends with a table: the editor adds an empty paragraph after it that the saved doc does not have
    const saved: DocNode = {
      type: 'doc',
      content: [head, { type: 'paragraph', content: [t('Old body')] }, table('a', 'b')],
    };
    const seed: DocNode = {
      type: 'doc',
      content: [head, table('c', 'd'), table('e', 'f'), table('g', 'h')],
    };
    const { user } = render(<Replacement saved={saved} loadSeed={() => Promise.resolve(seed)} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await menu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Reload the system text' }));
    await waitFor(() => expect(document.querySelectorAll('table')).toHaveLength(3));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(document.querySelectorAll('table')).toHaveLength(1));
    expect(screen.getByRole('textbox')).toHaveTextContent('Old body');
    // clean again, and nothing more to undo
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
    expect(screen.queryByText('Unsaved changes')).toBeNull();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });

  it('reload is one closed step even after typing and with ragged tables: one Undo returns the doc as it was, the next the one before', async () => {
    const t = (x: string) => ({ type: 'text', text: x });
    const cell = (x: string, extra: Record<string, unknown> = {}) => ({
      type: 'tableCell',
      attrs: { colspan: 1, rowspan: 1, colwidth: null, ...extra },
      content: [{ type: 'paragraph', content: [t(x)] }],
    });
    // a short row and a span that does not add up: the table plugin mends these (adds cells) when it sees them
    const ragged = (tag: string): DocNode => ({
      type: 'table',
      content: [
        { type: 'tableRow', content: [cell(tag + 'a'), cell(tag + 'b'), cell(tag + 'c')] },
        { type: 'tableRow', content: [cell(tag + 'd'), cell(tag + 'e')] },
        { type: 'tableRow', content: [cell(tag + 'f', { rowspan: 2 }), cell(tag + 'g')] },
      ],
    });
    const head = { type: 'heading', attrs: { level: 1 }, content: [t('Location')] };
    // saved from a seed that was mended when it was made (as every seed is now)
    const saved = settled(
      {
        type: 'doc',
        content: [head, { type: 'paragraph', content: [t('Old body')] }, ragged('s')],
      },
      false,
    );
    const seed = settled(
      { type: 'doc', content: [head, ragged('r'), ragged('q'), ragged('p')] },
      false,
    );
    const cells = () => document.querySelectorAll('td, th').length;
    const { user } = render(<Replacement saved={saved} loadSeed={() => Promise.resolve(seed)} />);
    focusEditor();
    paste('typed ');
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveTextContent('typed'));
    const before = cells();
    const beforeText = screen.getByRole('textbox').textContent;
    await menu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Reload the system text' }));
    await user.click(await screen.findByText('Replace')); // there are unsaved edits
    await waitFor(() => expect(screen.getByRole('textbox')).not.toHaveTextContent('Old body'));
    expect(cells()).toBeGreaterThan(before);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveTextContent('Old body'));
    expect(screen.getByRole('textbox').textContent).toBe(beforeText); // the typing is still there: reload was not joined to it
    expect(cells()).toBe(before);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.getByRole('textbox')).not.toHaveTextContent('typed'));
  });

  it('asks first when there are unsaved edits, and leaves the editor alone on Cancel', async () => {
    const loadSeed = vi.fn().mockResolvedValue(FRESH);
    const { user } = render(<Replacement loadSeed={loadSeed} />);
    focusEditor();
    paste('Edited ');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await menu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Reload the system text' }));
    expect(await screen.findByText(/Your unsaved edits will be replaced/)).toBeInTheDocument();
    expect(loadSeed).not.toHaveBeenCalled();
    await user.click(screen.getByText(i18n.t('common:actions.cancel')));
    expect(loadSeed).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox')).not.toHaveTextContent('Fresh system text');
    // and replaces it once confirmed
    await menu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Reload the system text' }));
    await user.click(await screen.findByText('Replace'));
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveTextContent('Fresh system text'));
    expect(loadSeed).toHaveBeenCalledTimes(1);
  });

  it('says so when the system text cannot be loaded, and changes nothing', async () => {
    const loadSeed = vi.fn().mockRejectedValue(new Error('500'));
    const { user } = render(
      <>
        <Toaster />
        <Replacement loadSeed={loadSeed} />
      </>,
    );
    await menu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Reload the system text' }));
    expect(await screen.findByText('Could not load the system text')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveTextContent('Old body');
  });

  it('keeps the editor as it is, and clean, when the seed is empty (only a title, or nothing at all)', async () => {
    const empties: DocNode[] = [
      {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Location' }] },
          { type: 'paragraph' },
        ],
      },
      {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Location' }] },
        ],
      },
      { type: 'doc', content: [] },
    ];
    toast.remove(); // none left over from another test
    for (const empty of empties) {
      const loadSeed = vi.fn().mockResolvedValue(empty);
      const { user, unmount } = render(
        <>
          <Toaster />
          <Replacement loadSeed={loadSeed} />
        </>,
      );
      await menu(user);
      await user.click(screen.getByRole('menuitem', { name: 'Reload the system text' }));
      expect(await screen.findByText('Could not load the system text')).toBeInTheDocument();
      expect(loadSeed).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('textbox')).toHaveTextContent('Old body');
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled(); // still clean
      expect(screen.queryByText('Unsaved changes')).toBeNull();
      unmount();
      toast.remove();
    }
  });

  it('a seed with only a table, a list or a checkbox below the title is not empty', async () => {
    const withTable: DocNode = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Location' }] },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [{ type: 'tableCell', content: [{ type: 'paragraph' }] }],
            },
          ],
        },
      ],
    };
    const { user } = render(<Replacement loadSeed={() => Promise.resolve(withTable)} />);
    await menu(user);
    await user.click(screen.getByRole('menuitem', { name: 'Reload the system text' }));
    await waitFor(() => expect(document.querySelector('table')).not.toBeNull());
  });

  it('leaves the reload item out without loadSeed, and "go back" is still there', async () => {
    const { user } = render(<Replacement />);
    await menu(user);
    expect(screen.queryByRole('menuitem', { name: 'Reload the system text' })).toBeNull();
    expect(
      screen.getByRole('menuitem', { name: 'Go back to the system data' }),
    ).toBeInTheDocument();
  });

  it('is not offered when read-only', () => {
    render(
      <Harness s={section({ replacesPartKey: 'location' })} replacesTitle="Location" readOnly />,
    );
    expect(screen.queryByRole('button', { name: 'System text' })).toBeNull();
  });
});
