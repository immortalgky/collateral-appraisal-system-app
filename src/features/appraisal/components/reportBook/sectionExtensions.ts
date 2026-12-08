import { Extension, Mark, Node, type Extensions } from '@tiptap/core';
import { Fragment, type Node as PmNode, Slice } from '@tiptap/pm/model';
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { EditorView } from '@tiptap/pm/view';
import StarterKit from '@tiptap/starter-kit';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import {
  type Align,
  MAX_CAPTION,
  MAX_INDENT,
  MAX_SPAN,
  cleanAlign,
  cleanBreakOrientation,
  cleanImageAlign,
  colorFromCss,
  cleanColwidth,
  cleanImageWidth,
  MAX_TITLE,
  fontSizeFromCss,
  cleanIndent,
} from './sectionDoc';
import { cleanPastedHtml } from './pasteHtml';
import { PageLayout } from './pageLayout';

// The editor's schema IS the whitelist (see sectionDoc.ts): StarterKit with everything off the list
// switched off, plus the three custom nodes. `sanitizeDoc` still cleans what comes out.

/** What a page-break rule says: a plain break, or one that turns the paper. */
export interface PageBreakLabels {
  plain: string;
  landscape: string;
  portrait: string;
}

/** A page-break rule. The label rides on an attribute so it can be translated; `orientation` is the page it starts. */
export const createPageBreak = (label: string | PageBreakLabels) => {
  const labels: PageBreakLabels =
    typeof label === 'string' ? { plain: label, landscape: label, portrait: label } : label;
  return Node.create({
    name: 'pageBreak',
    group: 'block',
    atom: true,
    selectable: true,
    addAttributes: () => ({
      orientation: {
        default: null,
        parseHTML: (el: HTMLElement) => cleanBreakOrientation(el.getAttribute('data-orientation')),
        rendered: false,
      },
    }),
    parseHTML: () => [{ tag: 'div[data-type="pageBreak"]' }],
    renderHTML: ({ node }) => {
      const orientation = cleanBreakOrientation(node.attrs.orientation);
      return [
        'div',
        {
          'data-type': 'pageBreak',
          'data-label': orientation ? labels[orientation] : labels.plain,
          ...(orientation && { 'data-orientation': orientation }),
          class: 'rb-page-break',
        },
      ];
    },
  });
};

/** Where a photo is drawn from: the picture the editor shows, and the full photo to try when that one fails. */
export type PhotoSource = { src: string; fallback?: string };

/**
 * One photo of an image row: the gallery photo id, its caption and its width (a percent of its cell,
 * null = the cell's width). It is a real `<img>`, so it loads as the gallery's own thumbnails do, and
 * when the thumbnail is missing it tries the full photo before it gives up.
 */
export const createGalleryImage = (resolveSrc: (photoId: string) => PhotoSource | undefined) =>
  Node.create({
    name: 'galleryImage',
    group: 'galleryItem',
    atom: true,
    selectable: true,
    // a picture is dragged from where it stands (the editor makes it draggable at all times, not only once it is selected)
    draggable: true,
    addAttributes: () => ({
      photoId: { default: '' },
      caption: { default: '' },
      width: {
        default: null,
        parseHTML: el => cleanImageWidth(Number(el.getAttribute('data-width'))),
        renderHTML: a => (a.width ? { 'data-width': String(a.width) } : {}),
      },
      // left or right in its frame (a row's slot, a table cell); null is the centre
      align: {
        default: null,
        parseHTML: el => cleanImageAlign(el.getAttribute('data-align')),
        renderHTML: a => (a.align ? { 'data-align': String(a.align) } : {}),
      },
    }),
    parseHTML: () => [{ tag: 'figure[data-photo-id]' }],
    // what is copied out; the editor itself draws the node view below
    renderHTML: ({ node }) => [
      'figure',
      {
        'data-photo-id': node.attrs.photoId,
        class: 'rb-figure',
        ...(node.attrs.width ? { 'data-width': String(node.attrs.width) } : {}),
        ...(node.attrs.align ? { 'data-align': String(node.attrs.align) } : {}),
      },
      ['img', { class: 'rb-figure-img', alt: String(node.attrs.caption ?? '') }],
      ['figcaption', {}, String(node.attrs.caption ?? '')],
    ],
    addNodeView:
      () =>
      ({ node: initial }) => {
        let node = initial;
        const dom = document.createElement('figure');
        dom.className = 'rb-figure';
        const img = document.createElement('img');
        img.className = 'rb-figure-img';
        img.draggable = false;
        const caption = document.createElement('figcaption');
        dom.append(img, caption);

        let fallback: string | undefined;
        img.addEventListener('load', () => dom.classList.remove('rb-figure-broken'));
        img.addEventListener('error', () => {
          if (fallback && img.getAttribute('src') !== fallback) img.src = fallback;
          else dom.classList.add('rb-figure-broken');
        });

        const draw = () => {
          const source = resolveSrc(String(node.attrs.photoId));
          fallback = source?.fallback;
          if (source && img.getAttribute('data-src') !== source.src) {
            img.setAttribute('data-src', source.src);
            dom.classList.remove('rb-figure-broken');
            img.src = source.src;
          } else if (!source) dom.classList.add('rb-figure-broken');
          const width = Number(node.attrs.width) || 0;
          dom.dataset.photoId = String(node.attrs.photoId);
          img.style.width = width ? `${width}%` : '';
          // in a table cell the book gives the figure the width (the caption wraps in it) and the picture fills it: the CSS reads these
          dom.style.setProperty('--rb-w', width ? `${width}%` : '');
          dom.toggleAttribute('data-w', width > 0);
          if (node.attrs.align) dom.dataset.align = String(node.attrs.align);
          else delete dom.dataset.align;
          img.classList.toggle('rb-fit', !width); // no width: the cell's, up to the book's height limit
          img.alt = String(node.attrs.caption ?? '');
          caption.textContent = String(node.attrs.caption ?? '');
        };
        draw();
        return {
          dom,
          update: next => {
            if (next.type !== node.type) return false;
            node = next;
            draw();
            return true;
          },
          // the resize handles set the width on the DOM while dragging; the editor must not read it back
          ignoreMutation: () => true,
        };
      },
  });

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    galleryEditing: {
      /** The selected photo's width in percent (10..100); null or 100 = the cell's width. */
      setImageWidth: (width: number | null) => ReturnType;
      /** How many photos the selected photo's row holds side by side. */
      setRowColumns: (columns: 1 | 2 | 3) => ReturnType;
      setImageCaption: (caption: string) => ReturnType;
      /** The selected photo's place in its slot or cell; centre (the default) takes the attribute off. */
      setImageAlign: (align: 'left' | 'center' | 'right') => ReturnType;
      /** The selected photo one place left (-1) or right (+1) in its row of two or three; false at an end or outside a row. */
      moveImageInRow: (direction: -1 | 1) => ReturnType;
      /** Removes the selected photo; its row goes too when it was the last one. */
      deleteImage: () => ReturnType;
      /**
       * With a picture (or its row) selected: an empty paragraph right before or after the picture's block (the whole row for a
       * picture in a row, the picture itself in a cell), with the caret in it. False when no picture is selected.
       */
      insertLineNextToImage: (side: 'before' | 'after') => ReturnType;
      /** Puts these photos, one under another, into the table cell the caret is in (after what holds the caret); false outside a cell. */
      insertCellImages: (photos: { photoId: string; caption: string }[]) => ReturnType;
    };
  }
}

