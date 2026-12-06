import { useEffect, useId, useMemo, useRef, type ReactNode } from 'react';
import type { EditorState } from '@tiptap/pm/state';
import { type Editor, EditorContent, useEditor, useEditorState } from '@tiptap/react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import type { GalleryImage } from '../../types/gallery';
import Icon from '@shared/components/Icon';
import { type Align, BODY_PT, FONT_SIZES, type DocNode, sanitizeDoc } from './sectionDoc';
import {
  editorPasteProps,
  effectiveAlign,
  isInside,
  sectionExtensions,
  tableAround,
} from './sectionExtensions';
import { GalleryPicker, ValuePicker } from './EditorPickers';
import { ColorPicker, MenuPicker } from './EditorMenus';
import PageSheet from './PageSheet';
import type { SheetZoom } from './sheetZoom';
import type { Orientation } from './pageLayout';

import { captionOf } from './partMeta';

interface SectionEditorProps {
  appraisalId: string | undefined;
  /** Read once, when the editor is made: the pane remounts per section. */
  initialDoc: DocNode;
  /** Every change, already cleaned to the whitelist. */
  onChange: (doc: DocNode) => void;
  readOnly: boolean;
  photos: GalleryImage[];
  /** The part number shown before the title line ("5."); none for a part without one. */
  number?: string;
  /** The title line is empty: say so under the toolbar. */
  titleMissing?: boolean;
  /** False for an untitled page: the doc has no title line. Read once, like `initialDoc`. */
  titled?: boolean;
  /** The paper the section prints on: the writing surface follows it. */
  orientation?: Orientation;
  /** The editor, once it exists (and null when it goes): for what only the pane can ask, like loading a text into it. */
  onEditor?: (editor: Editor | null) => void;
  /** Draw the page's running header and footer (the book's cover has neither). */
  runningBands?: boolean;
  /** The zoom of the sheet, kept by whoever draws the zoom control. */
  zoom?: SheetZoom;
  onFit?: (fitScale: number) => void;
}

const ToolButton = ({
  label,
  active,
  disabled,
  hint,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  /** Why it is off, shown as a tooltip while it is (a disabled button takes no hover of its own). */
  hint?: string;
  onClick: () => void;
  children?: ReactNode;
}) => (
  <span title={disabled ? hint : undefined} className="inline-flex">
    <button
      type="button"
      aria-label={label}
      // an icon-only button is named by its tooltip
      title={children ? label : undefined}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={e => e.preventDefault()}
      onClick={onClick}
      className={clsx(
        'h-7 min-w-7 shrink-0 cursor-pointer whitespace-nowrap rounded-md px-2 text-xs text-(--palette-ink) hover:bg-(--palette-surface-3) disabled:pointer-events-none disabled:opacity-40',
        active && 'bg-(--palette-accent-wash) font-semibold text-(--palette-accent-ink)',
      )}
    >
      {children ?? label}
    </button>
  </span>
);

const Group = ({ children }: { children: ReactNode }) => (
  <div role="group" className="flex items-center gap-0.5">
    {children}
  </div>
);

const Glyph = ({ name }: { name: string }) => (
  <Icon name={name} style="regular" className="size-3.5" />
);

const ALIGNS: { value: Align; icon: string }[] = [
  { value: 'left', icon: 'align-left' },
  { value: 'center', icon: 'align-center' },
  { value: 'right', icon: 'align-right' },
  { value: 'justify', icon: 'align-justify' },
];
/** The size dropdown: the presets, with the book's body size (the default, `fontSize` null) among them. */
const SIZE_OPTIONS: { size: (typeof FONT_SIZES)[number] | null; pt: number }[] = [
  ...FONT_SIZES.map(size => ({ size, pt: parseFloat(size) })),
  { size: null, pt: BODY_PT },
].sort((a, b) => a.pt - b.pt);

/** Does the table the caret is in start with a header row? */
const hasHeaderRow = (state: EditorState): boolean => {
  const { $from } = state.selection;
  for (let d = $from.depth; d >= 0; d--) {
    if ($from.node(d).type.name === 'table') {
      return $from.node(d).firstChild?.firstChild?.type.name === 'tableHeader';
    }
  }
  return false;
};

