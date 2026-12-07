import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { fireEvent, render, screen, within } from '@/test/test-utils';
import type { AppraisalAppendixDto } from '../../types/documentChecklist';
import type { OutlineAppendixGroup } from '../../api/reportBook';
import AppendixBookView, {
  type AppendixBookViewProps,
  type PhotoTopicRow,
} from './AppendixBookView';

const doc = (id: string, fileName: string, mimeType: string, seq = 1) => ({
  id,
  galleryPhotoId: `g-${id}`,
  documentId: `d-${id}`,
  displaySequence: seq,
  fileName,
  filePath: null,
  fileExtension: fileName.split('.').pop() ?? null,
  mimeType,
  fileSizeBytes: 1,
});
const group = (
  id: string,
  code: string,
  sortOrder: number,
  layoutColumns: number,
  documents: ReturnType<typeof doc>[],
): AppraisalAppendixDto => ({
  id,
  appendixTypeId: `t-${id}`,
  appendixTypeCode: code,
  appendixTypeName: code,
  sortOrder,
  layoutColumns,
  documents,
});

// sortOrder says A, B, C; the book prints C, A, B. D has no files.
const APPENDICES = [
  group('a', 'LAND_MAP', 1, 2, [doc('a1', 'map.png', 'image/png')]),
  group('b', 'LAND_PLAN', 2, 1, [doc('b1', 'plan.pdf', 'application/pdf')]),
  group('c', 'PHOTO_SPOT', 3, 3, [
    doc('c1', 'spot-2.jpg', 'image/jpeg', 2),
    doc('c2', 'spot-1.jpg', 'image/jpeg', 1),
  ]),
  group('d', 'CITY_PLAN', 4, 1, []),
];
const PAGES: OutlineAppendixGroup[] = [
  { appendixId: 'c', startPage: 21, pageCount: 3, pageLabel: '21', endPageLabel: '23' },
  { appendixId: 'a', startPage: 24, pageCount: 1, pageLabel: '24', endPageLabel: '24' },
  { appendixId: 'b', startPage: null, pageCount: null, pageLabel: null, endPageLabel: null },
];

const TOPIC: PhotoTopicRow = {
  id: 'tp1',
  topicName: 'Collateral photos',
  sortOrder: 1,
  displayColumns: 2,
  photos: [
    { id: 'ph1', documentId: 'dph1', label: 'front.jpg' },
    { id: 'ph2', documentId: 'dph2', label: 'side.jpg' },
  ],
};
const WITH_TOPIC: OutlineAppendixGroup[] = [
  {
    kind: 'photoTopic',
    appendixId: null,
    topicId: 'tp1',
    title: 'รูปถ่ายหลักประกัน',
    startPage: 21,
    pageCount: 3,
    pageLabel: '21',
    endPageLabel: '23',
  },
  ...PAGES.map(g => ({ ...g, kind: 'appendix' as const })),
];

const setup = (props: Partial<AppendixBookViewProps> = {}) => {
  const fns = {
    onChoose: vi.fn(),
    onAddFiles: vi.fn(),
    onLayoutChange: vi.fn(),
    onTopicLayoutChange: vi.fn(),
    onView: vi.fn(),
    onEdit: vi.fn(),
    onRemove: vi.fn(),
    onDropFiles: vi.fn(),
  };
  const utils = render(
    <AppendixBookView
      title="Appendix"
      appendices={APPENDICES}
      typeName={a => a.appendixTypeName}
      pages={PAGES}
      photosHref="/appraisals/A1/property?tab=photos"
      readOnly={false}
      {...fns}
      {...props}
    />,
  );
  return { ...utils, ...fns };
};