/** The selection when it is one photo, else null. */
export const selectedImage = (state: EditorState) =>
  state.selection instanceof NodeSelection && state.selection.node.type.name === 'galleryImage'
    ? state.selection
    : null;

/**
 * The slot of a row of pictures the pointer is at: how many of its pictures lie left of it (0 = before the first,
 * the picture count = after the last). A picture counts as left of the pointer once the pointer is past its middle.
 */
const slotAt = (view: EditorView, rowPos: number, row: PmNode, x: number): number => {
  let slot = 0;
  row.forEach((_child, offset) => {
    const el = view.nodeDOM(rowPos + 1 + offset);
    const r = el instanceof HTMLElement ? el.getBoundingClientRect() : null;
    if (r && x > r.left + r.width / 2) slot++;
  });
  return slot;
};

/** Where a dragged picture would land among a row's pictures, drawn as a bar while the drag is over the row. */
type DropMark = { pos: number; side: 'before' | 'after' } | null;
const dropMarkKey = new PluginKey<DropMark>('pictureDropMark');

const setDropMark = (view: EditorView, mark: DropMark) => {
  const now = dropMarkKey.getState(view.state) ?? null;
  if (now?.pos === mark?.pos && now?.side === mark?.side) return;
  view.dispatch(view.state.tr.setMeta(dropMarkKey, { mark }).setMeta('addToHistory', false));
};

/** The mark for a picture being dragged over a row at the pointer; null when no row would take it, or it would not move. */
const dropMarkAt = (view: EditorView, event: DragEvent): DropMark => {
  const dragging = (view as unknown as { dragging: { slice: Slice } | null }).dragging;
  const slice = dragging?.slice;
  const dragged = slice && slice.content.childCount === 1 ? slice.content.firstChild : null;
  if (!view.editable || dragged?.type.name !== 'galleryImage') return null;
  const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
  if (!hit) return null;
  const $p = view.state.doc.resolve(hit.pos);
  for (let d = $p.depth; d >= 0; d--) {
    const node = $p.node(d);
    if (node.type.name !== 'imageRow') continue;
    if ($p.node(d - 1).type.name !== 'doc') return null;
    const from = $p.before(d);
    const sel = view.state.selection;
    const source = sel instanceof NodeSelection ? sel : null;
    const same = !!source && source.from > from && source.from < $p.after(d);
    if (!same && node.childCount >= 3) return null;
    const slot = slotAt(view, from, node, event.clientX);
    // dropped where it already is: nothing would change, so nothing is drawn
    if (same && source && (slot === source.$from.index() || slot === source.$from.index() + 1))
      return null;
    return slot < node.childCount
      ? { pos: from + 1 + slot, side: 'before' }
      : { pos: from + node.childCount, side: 'after' };
  }
  return null;
};

/**
 * Where a dragged picture (or row of pictures) lands, as the book's rules have it: at the top level only as an image
 * row (a lone picture gets a row of its own, or joins the row it is dropped on while that has room), in a table cell as
 * bare pictures (a row's pictures stand one under another); never loose at the top, never a row in a cell. A move takes
 * it from where it was (a row left empty goes, a cell left empty gets its paragraph back); null when nothing changes.
 */