// The editing surface: the book's own typography for a custom section (book-custom-styles.html and
// book-flow-styles.html in the report templates), in the units the PDF uses, so the lines wrap where
// the PDF wraps them. Arbitrary variants, because TipTap owns the DOM it draws.
const SURFACE = [
  'text-[10.5pt] leading-[1.75] text-black [&_.ProseMirror]:flow-root [&_.ProseMirror]:outline-none',
  '[&_p]:m-0 [&_p]:mb-[6px] [&_p]:pt-[2px] [&_p]:whitespace-pre-wrap [&_p]:[overflow-wrap:anywhere]',
  // body headings: .bk-h2 (level 1) and .bk-h2.sub (level 2)
  '[&_h1:not(.rb-title)]:mt-3 [&_h1:not(.rb-title)]:mb-1 [&_h1:not(.rb-title)]:pt-[2px] [&_h1:not(.rb-title)]:text-[11pt] [&_h1:not(.rb-title)]:font-bold',
  '[&_h2]:mt-2 [&_h2]:mb-1 [&_h2]:pt-[2px] [&_h2]:text-[10.5pt] [&_h2]:font-bold',
  // the title line (the first node): .bk-h1, centred, the part number before it
  '[&_.rb-title]:mb-4 [&_.rb-title]:flex [&_.rb-title]:justify-center [&_.rb-title]:gap-[10px] [&_.rb-title]:text-center [&_.rb-title]:text-[13pt] [&_.rb-title]:font-bold',
  // a title that is in the contents but not printed in the body: muted, and says so
  '[&_.rb-title-hidden]:text-gray-400 [&_.rb-title-hidden:not(.rb-empty)]:after:self-center [&_.rb-title-hidden:not(.rb-empty)]:after:text-xs [&_.rb-title-hidden:not(.rb-empty)]:after:font-normal [&_.rb-title-hidden:not(.rb-empty)]:after:content-[attr(data-hidden-note)]',
  '[&_.rb-title[data-number]]:before:content-[attr(data-number)] [&_.rb-title.rb-empty]:after:font-normal [&_.rb-title.rb-empty]:after:text-gray-400 [&_.rb-title.rb-empty]:after:content-[attr(data-placeholder)]',
  // a placeholder, drawn from the node's data-placeholder (taken off as soon as the node is touched)
  '[&_p.rb-empty]:before:pointer-events-none [&_p.rb-empty]:before:float-left [&_p.rb-empty]:before:h-0 [&_p.rb-empty]:before:text-gray-400 [&_p.rb-empty]:before:content-[attr(data-placeholder)]',
  // the short form's tick box (.bx), the dotted underline (ไข่ปลา) and the grey section bar (.bar)
  '[&_.rb-checkbox]:mr-[1.6mm] [&_.rb-checkbox]:inline-block [&_.rb-checkbox]:size-[3.1mm] [&_.rb-checkbox]:cursor-pointer [&_.rb-checkbox]:border-[0.8px] [&_.rb-checkbox]:border-black [&_.rb-checkbox]:bg-white [&_.rb-checkbox]:align-[-0.1em]',
  "[&_.rb-checkbox[data-checked='true']]:bg-[linear-gradient(to_top_right,transparent_calc(50%-.7px),#000_calc(50%-.7px),#000_calc(50%+.7px),transparent_calc(50%+.7px)),linear-gradient(to_bottom_right,transparent_calc(50%-.7px),#000_calc(50%-.7px),#000_calc(50%+.7px),transparent_calc(50%+.7px))]",
  // a dotted line under the text, as the book's .fill / .tx draw it (border-bottom, so it shows under a run of blanks and on every wrapped line)
  '[&_.rb-dotted]:border-b-[1.5px] [&_.rb-dotted]:border-dotted [&_.rb-dotted]:border-current [&_.rb-dotted]:whitespace-pre-wrap',
  '[&_[data-bar]]:mt-[3px] [&_[data-bar]]:mb-[2px] [&_[data-bar]]:border-l-[3px] [&_[data-bar]]:border-[#666] [&_[data-bar]]:bg-[#e4e4e4] [&_[data-bar]]:px-[6px] [&_[data-bar]]:pt-[2px] [&_[data-bar]]:text-[10.5pt] [&_[data-bar]]:font-bold',
  '[&_ul]:mb-[6px] [&_ul]:list-disc [&_ul]:pl-[22px] [&_ol]:mb-[6px] [&_ol]:list-decimal [&_ol]:pl-[22px] [&_li]:pt-[2px] [&_li>p]:m-0 [&_li>p]:p-0',
  // indent: the first line only, 1.25 cm a level, as in the book
  "[&_p[data-indent='1']]:indent-[1.25cm] [&_p[data-indent='2']]:indent-[2.5cm] [&_p[data-indent='3']]:indent-[3.75cm] [&_p[data-indent='4']]:indent-[5cm]",
  // table.vt / table.cs-t
  '[&_table]:mt-1 [&_table]:mb-2 [&_table]:w-full [&_table]:table-fixed [&_table]:border-collapse [&_table]:text-[9.5pt]',
  '[&_td]:relative [&_td]:border [&_td]:border-black [&_td]:px-[6px] [&_td]:py-[2px] [&_td]:pt-[3px] [&_td]:align-top [&_td]:[overflow-wrap:anywhere] [&_th]:relative [&_th]:border [&_th]:border-black [&_th]:bg-[#e7e7e7] [&_th]:px-[6px] [&_th]:py-[2px] [&_th]:pt-[3px] [&_th]:text-center [&_th]:font-bold [&_th]:align-top [&_th]:[overflow-wrap:anywhere]',
  '[&_td_p]:m-0 [&_td_p]:p-0 [&_th_p]:m-0 [&_th_p]:p-0',
  // a table without borders (rows of label : value): a faint dashed guide while editing, the .vk look
  '[&_.rb-borderless_table]:text-[10.5pt] [&_.rb-borderless_td]:border-dashed [&_.rb-borderless_td]:border-gray-200 [&_.rb-borderless_td]:px-0 [&_.rb-borderless_td]:py-0 [&_.rb-borderless_th]:border-dashed [&_.rb-borderless_th]:border-gray-200 [&_.rb-borderless_th]:bg-transparent [&_.rb-borderless_th]:px-0 [&_.rb-borderless_th]:text-left [&_.rb-borderless_th]:font-normal',
  // a compact table: the renderer's `.cs table.cs-t.cs-compact` (book-custom-styles.html): 8pt, line-height 1.3, cell padding
  // 2px 3px on all four sides (the base's 3px top goes); with borderless too the cells' padding is 0 3px 0 0. Literal classes (Tailwind reads the source).
  '[&_.rb-compact_table]:text-[8pt] [&_.rb-compact_table]:leading-[1.3] [&_.rb-compact_td]:px-[3px] [&_.rb-compact_td]:py-[2px] [&_.rb-compact_td]:pt-[2px] [&_.rb-compact_th]:px-[3px] [&_.rb-compact_th]:py-[2px] [&_.rb-compact_th]:pt-[2px]',
  '[&_.rb-borderless.rb-compact_td]:py-0 [&_.rb-borderless.rb-compact_td]:pt-0 [&_.rb-borderless.rb-compact_td]:pr-[3px] [&_.rb-borderless.rb-compact_td]:pl-0 [&_.rb-borderless.rb-compact_th]:py-0 [&_.rb-borderless.rb-compact_th]:pt-0 [&_.rb-borderless.rb-compact_th]:pr-[3px] [&_.rb-borderless.rb-compact_th]:pl-0',
  '[&_.ProseMirror[contenteditable=false]_.rb-borderless_td]:border-transparent [&_.ProseMirror[contenteditable=false]_.rb-borderless_th]:border-transparent',
  '[&_.selectedCell]:bg-(--palette-accent-wash) [&_.column-resize-handle]:pointer-events-none [&_.column-resize-handle]:absolute [&_.column-resize-handle]:-right-0.5 [&_.column-resize-handle]:bottom-0 [&_.column-resize-handle]:top-0 [&_.column-resize-handle]:z-10 [&_.column-resize-handle]:w-1 [&_.column-resize-handle]:bg-(--palette-accent) [&_.resize-cursor]:cursor-col-resize',
  // photos: .cs-img / .cs-fig (the picture is a real <img>: its own height up to the book's limit, or the width chosen)
  '[&_.rb-image-row]:mt-[6px] [&_.rb-image-row]:mb-2 [&_.rb-image-row]:grid [&_.rb-image-row]:items-start [&_.rb-image-row]:gap-2',
  "[&_.rb-image-row[data-columns='1']]:grid-cols-1 [&_.rb-image-row[data-columns='2']]:grid-cols-2 [&_.rb-image-row[data-columns='3']]:grid-cols-3",
  '[&_.rb-figure]:m-0 [&_.rb-figure]:flex [&_.rb-figure]:min-w-0 [&_.rb-figure]:flex-col [&_.rb-figure]:items-center',
  '[&_.rb-figure-img]:mx-auto [&_.rb-figure-img]:block [&_.rb-figure-img]:h-auto [&_.rb-figure-img]:max-w-full [&_.rb-figure-img]:border [&_.rb-figure-img]:border-gray-300 [&_.rb-figure-img]:bg-gray-100 [&_.rb-figure-img]:object-contain',
  // a picture in a table cell, as the renderer prints it (`.cs-fig-cell`): centred, never wider than the cell, picture up to 420px high;
  // a resized one is a figure N% of the cell wide with the picture filling it (the caption wraps within)
  '[&_td_.rb-figure]:mx-auto [&_td_.rb-figure]:my-[2px] [&_td_.rb-figure]:max-w-full [&_th_.rb-figure]:mx-auto [&_th_.rb-figure]:my-[2px] [&_th_.rb-figure]:max-w-full [&_td_.rb-figure-img]:max-h-[420px] [&_th_.rb-figure-img]:max-h-[420px]',
  // a picture placed left or right in its slot or cell, the caption with it (the renderer's cs-fig-l / cs-fig-r; centre has no mark)
  // the slot a dragged picture would take in a row: a bar in the gap before or after the picture it is dropped beside
  "[&_.rb-drop-before]:relative [&_.rb-drop-after]:relative [&_.rb-drop-before]:before:absolute [&_.rb-drop-before]:before:-left-[6px] [&_.rb-drop-before]:before:inset-y-0 [&_.rb-drop-before]:before:w-[3px] [&_.rb-drop-before]:before:rounded [&_.rb-drop-before]:before:bg-(--palette-accent) [&_.rb-drop-before]:before:content-[''] [&_.rb-drop-after]:after:absolute [&_.rb-drop-after]:after:-right-[6px] [&_.rb-drop-after]:after:inset-y-0 [&_.rb-drop-after]:after:w-[3px] [&_.rb-drop-after]:after:rounded [&_.rb-drop-after]:after:bg-(--palette-accent) [&_.rb-drop-after]:after:content-['']",
  "[&_.rb-figure[data-align='left']]:items-start [&_.rb-figure[data-align='left']]:justify-self-start [&_.rb-figure[data-align='left']]:text-left [&_.rb-figure[data-align='left']_.rb-figure-img]:mx-0 [&_.rb-figure[data-align='left']_figcaption]:text-left [&_td_.rb-figure[data-align='left']]:ml-0 [&_td_.rb-figure[data-align='left']]:mr-auto [&_th_.rb-figure[data-align='left']]:ml-0 [&_th_.rb-figure[data-align='left']]:mr-auto",
  "[&_.rb-figure[data-align='right']]:items-end [&_.rb-figure[data-align='right']]:justify-self-end [&_.rb-figure[data-align='right']]:text-right [&_.rb-figure[data-align='right']_.rb-figure-img]:mx-0 [&_.rb-figure[data-align='right']_figcaption]:text-right [&_td_.rb-figure[data-align='right']]:ml-auto [&_td_.rb-figure[data-align='right']]:mr-0 [&_th_.rb-figure[data-align='right']]:ml-auto [&_th_.rb-figure[data-align='right']]:mr-0",
  '[&_td_.rb-figure[data-w]]:w-(--rb-w) [&_th_.rb-figure[data-w]]:w-(--rb-w) [&_td_.rb-figure[data-w]_.rb-figure-img]:w-full! [&_th_.rb-figure[data-w]_.rb-figure-img]:w-full!',
  "[&_.rb-image-row[data-columns='1']_.rb-fit]:max-h-[420px] [&_.rb-image-row[data-columns='2']_.rb-fit]:max-h-[300px] [&_.rb-image-row[data-columns='3']_.rb-fit]:max-h-[210px]",
  // a photo that will not load: a quiet box with its caption, not a blank one
  '[&_.rb-figure-broken_.rb-figure-img]:min-h-24 [&_.rb-figure-broken_.rb-figure-img]:min-w-24 [&_.rb-figure-broken_.rb-figure-img]:border-dashed [&_.rb-figure-broken_.rb-figure-img]:text-xs [&_.rb-figure-broken_.rb-figure-img]:text-gray-500',
  '[&_figcaption]:mt-[2px] [&_figcaption]:self-stretch [&_figcaption]:pt-[2px] [&_figcaption]:text-center [&_figcaption]:text-[9pt] [&_figcaption]:text-[#444]',
  '[&_.rb-page-break]:relative [&_.rb-page-break]:my-4 [&_.rb-page-break]:h-0 [&_.rb-page-break]:border-t [&_.rb-page-break]:border-dashed [&_.rb-page-break]:border-gray-400',
  '[&_.rb-page-break]:after:absolute [&_.rb-page-break]:after:left-1/2 [&_.rb-page-break]:after:-top-2.5 [&_.rb-page-break]:after:-translate-x-1/2 [&_.rb-page-break]:after:bg-white [&_.rb-page-break]:after:px-2 [&_.rb-page-break]:after:text-xs [&_.rb-page-break]:after:text-gray-500 [&_.rb-page-break]:after:content-[attr(data-label)]',
  // the gap cursor (a caret before or after a picture that has no text to stand in): a blinking bar, drawn only while the editor has focus
  "[&_.ProseMirror-gapcursor]:pointer-events-none [&_.ProseMirror-gapcursor]:absolute [&_.ProseMirror-gapcursor]:hidden [&_.ProseMirror-focused_.ProseMirror-gapcursor]:block [&_.ProseMirror-gapcursor]:after:absolute [&_.ProseMirror-gapcursor]:after:-top-[2px] [&_.ProseMirror-gapcursor]:after:block [&_.ProseMirror-gapcursor]:after:w-5 [&_.ProseMirror-gapcursor]:after:animate-pulse [&_.ProseMirror-gapcursor]:after:border-t [&_.ProseMirror-gapcursor]:after:border-black [&_.ProseMirror-gapcursor]:after:content-['']",
  '[&_.ProseMirror-selectednode]:outline-2 [&_.ProseMirror-selectednode]:outline-(--palette-accent)',
].join(' ');