describe('AppendixBookView', () => {
  it('lists the groups in print order with their page ranges, and the empty type as a chip', () => {
    setup();
    const names = screen.getAllByText(/^(LAND_MAP|LAND_PLAN|PHOTO_SPOT)$/).map(e => e.textContent);
    expect(names).toEqual(['PHOTO_SPOT', 'LAND_MAP', 'LAND_PLAN']);
    expect(screen.getByText('p. 21–23')).toBeInTheDocument();
    expect(screen.getByText('p. 24')).toBeInTheDocument();
    // LAND_PLAN has no page numbers yet: no range is invented
    expect(screen.getAllByText(/^p\. /)).toHaveLength(2);
    expect(screen.getByText('3 groups · 4 files', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Types without files (1): click to add')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ CITY_PLAN' })).toBeInTheDocument();
  });

  it('falls back to the appendices own order when the outline has no groups', () => {
    setup({ pages: undefined });
    const rows = screen.getAllByRole('radiogroup');
    expect(rows).toHaveLength(3);
    expect(screen.queryByText(/^p\. /)).not.toBeInTheDocument();
    expect(
      within(rows[0].closest('div[class*="border-b"]') as HTMLElement).getByText('LAND_MAP'),
    ).toBeInTheDocument();
  });

  it('orders a group files by their sequence and tells PDF groups from image groups', () => {
    setup();
    const labels = screen.getAllByRole('button', { name: /^spot-/ }).map(b => b.title);
    expect(labels).toEqual(['spot-1.jpg', 'spot-2.jpg']);
    expect(screen.getByRole('button', { name: 'plan.pdf' })).toHaveTextContent('PDF');
    expect(
      screen.getByText('LAND_PLAN · 1 PDF file · PDF pages follow this group in the frame'),
    ).toBeInTheDocument();
  });

  it('marks the current layout and changes it', async () => {
    const { user, onLayoutChange } = setup();
    const photo = within(screen.getAllByRole('radiogroup')[0]);
    expect(photo.getByRole('radio', { name: '3 per row' })).toBeChecked();
    await user.click(photo.getByRole('radio', { name: '1 per row' }));
    expect(onLayoutChange).toHaveBeenCalledWith(APPENDICES[2], 1);
  });

  it('adds files from the header, the row button and the chip', async () => {
    const { user, onChoose, onAddFiles } = setup();
    await user.click(screen.getByRole('button', { name: 'Add Files' }));
    await user.click(screen.getByRole('button', { name: 'Add a file to LAND_MAP' }));
    await user.click(screen.getByRole('button', { name: '+ CITY_PLAN' }));
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onAddFiles.mock.calls).toEqual([['a'], ['d']]);
  });

  it('opens, edits (images only) and removes a file', async () => {
    const { user, onView, onEdit, onRemove } = setup();
    await user.click(screen.getByRole('button', { name: 'map.png' }));
    expect(onView).toHaveBeenCalledWith('d-a1');
    expect(screen.getAllByRole('button', { name: 'Edit image' })).toHaveLength(3); // not the PDF
    await user.click(screen.getAllByRole('button', { name: 'Edit image' })[2]);
    expect(onEdit).toHaveBeenCalledWith('a', expect.objectContaining({ id: 'a1' }));
    await user.click(screen.getByRole('button', { name: 'Remove plan.pdf' }));
    expect(onRemove).toHaveBeenCalledWith('b', 'b1');
  });

  it('hands dropped files to the group they land on', () => {
    const { onDropFiles } = setup();
    const row = screen.getByText('LAND_MAP').closest('div[class*="border-b"]') as HTMLElement;
    const file = new File(['x'], 'extra.png', { type: 'image/png' });
    fireEvent.drop(row, { dataTransfer: { types: ['Files'], files: [file] } });
    expect(onDropFiles).toHaveBeenCalledWith([file], 'a');
  });

  it('is view-only when read-only: no add, edit, remove or chips, and the layout is locked', async () => {
    const { user, onView } = setup({ readOnly: true });
    expect(screen.queryByRole('button', { name: /Add Files|Add a file to|^\+ / })).toBeNull();
    expect(screen.queryByText(/Types without files/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit image|^Remove / })).toBeNull();
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'map.png' }));
    expect(onView).toHaveBeenCalled();
  });

  describe('Photos-tab topics', () => {
    it('prints the topic where the outline lists it, with its own heading, photos and pages', () => {
      setup({ topics: [TOPIC], pages: WITH_TOPIC });
      const names = screen
        .getAllByText(/^(รูปถ่ายหลักประกัน|LAND_MAP|LAND_PLAN|PHOTO_SPOT)$/)
        .map(e => e.textContent);
      expect(names).toEqual(['รูปถ่ายหลักประกัน', 'PHOTO_SPOT', 'LAND_MAP', 'LAND_PLAN']);
      expect(
        screen.getByText('From the Photos tab · 2 photos · printed before the other groups'),
      ).toBeInTheDocument();
      expect(screen.getAllByText('p. 21–23')).toHaveLength(2); // the topic and PHOTO_SPOT here
      expect(screen.getByRole('button', { name: 'front.jpg' })).toBeInTheDocument();
      expect(screen.getByText('4 groups · 6 files', { exact: false })).toBeInTheDocument();
    });

    it('edits the topic in the Photos tab and sets its photos per row', async () => {
      const { user, onTopicLayoutChange } = setup({ topics: [TOPIC], pages: WITH_TOPIC });
      expect(screen.getByRole('link', { name: 'Edit in the Photos tab' })).toHaveAttribute(
        'href',
        '/appraisals/A1/property?tab=photos',
      );
      const picker = within(screen.getAllByRole('radiogroup')[0]);
      expect(picker.getByRole('radio', { name: '2 per row' })).toBeChecked();
      await user.click(picker.getByRole('radio', { name: '3 per row' }));
      expect(onTopicLayoutChange).toHaveBeenCalledWith(TOPIC, 3);
    });

    it('has no remove, edit or add on a topic photo, and none of it when read-only', () => {
      setup({ topics: [TOPIC], pages: WITH_TOPIC, readOnly: true });
      expect(screen.queryByRole('link', { name: 'Edit in the Photos tab' })).toBeNull();
      expect(screen.getByRole('button', { name: 'side.jpg' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Remove side.jpg' })).toBeNull();
    });

    it('leaves a topic out when the outline lists others but not it', () => {
      setup({ topics: [TOPIC], pages: PAGES }); // the outline has no entry for the topic
      expect(screen.queryByText('From the Photos tab', { exact: false })).toBeNull();
    });

    it('puts the topics first, by their order, then the appendices, when there is no outline', () => {
      const second = { ...TOPIC, id: 'tp2', topicName: 'Second topic', sortOrder: 2 };
      setup({ topics: [second, TOPIC], pages: undefined });
      const names = screen
        .getAllByText(/^(Collateral photos|Second topic|LAND_MAP|LAND_PLAN|PHOTO_SPOT)$/)
        .map(e => e.textContent);
      expect(names).toEqual([
        'Collateral photos',
        'Second topic',
        'LAND_MAP',
        'LAND_PLAN',
        'PHOTO_SPOT',
      ]);
    });
  });

  describe('replace', () => {
    it('shows "Write my own" in the header when the part can be replaced, and calls it', async () => {
      const onReplace = vi.fn();
      const { user } = setup({ onReplace });
      await user.click(screen.getByRole('button', { name: 'Write my own' }));
      expect(onReplace).toHaveBeenCalledTimes(1);
    });

    it('has none when it cannot be replaced, or when read-only', () => {
      const { unmount } = setup();
      expect(screen.queryByRole('button', { name: 'Write my own' })).toBeNull();
      unmount();
      setup({ onReplace: vi.fn(), readOnly: true });
      expect(screen.queryByRole('button', { name: 'Write my own' })).toBeNull();
    });
  });

  it('keeps its header (title, Write my own, Add Files) outside the scrolling list of groups', () => {
    setup({ onReplace: vi.fn() });
    const heading = screen.getByRole('heading', { name: 'Appendix' });
    const scroller = screen.getByText('PHOTO_SPOT').closest('.overflow-y-auto');
    expect(scroller).not.toBeNull();
    expect(scroller).not.toContainElement(heading);
    expect(scroller).not.toContainElement(screen.getByRole('button', { name: 'Add Files' }));
  });

  it('works for an appendix with nothing in it and no pages: the empty types to add to, no "undefined"', async () => {
    const empty = ['A', 'B', 'C'].map((c, i) => group(`e${i}`, `TYPE_${c}`, i, 1, []));
    const { user, onAddFiles } = setup({ appendices: empty, pages: undefined, topics: [] });
    expect(screen.getByText('No appendix files yet')).toBeInTheDocument();
    expect(screen.getByText('Types without files (3): click to add')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/undefined|NaN/);
    await user.click(screen.getByRole('button', { name: '+ TYPE_B' }));
    expect(onAddFiles).toHaveBeenCalledWith('e1');
  });
});