const placePicture = (
  view: EditorView,
  dragged: PmNode,
  pos: number,
  at: { x: number; y: number },
  moving: boolean,
): Transaction | null => {
  const { doc, schema } = view.state;
  const $p = doc.resolve(pos);
  // the block dropped on: the nearest one that stands directly in the doc or in a cell
  let d = $p.depth;
  while (d > 0 && !['doc', 'tableCell', 'tableHeader'].includes($p.node(d - 1).type.name)) d--;
  const container = d > 0 ? $p.node(d - 1) : $p.node(0);
  const inCell = container.type.name !== 'doc';
  const source =
    moving && view.state.selection instanceof NodeSelection ? view.state.selection : null;

  const row = schema.nodes.imageRow;
  const pictures = dragged.type.name === 'imageRow' ? dragged.content : Fragment.from(dragged);
  const loose = (): PmNode[] => {
    const all: PmNode[] = [];
    pictures.forEach(n => all.push(n));
    return inCell
      ? all
      : dragged.type.name === 'imageRow'
        ? [dragged]
        : [row.create({ columns: 1 }, all)];
  };

  // where it goes (in the document as it is now), and what replaces what there
  let insertAt = pos;
  let intoRow: { from: number; to: number; node: PmNode; same: boolean } | null = null;
  let index = 0;
  if (d > 0) {
    const block = $p.node(d);
    const from = $p.before(d);
    const to = $p.after(d);
    const dom = view.nodeDOM(from);
    const box = dom instanceof HTMLElement ? dom.getBoundingClientRect() : null;
    let after = box ? at.y > box.top + box.height / 2 : true;
    // the title line stays first
    if (from === 0 && !after && block.type.name === 'heading' && block.attrs.level === 1)
      after = true;
    const sameRow =
      !!source &&
      source.node.type.name === 'galleryImage' &&
      source.from > from &&
      source.from < to;
    if (
      block.type.name === 'imageRow' &&
      dragged.type.name === 'galleryImage' &&
      !inCell &&
      (sameRow || block.childCount < 3)
    ) {
      // a lone picture dropped on its own row reorders it; on another row with room it joins it: at the place the pointer is
      intoRow = { from, to, node: block, same: sameRow };
      index = slotAt(view, from, block, at.x);
    } else insertAt = after ? to : from;
  }
  // a picture dropped on itself, on its own block, or beside itself: no change
  if (source) {
    const node = source.node;
    if (!intoRow && (insertAt === source.from || insertAt === source.to)) return null;
    if (node.type.name === 'imageRow' && insertAt > source.from && insertAt < source.to)
      return null;
  }

  const tr = view.state.tr;
  if (intoRow?.same && source) {
    // its own row: the same pictures in the new order (their sizes and places go with them), the row as it was
    const at0 = source.$from.index();
    // `index` counts the pictures left of the pointer; the picture itself, once taken out, is not one of them
    const kids: PmNode[] = [];
    intoRow.node.forEach(c => kids.push(c));
    if (index === at0 || index === at0 + 1) return null; // where it already is
    const [moved] = kids.splice(at0, 1);
    const to = index > at0 ? index - 1 : index;
    kids.splice(to, 0, moved);
    tr.replaceWith(intoRow.from, intoRow.to, row.create(intoRow.node.attrs, kids));
    tr.setSelection(
      NodeSelection.create(
        tr.doc,
        intoRow.from + 1 + kids.slice(0, to).reduce((n, c) => n + c.nodeSize, 0),
      ),
    );
    return tr;
  }
  if (source) {
    const node = source.node;
    const parent = source.$from.parent;
    if (
      node.type.name === 'galleryImage' &&
      parent.type.name === 'imageRow' &&
      parent.childCount === 1
    )
      tr.delete(source.$from.before(), source.$from.after());
    else if (
      node.type.name === 'galleryImage' &&
      parent.type.name !== 'imageRow' &&
      parent.childCount === 1
    )
      tr.replaceWith(source.from, source.to, schema.nodes.paragraph.create());
    else tr.delete(source.from, source.to);
  }
  let select = -1;
  if (intoRow) {
    const kids: PmNode[] = [];
    intoRow.node.forEach(c => kids.push(c));
    kids.splice(index, 0, dragged);
    const from = tr.mapping.map(intoRow.from);
    const to = tr.mapping.map(intoRow.to);
    tr.replaceWith(
      from,
      to,
      row.create({ ...intoRow.node.attrs, columns: Math.min(3, kids.length) }, kids),
    );
    select = from + 1 + kids.slice(0, index).reduce((n, c) => n + c.nodeSize, 0);
  } else {
    const nodes = loose();
    const mapped = tr.mapping.map(insertAt);
    tr.insert(mapped, nodes);
    select =
      nodes[0].type.name === 'imageRow' && dragged.type.name === 'galleryImage'
        ? mapped + 1
        : mapped;
  }
  if (tr.doc.eq(doc)) return null;
  const target = tr.doc.nodeAt(select);
  if (target && NodeSelection.isSelectable(target))
    tr.setSelection(NodeSelection.create(tr.doc, select));
  return tr;
};