/**
 * The custom section's TipTap editor. Its first line is the section's title; then: paragraph / heading 1-2, bold / italic / underline, a font size
 * and colour from a short list, alignment, indent, lists, tables (rows, columns, merge, resize), gallery
 * photos (1-3 per row), a page break, and a system value inserted as plain text. Tab stays inside it;
 * Esc lets go of focus.
 */
const SectionEditor = ({
  appraisalId,
  initialDoc,
  onChange,
  readOnly,
  photos,
  number = '',
  titleMissing = false,
  titled = true,
  orientation = 'Portrait',
  onEditor,
  runningBands = true,
  zoom,
  onFit,
}: SectionEditorProps) => {
  const { t } = useTranslation('appraisal');
  const hintId = useId();
  const hintRef = useRef<HTMLParagraphElement>(null);
  const numberRef = useRef(number);
  numberRef.current = number;

  // The extension reads the photo's URL when it draws a node; the list can arrive after the editor.
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const extensions = useMemo(
    () =>
      sectionExtensions(
        {
          plain: t('reportBook.editor.pageBreakLabel'),
          landscape: t('reportBook.editor.pageBreakLabelLandscape'),
          portrait: t('reportBook.editor.pageBreakLabelPortrait'),
        },
        id => {
          const p = photosRef.current.find(x => x.id === id);
          return p ? { src: p.thumbnailSrc || p.src, fallback: p.src } : undefined;
        },
        {
          number: () => numberRef.current,
          titlePlaceholder: t('reportBook.editor.titlePlaceholder'),
          bodyPlaceholder: t('reportBook.editor.placeholder'),
          hiddenNote: t('reportBook.editor.titleHidden'),
        },
        titled,
      ),
    [t, titled],
  );

  const editor = useEditor({
    extensions,
    content: initialDoc,
    editable: !readOnly,
    editorProps: {
      ...editorPasteProps,
      // Esc is the way out (WCAG 2.1.2). Focus goes to the hint under the editor, so the next Tab
      // continues from there, past the editor; a screen reader reads the hint out.
      handleKeyDown: (view, event) => {
        if (event.key !== 'Escape' || view.composing) return false; // an IME uses Esc to cancel
        hintRef.current?.focus();
        return true;
      },
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': t('reportBook.custom.content'),
        'aria-describedby': hintId,
      },
    },
    onUpdate: ({ editor: e }) => onChange(sanitizeDoc(e.getJSON(), { untitled: !titled })),
  });

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      return {
        paragraph: e.isActive('paragraph'),
        h1: e.isActive('heading', { level: 1 }),
        h2: e.isActive('heading', { level: 2 }),
        bar: e.isActive('heading', { bar: true }),
        dotted: e.isActive('dotted'),
        bold: e.isActive('bold'),
        italic: e.isActive('italic'),
        underline: e.isActive('underline'),
        bullet: e.isActive('bulletList'),
        ordered: e.isActive('orderedList'),
        align: effectiveAlign(e.state),
        fontSize: (e.getAttributes('textStyle').fontSize as string | null | undefined) ?? null,
        color: (e.getAttributes('textStyle').color as string | null | undefined) ?? null,
        inTable: isInside(e.state, 'table'),
        // a cell or a list item holds paragraphs and lists only (the book's rule)
        nested: isInside(e.state, 'table') || isInside(e.state, 'listItem'),
        // a picture can go in a table cell (one, stacked), but not in a list item that is not in one
        inList: isInside(e.state, 'listItem') && !isInside(e.state, 'table'),
        headerRow: hasHeaderRow(e.state),
        borderless: !!tableAround(e.state)?.node.attrs.borderless,
        compact: !!tableAround(e.state)?.node.attrs.compact,
        canMerge: e.can().mergeCells(),
        canSplit: e.can().splitCell(),
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
        // the selection ends inside the title line: formatting and inserts do not apply there
        inTitle: titled && e.state.selection.to <= (e.state.doc.firstChild?.nodeSize ?? 0),
        focused: e.isFocused,
      };
    },
  });

  useEffect(() => {
    onEditor?.(editor);
    return () => onEditor?.(null);
  }, [editor, onEditor]);

  if (!editor || !state) return null;
  const off = readOnly;
  // The title line is plain text, so formatting is off while the caret is in it. An editor nobody has
  // clicked yet rests with the caret there, and its tools stay on: they then act on the body's start.
  const noFormat = off || (state.inTitle && state.focused);
  const run = () => {
    const chain = editor.chain().focus();
    return state.inTitle && !state.focused
      ? chain.setTextSelection((editor.state.doc.firstChild?.nodeSize ?? 0) + 1)
      : chain;
  };
  const styleLabel = state.inTitle
    ? t('reportBook.editor.titlePlaceholder')
    : state.bar
      ? t('reportBook.editor.bar')
      : state.h1
        ? t('reportBook.editor.heading1')
        : state.h2
          ? t('reportBook.editor.heading2')
          : t('reportBook.editor.paragraph');

  return (
    <div
      className={clsx(
        // fills the pane (at least 20rem); only the content area scrolls, so the toolbar stays put
        'flex min-h-[20rem] flex-1 flex-col rounded-xl border border-(--palette-input-edge) bg-(--palette-surface) focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20',
        off && 'bg-(--palette-surface-2)',
      )}
    >
      <div
        role="toolbar"
        aria-label={t('reportBook.editor.toolbar')}
        className={clsx(
          'flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-(--palette-line) px-2 py-1.5',
          off && 'opacity-60',
        )}
      >
        <Group>
          <ToolButton
            label={t('reportBook.editor.undo')}
            disabled={off || !state.canUndo}
            onClick={() => run().undo().run()}
          >
            <Glyph name="arrow-rotate-left" />
          </ToolButton>
          <ToolButton
            label={t('reportBook.editor.redo')}
            disabled={off || !state.canRedo}
            onClick={() => run().redo().run()}
          >
            <Glyph name="arrow-rotate-right" />
          </ToolButton>
        </Group>
        <MenuPicker
          label={<span className="min-w-14 text-left">{styleLabel}</span>}
          ariaLabel={t('reportBook.editor.style')}
          disabled={noFormat}
          items={[
            {
              key: 'p',
              label: t('reportBook.editor.paragraph'),
              checked: state.paragraph,
              onSelect: () => run().setParagraph().run(),
            },
            {
              key: 'h1',
              label: t('reportBook.editor.heading1'),
              checked: state.h1 && !state.bar,
              disabled: state.nested,
              onSelect: () => run().setNode('heading', { level: 1, bar: null }).run(),
            },
            {
              key: 'h2',
              label: t('reportBook.editor.heading2'),
              checked: state.h2 && !state.bar,
              disabled: state.nested,
              onSelect: () => run().setNode('heading', { level: 2, bar: null }).run(),
            },
            {
              key: 'bar',
              label: t('reportBook.editor.bar'),
              checked: state.bar,
              disabled: state.nested,
              onSelect: () => run().setNode('heading', { level: 2, bar: true }).run(),
            },
          ]}
        />
        <Group>
          <ToolButton
            label={t('reportBook.editor.bold')}
            active={state.bold}
            disabled={noFormat}
            onClick={() => run().toggleBold().run()}
          >
            <span className="font-bold">B</span>
          </ToolButton>
          <ToolButton
            label={t('reportBook.editor.italic')}
            active={state.italic}
            disabled={noFormat}
            onClick={() => run().toggleItalic().run()}
          >
            <span className="italic">I</span>
          </ToolButton>
          <ToolButton
            label={t('reportBook.editor.underline')}
            active={state.underline}
            disabled={noFormat}
            onClick={() => run().toggleUnderline().run()}
          >
            <span className="underline">U</span>
          </ToolButton>
          <ToolButton
            label={t('reportBook.editor.dotted')}
            active={state.dotted}
            disabled={noFormat}
            onClick={() => run().toggleDotted().run()}
          >
            <span className="underline decoration-dotted">ก</span>
          </ToolButton>
        </Group>
        <Group>
          <MenuPicker
            label={
              <span className="min-w-6 text-center tabular-nums">
                {state.fontSize ? parseFloat(state.fontSize) : BODY_PT}
              </span>
            }
            ariaLabel={t('reportBook.editor.fontSize')}
            disabled={noFormat}
            panelWidth="max-h-72 w-36 overflow-y-auto"
            items={SIZE_OPTIONS.map(({ size, pt }) => ({
              key: String(pt),
              label: size ? String(pt) : t('reportBook.editor.sizeDefault', { size: String(pt) }),
              checked: state.fontSize === size,
              onSelect: () => run().setTextStyle({ fontSize: size }).run(),
            }))}
          />
          <ColorPicker
            value={state.color}
            disabled={noFormat}
            onPick={color => run().setTextStyle({ color }).run()}
          />
        </Group>
        <Group>
          {ALIGNS.map(({ value, icon }) => (
            <ToolButton
              key={value}
              label={t(`reportBook.editor.align.${value}`)}
              active={state.align === value}
              disabled={noFormat}
              onClick={() => run().setTextAlign(value).run()}
            >
              <Glyph name={icon} />
            </ToolButton>
          ))}
        </Group>
        <Group>
          <ToolButton
            label={t('reportBook.editor.bulletList')}
            active={state.bullet}
            disabled={noFormat}
            onClick={() => run().toggleBulletList().run()}
          >
            <Glyph name="list-ul" />
          </ToolButton>
          <ToolButton
            label={t('reportBook.editor.orderedList')}
            active={state.ordered}
            disabled={noFormat}
            onClick={() => run().toggleOrderedList().run()}
          >
            <Glyph name="list-ol" />
          </ToolButton>
        </Group>
        <span className="basis-full" />
        <span className="px-1 text-xs text-(--palette-ink-2)">{t('reportBook.editor.insert')}</span>
        <ToolButton
          label={t('reportBook.editor.table')}
          disabled={noFormat || state.nested}
          hint={t('reportBook.editor.notInCell')}
          onClick={() => run().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run()}
        />
        <GalleryPicker
          photos={photos}
          disabled={noFormat || state.inList}
          hint={t('reportBook.editor.noImageInList')}
          onInsert={(picked, columns) =>
            state.inTable
              ? run()
                  .insertCellImages(picked.map(p => ({ photoId: p.id, caption: captionOf(p) })))
                  .run()
              : run()
                  .insertContent({
                    type: 'imageRow',
                    attrs: { columns },
                    content: picked.map(p => ({
                      type: 'galleryImage',
                      attrs: { photoId: p.id, caption: captionOf(p) },
                    })),
                  })
                  .run()
          }
        />
        <ToolButton
          label={t('reportBook.editor.checkbox')}
          disabled={noFormat}
          onClick={() => run().insertCheckbox().run()}
        />
        <ToolButton
          label={t('reportBook.editor.dottedLine')}
          disabled={noFormat}
          onClick={() => run().insertDottedLine().run()}
        />
        <MenuPicker
          label={t('reportBook.editor.pageBreak')}
          ariaLabel={t('reportBook.editor.pageBreak')}
          panelWidth="w-56"
          disabled={noFormat || state.nested}
          hint={t('reportBook.editor.notInCell')}
          items={[
            {
              key: 'plain',
              label: t('reportBook.editor.pageBreakNew'),
              onSelect: () => run().insertContent({ type: 'pageBreak' }).run(),
            },
            {
              key: 'landscape',
              label: t('reportBook.editor.pageBreakNewLandscape'),
              onSelect: () =>
                run()
                  .insertContent({ type: 'pageBreak', attrs: { orientation: 'landscape' } })
                  .run(),
            },
            {
              key: 'portrait',
              label: t('reportBook.editor.pageBreakNewPortrait'),
              onSelect: () =>
                run()
                  .insertContent({ type: 'pageBreak', attrs: { orientation: 'portrait' } })
                  .run(),
            },
          ]}
        />
        <span className="ml-auto" />
        <ValuePicker
          appraisalId={appraisalId}
          disabled={off}
          // A text node, not a string: a string would be parsed as HTML.
          onInsert={text => run().insertContent({ type: 'text', text }).run()}
        />
      </div>
      {state.inTable && !off && (
        <div
          role="toolbar"
          aria-label={t('reportBook.editor.tableTools')}
          className="flex shrink-0 flex-wrap items-center gap-x-1 gap-y-1 border-b border-(--palette-line) bg-(--palette-surface-2) px-2 py-1.5"
        >
          <span className="px-1 text-xs font-medium text-(--palette-ink-2)">
            {t('reportBook.editor.table')}
          </span>
          <MenuPicker
            label={t('reportBook.editor.tableRow')}
            ariaLabel={t('reportBook.editor.tableRow')}
            panelWidth="w-48"
            items={[
              {
                key: 'above',
                label: t('reportBook.editor.rowAbove'),
                onSelect: () => run().addRowBefore().run(),
              },
              {
                key: 'below',
                label: t('reportBook.editor.rowBelow'),
                onSelect: () => run().addRowAfter().run(),
              },
              {
                key: 'header',
                label: t('reportBook.editor.headerRow'),
                checked: state.headerRow,
                onSelect: () => run().toggleHeaderRow().run(),
              },
              {
                key: 'delete',
                label: t('reportBook.editor.deleteRow'),
                onSelect: () => run().deleteRow().run(),
              },
            ]}
          />
          <MenuPicker
            label={t('reportBook.editor.tableColumn')}
            ariaLabel={t('reportBook.editor.tableColumn')}
            panelWidth="w-48"
            items={[
              {
                key: 'left',
                label: t('reportBook.editor.columnLeft'),
                onSelect: () => run().addColumnBefore().run(),
              },
              {
                key: 'right',
                label: t('reportBook.editor.columnRight'),
                onSelect: () => run().addColumnAfter().run(),
              },
              {
                key: 'delete',
                label: t('reportBook.editor.deleteColumn'),
                onSelect: () => run().deleteColumn().run(),
              },
            ]}
          />
          <MenuPicker
            label={t('reportBook.editor.tableCell')}
            ariaLabel={t('reportBook.editor.tableCell')}
            panelWidth="w-48"
            items={[
              {
                key: 'merge',
                label: t('reportBook.editor.mergeCells'),
                disabled: !state.canMerge,
                onSelect: () => run().mergeCells().run(),
              },
              {
                key: 'split',
                label: t('reportBook.editor.splitCell'),
                disabled: !state.canSplit,
                onSelect: () => run().splitCell().run(),
              },
            ]}
          />
          <ToolButton
            label={t('reportBook.editor.tableBorders')}
            active={!state.borderless}
            onClick={() => run().setTableBorderless(!state.borderless).run()}
          />
          <ToolButton
            label={t('reportBook.editor.tableCompact')}
            active={state.compact}
            onClick={() => run().setTableCompact(!state.compact).run()}
          />
          <ToolButton
            label={t('reportBook.editor.deleteTable')}
            onClick={() => run().deleteTable().run()}
          >
            <Glyph name="trash" />
          </ToolButton>
        </div>
      )}
      {titleMissing && !off && (
        <p
          role="alert"
          className="shrink-0 border-b border-(--palette-line) px-4 py-1.5 text-xs font-medium text-(--palette-req)"
        >
          {t('reportBook.editor.titleRequired')}
        </p>
      )}
      <PageSheet
        editor={editor}
        orientation={orientation}
        runningBands={runningBands}
        zoom={zoom}
        onFit={onFit}
      >
        <EditorContent editor={editor} className={SURFACE} />
      </PageSheet>
      {/* Read out as the editor's description, and where focus waits after Esc; not drawn. */}
      <p id={hintId} ref={hintRef} tabIndex={-1} className="sr-only">
        {t('reportBook.editor.escHint')}
      </p>
    </div>
  );
};

export default SectionEditor;