/** Changing a selected photo, its row, or taking it out (also on Delete / Backspace). */
export const GalleryEditing = Extension.create({
  name: 'galleryEditing',
  priority: 1000,
  addCommands: () => ({
    setImageWidth:
      width =>
      ({ state, tr }) => {
        const sel = selectedImage(state);
        if (!sel) return false;
        const clean = width === 100 ? null : cleanImageWidth(width);
        tr.setNodeMarkup(sel.from, undefined, { ...sel.node.attrs, width: clean });
        return true;
      },
    setRowColumns:
      columns =>
      ({ state, tr }) => {
        const sel = selectedImage(state);
        if (!sel || sel.$from.parent.type.name !== 'imageRow') return false;
        tr.setNodeMarkup(sel.$from.before(), undefined, { ...sel.$from.parent.attrs, columns });
        return true;
      },
    moveImageInRow:
      direction =>
      ({ state, tr }) => {
        const sel = selectedImage(state);
        if (!sel || sel.$from.parent.type.name !== 'imageRow') return false;
        const rowNode = sel.$from.parent;
        const at = sel.$from.index();
        const to = at + direction;
        if (to < 0 || to >= rowNode.childCount) return false;
        const kids: PmNode[] = [];
        rowNode.forEach(c => kids.push(c));
        [kids[at], kids[to]] = [kids[to], kids[at]];
        const from = sel.$from.before();
        tr.replaceWith(from, sel.$from.after(), rowNode.type.create(rowNode.attrs, kids));
        tr.setSelection(
          NodeSelection.create(
            tr.doc,
            from + 1 + kids.slice(0, to).reduce((n, c) => n + c.nodeSize, 0),
          ),
        );
        return true;
      },
    setImageAlign:
      align =>
      ({ state, tr }) => {
        const sel = selectedImage(state);
        if (!sel) return false;
        tr.setNodeMarkup(sel.from, undefined, {
          ...sel.node.attrs,
          align: cleanImageAlign(align),
        });
        return true;
      },
    setImageCaption:
      caption =>
      ({ state, tr }) => {
        const sel = selectedImage(state);
        if (!sel) return false;
        tr.setNodeMarkup(sel.from, undefined, {
          ...sel.node.attrs,
          caption: caption.slice(0, MAX_CAPTION),
        });
        return true;
      },
    insertLineNextToImage:
      side =>
      ({ state, tr }) => {
        const sel = state.selection;
        const picture = selectedImage(state);
        const row = sel instanceof NodeSelection && sel.node.type.name === 'imageRow' ? sel : null;
        if (!picture && !row) return false;
        // a picture in a row stands for its whole row: the line goes beside the row, not inside it
        const inRow = !!picture && picture.$from.parent.type.name === 'imageRow';
        const from = inRow ? picture.$from.before(picture.$from.depth) : sel.from;
        const to = inRow ? picture.$from.after(picture.$from.depth) : sel.to;
        const at = side === 'after' ? to : from;
        tr.insert(at, state.schema.nodes.paragraph.create());
        tr.setSelection(TextSelection.create(tr.doc, at + 1));
        return true;
      },
    insertCellImages:
      photos =>
      ({ state, tr }) => {
        const { $from } = state.selection;
        for (let d = $from.depth; d > 0; d--) {
          const name = $from.node(d).type.name;
          if (name !== 'tableCell' && name !== 'tableHeader') continue;
          if (!photos.length || $from.depth === d) return false;
          // after the paragraph (or list) of the cell that holds the caret
          const at = $from.after(d + 1);
          const image = state.schema.nodes.galleryImage;
          tr.insert(
            at,
            photos.map(p => image.create({ photoId: p.photoId, caption: p.caption })),
          );
          tr.setSelection(NodeSelection.create(tr.doc, at));
          return true;
        }
        return false;
      },
    deleteImage:
      () =>
      ({ state, tr }) => {
        const sel = selectedImage(state);
        if (!sel) return false;
        const row = sel.$from.parent;
        const at = sel.$from.before();
        if (row.type.name === 'imageRow' && row.childCount === 1) tr.delete(at, at + row.nodeSize);
        else tr.delete(sel.from, sel.to);
        // the caret goes to the text before it, not onto the next photo
        tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(at, tr.doc.content.size)), -1));
        return true;
      },
  }),
  addProseMirrorPlugins() {
    return [
      new Plugin<DropMark>({
        key: dropMarkKey,
        state: {
          init: () => null,
          apply: (tr, mark) => {
            const next = tr.getMeta(dropMarkKey) as { mark: DropMark } | undefined;
            return next ? next.mark : mark && tr.docChanged ? null : mark;
          },
        },
        props: {
          decorations: state => {
            const mark = dropMarkKey.getState(state);
            if (!mark || !state.doc.nodeAt(mark.pos)) return null;
            return DecorationSet.create(state.doc, [
              Decoration.node(mark.pos, mark.pos + 1, {
                class: mark.side === 'before' ? 'rb-drop-before' : 'rb-drop-after',
              }),
            ]);
          },
        },
      }),
      new Plugin({
        props: {
          handleDOMEvents: {
            // While a picture is dragged over a row of pictures, a bar shows the slot it would take
            dragover: (view, event) => {
              setDropMark(view, dropMarkAt(view, event));
              return false;
            },
            dragleave: (view, event) => {
              const into = event.relatedTarget as unknown as globalThis.Node | null;
              if (!(into && view.dom.contains(into))) setDropMark(view, null);
              return false;
            },
            dragend: view => {
              setDropMark(view, null);
              return false;
            },
            // Pressing on a picture selects it first (anywhere on it: the picture, its caption, the room beside it), then the
            // editor goes on as it does: a drag starts from a selected picture, a click ends with it selected. Left to the
            // browser alone, a click on a picture that is already the selection (the editor out of focus) puts a caret in the
            // next text and the picture loses the selection. Nothing here is cancelled: the native drag must still start.
            mousedown: (view, event) => {
              if (
                event.button !== 0 ||
                event.shiftKey ||
                event.metaKey ||
                event.ctrlKey ||
                !view.editable
              )
                return false;
              const figure =
                event.target instanceof Element ? event.target.closest('figure.rb-figure') : null;
              if (!figure || !view.dom.contains(figure)) return false;
              let at = -1;
              view.state.doc.descendants((node, pos) => {
                if (at < 0 && node.type.name === 'galleryImage' && view.nodeDOM(pos) === figure)
                  at = pos;
                return at < 0;
              });
              if (at < 0) return false;
              const sel = view.state.selection;
              if (!(sel instanceof NodeSelection && sel.from === at))
                view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, at)));
              // focused now, so the editor draws the selection into the page before the browser's own click acts on it
              if (!view.hasFocus()) view.focus();
              return false;
            },
          },
          handleDrop: (view, event, slice, moving) => {
            // a picture or a row of pictures dragged somewhere: placed by the book's rules (see placePicture); anything else is the editor's
            const dragged =
              slice.openStart === 0 && slice.openEnd === 0 && slice.content.childCount === 1
                ? slice.content.firstChild
                : null;
            if (
              !view.editable ||
              !dragged ||
              !['galleryImage', 'imageRow'].includes(dragged.type.name)
            )
              return false;
            const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
            if (!hit) return false;
            event.preventDefault();
            const tr = placePicture(
              view,
              dragged,
              hit.pos,
              { x: event.clientX, y: event.clientY },
              moving,
            );
            if (tr) view.dispatch(tr.scrollIntoView().setMeta('uiEvent', 'drop'));
            return true;
          },
        },
      }),
    ];
  },
  addKeyboardShortcuts() {
    const remove = () => this.editor.commands.deleteImage();
    return {
      Backspace: remove,
      Delete: remove,
      // with a picture selected: Enter makes a line below it, Shift+Enter above it (the caret in it); nothing else takes Enter then
      Enter: () => this.editor.commands.insertLineNextToImage('after'),
      'Shift-Enter': () => this.editor.commands.insertLineNextToImage('before'),
    };
  },
});

/** 1 to 3 photos side by side. */
export const ImageRow = Node.create({
  name: 'imageRow',
  group: 'block',
  content: 'galleryItem+',
  isolating: true,
  addAttributes: () => ({ columns: { default: 1 } }),
  parseHTML: () => [{ tag: 'div[data-type="imageRow"]' }],
  renderHTML: ({ node }) => [
    'div',
    { 'data-type': 'imageRow', 'data-columns': String(node.attrs.columns), class: 'rb-image-row' },
    0,
  ],
});

/**
 * The alignment the text at the caret really has: what was chosen (left included: it is stored, so it
 * can win over a header cell's own centring), else the default of where it is.
 */
export const effectiveAlign = (state: EditorState): Align => {
  const chosen = cleanAlign(state.selection.$from.parent.attrs.textAlign);
  return chosen ?? (isInside(state, 'tableHeader') ? 'center' : 'left');
};

/** True when the selection sits inside a node called `name` (a list item, a table, ...). */
export const isInside = (state: EditorState, name: string): boolean => {
  const { $from } = state.selection;
  for (let d = $from.depth; d >= 0; d--) if ($from.node(d).type.name === name) return true;
  return false;
};

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    sectionFormat: {
      setTextAlign: (align: Align) => ReturnType;
      /** Set colour and/or size of the selection; `null` clears that one. */
      setTextStyle: (style: { color?: string | null; fontSize?: string | null }) => ReturnType;
      /** Indent (+1) or outdent (-1) the paragraphs of the selection, 0..MAX_INDENT. */
      changeIndent: (delta: 1 | -1) => ReturnType;
    };
  }
}

// `indent` is a FIRST-LINE indent, 1.25 cm a level (a Word tab stop is 36pt = 1.27cm); read from a
// positive `text-indent` on paste. A `margin-left` moves a whole paragraph: that is not this.
const CM_PER_UNIT: Record<string, number> = {
  pt: 2.54 / 72,
  in: 2.54,
  cm: 1,
  mm: 0.1,
  px: 2.54 / 96,
};
const indentFromTextIndent = (el: HTMLElement): number | null => {
  if (el.closest('li')) return null; // a list item is indented by its list
  const m = /^(\d*\.?\d+)(pt|in|cm|mm|px)$/.exec(el.style.textIndent.trim());
  return m ? cleanIndent(Math.round((Number(m[1]) * CM_PER_UNIT[m[2]]) / 1.25)) : null;
};

/** Text colour and size, one `textStyle` mark; only palette colours and the size presets survive. */
export const TextStyle = Mark.create({
  name: 'textStyle',
  addAttributes: () => ({
    color: {
      default: null,
      parseHTML: el => colorFromCss(el.style.color),
      renderHTML: a => (a.color ? { style: `color: ${a.color}` } : {}),
    },
    fontSize: {
      default: null,
      parseHTML: el => fontSizeFromCss(el.style.fontSize),
      renderHTML: a => (a.fontSize ? { style: `font-size: ${a.fontSize}` } : {}),
    },
  }),
  parseHTML: () => [
    {
      tag: 'span',
      consuming: false, // bold / italic on the same span are still read
      getAttrs: el =>
        colorFromCss((el as HTMLElement).style.color) ||
        fontSizeFromCss((el as HTMLElement).style.fontSize)
          ? {}
          : false,
    },
  ],
  renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes, 0],
});

/**
 * Alignment (paragraph and heading), indent (paragraph), and the keys that keep Tab inside the editor:
 * Tab never leaves it; the way out is Esc (WCAG 2.1.2), which SectionEditor handles.
 */
export const SectionFormat = Extension.create({
  name: 'sectionFormat',
  priority: 1000,
  addGlobalAttributes: () => [
    {
      types: ['paragraph', 'heading'],
      attributes: {
        textAlign: {
          default: null,
          parseHTML: el => cleanAlign(el.style.textAlign || el.getAttribute('align')),
          renderHTML: a => (a.textAlign ? { style: `text-align: ${a.textAlign}` } : {}),
        },
      },
    },
    {
      // the short form's grey section bar
      types: ['heading'],
      attributes: {
        // the title line of a numbered part, kept for the contents but not printed in the body
        hideTitle: {
          default: null,
          parseHTML: (el: HTMLElement) =>
            el.getAttribute('data-hide-title') === 'true' ? true : null,
          renderHTML: (a: Record<string, unknown>) =>
            a.hideTitle ? { 'data-hide-title': 'true' } : {},
        },
        bar: {
          default: null,
          parseHTML: (el: HTMLElement) => (el.getAttribute('data-bar') === 'true' ? true : null),
          renderHTML: (a: Record<string, unknown>) => (a.bar ? { 'data-bar': 'true' } : {}),
        },
      },
    },
    {
      types: ['paragraph'],
      attributes: {
        indent: {
          default: null,
          // Enter starts the next paragraph at the margin: only the paragraph Tab was pressed in is indented
          keepOnSplit: false,
          parseHTML: el =>
            cleanIndent(Number(el.getAttribute('data-indent'))) ?? indentFromTextIndent(el),
          renderHTML: a => (a.indent ? { 'data-indent': String(a.indent) } : {}),
        },
      },
    },
  ],
  addCommands: () => ({
    setTextAlign:
      align =>
      ({ commands }) =>
        ['paragraph', 'heading']
          .map(type => commands.updateAttributes(type, { textAlign: align }))
          .some(Boolean),
    setTextStyle:
      style =>
      ({ commands }) =>
        commands.setMark('textStyle', style),
    changeIndent:
      delta =>
      ({ state, tr }) => {
        let changed = false;
        state.doc.nodesBetween(state.selection.from, state.selection.to, (node, pos, parent) => {
          if (node.type.name !== 'paragraph' || parent?.type.name === 'listItem') return;
          const next = cleanIndent(
            Math.min(MAX_INDENT, Math.max(0, (node.attrs.indent ?? 0) + delta)),
          );
          if (next === (node.attrs.indent ?? null)) return;
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next });
          changed = true;
        });
        return changed;
      },
  }),
  addKeyboardShortcuts() {
    const run = (forward: boolean) => () => {
      const e = this.editor;
      if (isInside(e.state, 'listItem')) {
        // the first item of a list cannot sink; Tab still stays here
        if (forward) e.commands.sinkListItem('listItem');
        else e.commands.liftListItem('listItem');
      } else if (isInside(e.state, 'table')) {
        if (forward) {
          if (!e.commands.goToNextCell() && e.commands.addRowAfter()) e.commands.goToNextCell();
        } else e.commands.goToPreviousCell();
      } else e.commands.changeIndent(forward ? 1 : -1);
      return true;
    };
    return {
      Tab: run(true),
      'Shift-Tab': run(false),
      'Mod-Shift-l': () => this.editor.commands.setTextAlign('left'),
      'Mod-Shift-e': () => this.editor.commands.setTextAlign('center'),
      'Mod-Shift-r': () => this.editor.commands.setTextAlign('right'),
      'Mod-Shift-j': () => this.editor.commands.setTextAlign('justify'),
    };
  },
});

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    shortForm: {
      /** An empty checkbox at the caret. */
      insertCheckbox: () => ReturnType;
      toggleDotted: () => ReturnType;
      /** A blank line to write on: no-break spaces under the dotted underline. */
      insertDottedLine: () => ReturnType;
    };
  }
}

const NBSP = '\u00a0';
/** How many no-break spaces make a blank line: about 20, as wide as the short form's shortest field. */
export const DOTTED_LINE_LENGTH = 20;

/**
 * A tick box, inline (the short form's `.bx`): one click, or Space while it is selected, ticks or
 * clears it. It is an atom, so it is deleted whole.
 */
export const Checkbox = Node.create({
  name: 'checkbox',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({
    checked: {
      default: false,
      parseHTML: (el: HTMLElement) => el.getAttribute('data-checked') === 'true',
      renderHTML: (a: Record<string, unknown>) => ({ 'data-checked': String(a.checked === true) }),
    },
  }),
  parseHTML: () => [{ tag: 'span[data-type="checkbox"]' }],
  renderHTML: ({ node }) => [
    'span',
    {
      'data-type': 'checkbox',
      'data-checked': String(node.attrs.checked === true),
      class: 'rb-checkbox',
      role: 'checkbox',
      'aria-checked': String(node.attrs.checked === true),
    },
  ],
  addCommands: () => ({
    insertCheckbox:
      () =>
      ({ commands }) =>
        commands.insertContent({ type: 'checkbox', attrs: { checked: false } }),
  }),
  addKeyboardShortcuts() {
    return {
      ' ': () => {
        const { selection } = this.editor.state;
        if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'checkbox')
          return false;
        return toggleCheckbox(this.editor.view, selection.from);
      },
    };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          // a click ticks it (when the text can be edited at all)
          handleClickOn: (view, _pos, node, nodePos) =>
            node.type.name === 'checkbox' && view.editable ? toggleCheckbox(view, nodePos) : false,
        },
      }),
    ];
  },
});

const toggleCheckbox = (view: EditorView, pos: number): boolean => {
  const node = view.state.doc.nodeAt(pos);
  if (!node || node.type.name !== 'checkbox') return false;
  const { selection } = view.state;
  const tr = view.state.tr.setNodeMarkup(pos, undefined, {
    ...node.attrs,
    checked: !node.attrs.checked,
  });
  // a selected box stays selected, so Space can clear what it ticked
  if (selection instanceof NodeSelection && selection.from === pos) {
    tr.setSelection(NodeSelection.create(tr.doc, pos));
  }
  view.dispatch(tr);
  return true;
};

/**
 * Dotted underline (ไข่ปลา): the line the short form leaves to write on. A blank line is
 * no-break spaces carrying the mark; typing into one takes the place of the space it is on, so the
 * line stays as long as what is left of it.
 */
export const Dotted = Mark.create({
  name: 'dotted',
  // text typed after the line is not part of it (a unit after a blank is plain)
  inclusive: false,
  parseHTML: () => [{ tag: 'span[data-dotted]' }],
  renderHTML: () => ['span', { 'data-dotted': 'true', class: 'rb-dotted' }, 0],
  addCommands() {
    return {
      toggleDotted:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name),
      insertDottedLine:
        () =>
        ({ commands }) =>
          commands.insertContent({
            type: 'text',
            text: NBSP.repeat(DOTTED_LINE_LENGTH),
            marks: [{ type: this.name }],
          }),
    };
  },
  addProseMirrorPlugins() {
    const name = this.name;
    return [
      new Plugin({
        // Enter inside a blank hands the mark on to the new paragraph (as marks to type with): a line
        // that is split is not a reason for what is typed next to be dotted
        appendTransaction: (trs, _old, state) => {
          const carried = state.storedMarks?.some(m => m.type.name === name);
          if (!carried || !trs.some(t => t.docChanged) || state.selection.$from.parentOffset !== 0)
            return null;
          return state.tr.setStoredMarks(state.storedMarks!.filter(m => m.type.name !== name));
        },
        props: {
          handleTextInput: (view, from, to, text) => {
            if (from !== to || text.length !== 1 || text === NBSP) return false;
            // the space under the caret: only a blank of a dotted line is taken over
            const under = view.state.doc.resolve(from).nodeAfter; // what is left of the text from the caret on
            if (!under?.isText || under.text?.[0] !== NBSP) return false;
            if (!under.marks.some(m => m.type.name === name)) return false;
            // the typed character, with the line's marks, instead of that space
            const tr = view.state.tr.replaceWith(
              from,
              from + 1,
              view.state.schema.text(text, under.marks),
            );
            // the caret moves on past what was typed, as it does when text is typed anywhere
            view.dispatch(tr.setSelection(TextSelection.create(tr.doc, from + text.length)));
            return true;
          },
        },
      }),
    ];
  },
});

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    sectionTable: {
      /** Borders on or off for the table the caret is in. */
      setTableBorderless: (borderless: boolean) => ReturnType;
      /** Tight lines and padding on or off for the table the caret is in. */
      setTableCompact: (compact: boolean) => ReturnType;
    };
  }
}

/** The table the selection is in, or null. */
export const tableAround = (state: EditorState) => {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name === 'table') return { node: $from.node(d), pos: $from.before(d) };
  }
  return null;
};

/**
 * The table, plus `borderless` (rows of label : value, as the book prints a `.vk` block). The
 * table's own DOM is drawn by the column-resize view, which knows no attributes, so the class that
 * styles a borderless table comes from a decoration.
 */
const SectionTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      borderless: {
        default: null,
        parseHTML: (el: HTMLElement) =>
          el.getAttribute('data-borderless') === 'true' ? true : null,
        renderHTML: (a: Record<string, unknown>) =>
          a.borderless ? { 'data-borderless': 'true' } : {},
      },
      // tight lines and padding, for the dense data tables (the book's `cs-compact`)
      compact: {
        default: null,
        parseHTML: (el: HTMLElement) => (el.getAttribute('data-compact') === 'true' ? true : null),
        renderHTML: (a: Record<string, unknown>) => (a.compact ? { 'data-compact': 'true' } : {}),
      },
    };
  },
  addCommands() {
    return {
      ...this.parent?.(),
      setTableBorderless:
        borderless =>
        ({ state, tr }) => {
          const table = tableAround(state);
          if (!table) return false;
          tr.setNodeMarkup(table.pos, undefined, {
            ...table.node.attrs,
            borderless: borderless || null,
          });
          return true;
        },
      setTableCompact:
        compact =>
        ({ state, tr }) => {
          const table = tableAround(state);
          if (!table) return false;
          tr.setNodeMarkup(table.pos, undefined, { ...table.node.attrs, compact: compact || null });
          return true;
        },
    };
  },
  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      new Plugin({
        props: {
          decorations: state => {
            const decos: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (node.type.name === 'table' && (node.attrs.borderless || node.attrs.compact)) {
                decos.push(
                  Decoration.node(pos, pos + node.nodeSize, {
                    class: [
                      node.attrs.borderless && 'rb-borderless',
                      node.attrs.compact && 'rb-compact',
                    ]
                      .filter(Boolean)
                      .join(' '),
                  }),
                );
              }
              return node.type.name !== 'table'; // tables are not nested in what the editor makes
            });
            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});

/** Cells keep the contract's attributes only: span and a clean width (cell alignment is not one). */
const cellAttributes = (parent: Record<string, unknown> | undefined) => ({
  ...parent,
  colwidth: {
    default: null,
    parseHTML: (el: HTMLElement) => {
      const span = Math.min(MAX_SPAN, Math.max(1, Number(el.getAttribute('colspan')) || 1));
      return cleanColwidth(el.getAttribute('colwidth')?.split(',').map(Number), span);
    },
  },
  align: { default: null, parseHTML: () => null, rendered: false },
});
/** What the book prints inside a cell: paragraphs, lists and single pictures (stacked), never a heading, a table, a row of pictures or a page break. */
const CELL_CONTENT = '(paragraph | bulletList | orderedList | galleryImage)+';
const SectionCell = TableCell.extend({
  content: CELL_CONTENT,
  addAttributes() {
    return cellAttributes(this.parent?.());
  },
});
const SectionHeader = TableHeader.extend({
  content: CELL_CONTENT,
  addAttributes() {
    return cellAttributes(this.parent?.());
  },
});

/**
 * The editor's own paste clean-up: Word / Excel HTML is reduced before the schema reads it, and a
 * pasted paragraph that lands on an empty one replaces it (ProseMirror would pour its text into the
 * empty paragraph and drop the pasted paragraph's alignment and indent).
 */
export const editorPasteProps = {
  transformPastedHTML: cleanPastedHtml,
  transformPasted: (slice: Slice, view: EditorView) => {
    const { empty, $from } = view.state.selection;
    const onEmptyParagraph =
      empty && $from.parent.type.name === 'paragraph' && $from.parent.childCount === 0;
    return onEmptyParagraph &&
      slice.openStart > 0 &&
      slice.content.firstChild?.type.name === 'paragraph'
      ? new Slice(slice.content, 0, slice.openEnd)
      : slice;
  },
};

/** The document starts with the title line (a heading) and then any blocks; an untitled page is blocks only. */
export const createDocument = (titled: boolean) =>
  Node.create({ name: 'doc', topNode: true, content: titled ? 'heading block*' : 'block+' });

export interface TitleLabels {
  /** The part number printed before the title line ("5."); '' = none. */
  number: () => string;
  titlePlaceholder: string;
  bodyPlaceholder: string;
  /** Said beside a title line that is not printed in the body. */
  hiddenNote?: string;
}

const titleKey = new PluginKey('sectionTitle');

/**
 * The first node is the section's title: a level-1 heading of plain text, one line, at most
 * MAX_TITLE characters. It shows the part number before it (not editable) and a placeholder; the
 * first empty body paragraph has a placeholder too, until anything is done to it (a Tab, an alignment).
 */
export const SectionTitle = Extension.create<{ labels: TitleLabels; titled: boolean }>({
  name: 'sectionTitle',
  priority: 1100,
  addOptions: () => ({
    labels: { number: () => '', titlePlaceholder: '', bodyPlaceholder: '' },
    titled: true,
  }),
  addKeyboardShortcuts() {
    const inTitle = () => this.options.titled && this.editor.state.selection.$from.index(0) === 0;
    return {
      // Enter leaves the title for the body; Shift+Enter would break the line
      Enter: () => {
        if (!inTitle()) return false;
        const { doc } = this.editor.state;
        const at = doc.child(0).nodeSize;
        if (doc.childCount < 2) this.editor.commands.insertContentAt(at, { type: 'paragraph' });
        this.editor.commands.setTextSelection(at + 1);
        return true;
      },
      'Shift-Enter': () => inTitle(),
    };
  },
  addProseMirrorPlugins() {
    const { labels, titled } = this.options;
    return [
      new Plugin({
        key: titleKey,
        // a title longer than the limit is refused whole (typing or pasting)
        filterTransaction: (tr, state) => {
          if (!titled || !tr.docChanged) return true;
          const next = tr.doc.firstChild?.textContent.length ?? 0;
          return next <= MAX_TITLE || next <= (state.doc.firstChild?.textContent.length ?? 0);
        },
        // keeps the title line what it is: level 1, no marks, no alignment, no line breaks
        appendTransaction: (trs, _old, state) => {
          const first = state.doc.firstChild;
          if (!titled || !trs.some(t => t.docChanged) || first?.type.name !== 'heading')
            return null;
          const tr = state.tr;
          const end = first.nodeSize - 1;
          if (first.attrs.level !== 1 || first.attrs.textAlign || first.attrs.bar) {
            tr.setNodeMarkup(0, undefined, {
              ...first.attrs,
              level: 1,
              textAlign: null,
              bar: null,
            });
          }
          let marked = false;
          const breaks: number[] = [];
          first.forEach((node, offset) => {
            if (node.marks.length) marked = true;
            if (node.type.name === 'hardBreak') breaks.push(offset + 1);
          });
          if (marked) tr.removeMark(1, end);
          breaks.reverse().forEach(pos => tr.delete(pos, pos + 1));
          return tr.docChanged || tr.steps.length ? tr : null;
        },
        props: {
          decorations: state => {
            const { doc } = state;
            const decos: Decoration[] = [];
            const title = titled ? doc.firstChild : null;
            if (title) {
              const number = labels.number();
              decos.push(
                Decoration.node(0, title.nodeSize, {
                  class: title.attrs.hideTitle ? 'rb-title rb-title-hidden' : 'rb-title',
                  ...(number && { 'data-number': number }),
                  ...(title.attrs.hideTitle && { 'data-hidden-note': labels.hiddenNote ?? '' }),
                  ...(title.content.size === 0 && {
                    class: title.attrs.hideTitle
                      ? 'rb-title rb-title-hidden rb-empty'
                      : 'rb-title rb-empty',
                    'data-placeholder': labels.titlePlaceholder,
                  }),
                }),
              );
            }
            // the first empty body paragraph, while it is the whole body
            const at = title ? title.nodeSize : 0;
            const body = doc.childCount === (title ? 2 : 1) ? doc.child(title ? 1 : 0) : null;
            if (
              body?.type.name === 'paragraph' &&
              body.content.size === 0 &&
              !body.attrs.indent &&
              (!body.attrs.textAlign || body.attrs.textAlign === 'left')
            ) {
              decos.push(
                Decoration.node(at, at + body.nodeSize, {
                  class: 'rb-empty',
                  'data-placeholder': labels.bodyPlaceholder,
                }),
              );
            }
            return DecorationSet.create(doc, decos);
          },
        },
      }),
    ];
  },
});

export const sectionExtensions = (
  pageBreakLabel: string | PageBreakLabels,
  resolveSrc: (photoId: string) => PhotoSource | undefined,
  labels: TitleLabels = { number: () => '', titlePlaceholder: '', bodyPlaceholder: '' },
  /** False for an untitled page: no title line. */
  titled = true,
): Extensions => [
  StarterKit.extend({
    // the same rule as a cell: a list item holds paragraphs and lists, not headings
    addExtensions() {
      return (this.parent?.() ?? []).map(e =>
        e.name === 'listItem'
          ? (e as unknown as typeof SectionCell).extend({
              content: 'paragraph (paragraph | bulletList | orderedList)*',
            })
          : e,
      );
    },
  }).configure({
    document: false,
    // the default would be the doc's first allowed type, a heading
    trailingNode: { node: 'paragraph' },
    heading: { levels: [1, 2] },
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    strike: false,
    link: false,
  }),
  SectionTable.configure({ resizable: true, cellMinWidth: 40 }),
  TableRow,
  SectionHeader,
  SectionCell,
  TextStyle,
  SectionFormat,
  createDocument(titled),
  GalleryEditing,
  Checkbox,
  Dotted,
  PageLayout,
  SectionTitle.configure({ labels, titled }),
  createPageBreak(pageBreakLabel),
  ImageRow,
  createGalleryImage(resolveSrc),
];
