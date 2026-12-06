import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import '@/i18n';
import { Editor } from '@tiptap/core';
import { act, fireEvent, render, screen, within } from '@/test/test-utils';
import ImageToolbar from './ImageToolbar';
import { type DocNode, ensureTitle, sanitizeDoc } from './sectionDoc';
import { sectionExtensions } from './sectionExtensions';

const ID = (n: number) => `0b8f6b2e-5d3a-4c1e-9a77-3f2b1c0d9e8${n}`;
const img = (n: number, attrs: Record<string, unknown> = {}): DocNode => ({
  type: 'galleryImage',
  attrs: { photoId: ID(n), caption: `Photo ${n}`, ...attrs },
});
const row = (columns: number, ...images: DocNode[]): DocNode => ({
  type: 'imageRow',
  attrs: { columns },
  content: images,
});
const para = (text: string): DocNode => ({ type: 'paragraph', content: [{ type: 'text', text }] });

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

let editor: Editor | null = null;
afterEach(() => {
  editor?.destroy();
  editor = null;
  document.body.innerHTML = '';
});

/** An editor with these blocks after the title line, and the toolbar for it on a canvas. */
const setup = (...blocks: DocNode[]) => {
  editor = new Editor({
    element: document.body.appendChild(document.createElement('div')),
    extensions: sectionExtensions('—', id => ({
      src: `http://x/${id}.jpg`,
      fallback: `http://x/full-${id}.jpg`,
    })),
    content: ensureTitle({ type: 'doc', content: [...blocks, para('after')] }, 'T'),
  });
  const canvas = document.body.appendChild(document.createElement('div'));
  const view = render(<ImageToolbar editor={editor} canvas={canvas} />);
  const e = editor;
  /** Selects the n-th photo of the document (1-based). */
  const select = (n: number) => {
    let seen = 0;
    let at = -1;
    e.state.doc.descendants((node, pos) => {
      if (node.type.name === 'galleryImage' && ++seen === n) at = pos;
    });
    act(() => {
      e.commands.setNodeSelection(at);
    });
  };
  const json = () => e.getJSON() as DocNode;
  const rows = () => (json().content ?? []).filter(n => n.type === 'imageRow');
  return { ...view, select, json, rows, editor: e };
};

describe('the photo toolbar', () => {
  it('shows only while a photo is selected, with its settings marked', () => {
    const { select } = setup(row(2, img(1), img(2, { width: 50 })));
    expect(screen.queryByRole('toolbar', { name: 'Photo tools' })).toBeNull();
    select(1);
    expect(screen.getByRole('toolbar', { name: 'Photo tools' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '2 per row' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '100% wide' })).toBeChecked(); // no width = the cell's
    select(2);
    expect(screen.getByRole('radio', { name: '50% wide' })).toBeChecked();
  });

  it('the presets set the width of that photo only; 100% takes it off', () => {
    const { select, rows } = setup(row(2, img(1), img(2)));
    select(1);
    fireEvent.click(screen.getByRole('radio', { name: '25% wide' }));
    expect(rows()[0].content?.map(p => p.attrs?.width ?? null)).toEqual([25, null]);
    expect(screen.getByRole('radio', { name: '25% wide' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: '75% wide' }));
    expect(rows()[0].content?.[0].attrs?.width).toBe(75);
    fireEvent.click(screen.getByRole('radio', { name: '100% wide' }));
    expect(rows()[0].content?.[0].attrs?.width).toBeNull();
    // the saved doc has no width at all, or a valid one
    expect(JSON.stringify(sanitizeDoc(rows()[0]))).not.toContain('"width":null');
  });

  it('sets how many photos the row holds', () => {
    const { select, rows } = setup(row(2, img(1), img(2)));
    select(2);
    fireEvent.click(screen.getByRole('radio', { name: '3 per row' }));
    expect(rows()[0].attrs?.columns).toBe(3);
    expect(screen.getByRole('radio', { name: '3 per row' })).toBeChecked();
    expect(rows()[0].content).toHaveLength(2); // nothing else moved
  });

  it('edits the caption: Enter keeps it, Esc leaves it as it was', () => {
    const { select, rows } = setup(row(1, img(1)));
    select(1);
    fireEvent.click(screen.getByRole('button', { name: 'Edit caption' }));
    const field = screen.getByRole('textbox', { name: 'Caption' });
    expect(field).toHaveValue('Photo 1');
    fireEvent.change(field, { target: { value: 'Front gate' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(rows()[0].content?.[0].attrs?.caption).toBe('Front gate');
    fireEvent.click(screen.getByRole('button', { name: 'Edit caption' }));
    const again = screen.getByRole('textbox', { name: 'Caption' });
    fireEvent.change(again, { target: { value: 'Never mind' } });
    fireEvent.keyDown(again, { key: 'Escape' });
    expect(rows()[0].content?.[0].attrs?.caption).toBe('Front gate');
  });

  it('the delete button takes the photo out; the row stays while it has others, and goes with its last', () => {
    const { select, rows, json } = setup(row(2, img(1), img(2)), row(1, img(3)));
    select(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete photo' }));
    expect(rows()).toHaveLength(2);
    expect(rows()[0].content?.map(p => p.attrs?.photoId)).toEqual([ID(2)]);
    select(1); // the remaining photo of the first row
    fireEvent.click(screen.getByRole('button', { name: 'Delete photo' }));
    expect(rows()).toHaveLength(1); // the emptied row is gone with it
    expect(rows()[0].content?.[0].attrs?.photoId).toBe(ID(3));
    expect(screen.queryByRole('toolbar', { name: 'Photo tools' })).toBeNull(); // nothing is selected now
    expect(json().content?.[0].type).toBe('heading'); // the title line is still first
  });

  it('Delete and Backspace take out a selected photo, and an emptied row with it', () => {
    const { select, rows, editor: e } = setup(row(1, img(1)), row(2, img(2), img(3)));
    const press = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      act(() => {
        e.view.dom.dispatchEvent(event);
      });
      return event.defaultPrevented;
    };
    select(1);
    expect(press('Backspace')).toBe(true);
    expect(rows()).toHaveLength(1);
    select(1);
    expect(press('Delete')).toBe(true);
    expect(rows()[0].content?.map(p => p.attrs?.photoId)).toEqual([ID(3)]);
    expect(rows()).toHaveLength(1);
  });

  it('dragging a corner sets the width in 5% steps, once, when it is let go', () => {
    const { select, rows, editor: e } = setup(row(1, img(1, { width: 50 })));
    select(1);
    const figure = e.view.nodeDOM(
      (() => {
        let at = -1;
        e.state.doc.descendants((n, pos) => {
          if (n.type.name === 'galleryImage') at = pos;
        });
        return at;
      })(),
    ) as HTMLElement;
    const photo = figure.querySelector('img') as HTMLImageElement;
    // jsdom has no layout: the cell is 600 wide, the photo 300 (50%)
    figure.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: 600,
      height: 300,
      right: 600,
      bottom: 300,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    photo.getBoundingClientRect = () => ({
      left: 150,
      top: 0,
      width: 300,
      height: 200,
      right: 450,
      bottom: 200,
      x: 150,
      y: 0,
      toJSON: () => ({}),
    });
    const history = e.state.doc;
    const handle = screen.getByTestId('image-handle-se');
    fireEvent(
      handle,
      new MouseEvent('pointerdown', { clientX: 100, bubbles: true, cancelable: true }),
    );
    // +63 px at the corner = +126 px of width = 426 / 600 = 71% -> 70
    fireEvent(window, new MouseEvent('pointermove', { clientX: 163 }));
    expect(photo.style.width).toBe('70%'); // shown while dragging
    expect(e.state.doc).toBe(history); // ...but not an edit yet
    fireEvent(window, new MouseEvent('pointerup'));
    expect(rows()[0].content?.[0].attrs?.width).toBe(70);
    // the left corners grow it the other way; the width stays within 10..100
    fireEvent(
      screen.getByTestId('image-handle-nw'),
      new MouseEvent('pointerdown', { clientX: 100, bubbles: true, cancelable: true }),
    );
    fireEvent(window, new MouseEvent('pointermove', { clientX: -900 }));
    fireEvent(window, new MouseEvent('pointerup'));
    expect(rows()[0].content?.[0].attrs?.width).toBeNull(); // clamped at 100%: the cell's width, stored as none
  });

  it('draws a real <img>, and falls back to the full photo when the thumbnail fails, then shows a quiet box', () => {
    const { select, editor: e } = setup(row(1, img(1)));
    select(1);
    const photo = e.view.dom.querySelector('img.rb-figure-img') as HTMLImageElement;
    expect(photo.getAttribute('src')).toBe(`http://x/${ID(1)}.jpg`);
    fireEvent.error(photo);
    expect(photo.getAttribute('src')).toBe(`http://x/full-${ID(1)}.jpg`);
    expect(photo.closest('figure')).not.toHaveClass('rb-figure-broken');
    fireEvent.error(photo);
    expect(photo.closest('figure')).toHaveClass('rb-figure-broken');
    fireEvent.load(photo);
    expect(photo.closest('figure')).not.toHaveClass('rb-figure-broken');
  });
});

describe('the photo toolbar for a picture in a table cell', () => {
  const cell = (...content: DocNode[]): DocNode => ({
    type: 'table',
    content: [
      {
        type: 'tableRow',
        content: [
          { type: 'tableCell', content: content },
          { type: 'tableCell', content: [para('side')] },
        ],
      },
    ],
  });
  const inCell = (e: Editor) => {
    const t = (e.getJSON() as DocNode).content!.find(n => n.type === 'table')!;
    return t.content![0].content![0].content!;
  };

  it('shows the size presets, the caption and delete, and no "per row" (a cell holds single pictures)', () => {
    const { select } = setup(cell(para('c'), img(1)));
    select(1);
    expect(screen.getByRole('toolbar', { name: 'Photo tools' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /per row/ })).toBeNull();
    expect(screen.getByRole('radio', { name: '100% wide' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Delete photo' })).toBeInTheDocument();
  });

  it('resizes between 10 and 100 percent of the cell; 100 takes the width off', () => {
    const { select, editor: e } = setup(cell(para('c'), img(1)));
    select(1);
    fireEvent.click(screen.getByRole('radio', { name: '50% wide' }));
    expect(inCell(e)[1].attrs).toMatchObject({ width: 50 });
    fireEvent.click(screen.getByRole('radio', { name: '100% wide' }));
    expect(inCell(e)[1].attrs?.width ?? null).toBeNull();
    expect(JSON.stringify(sanitizeDoc(e.getJSON()))).not.toContain('"width":null');
  });

  it('deleting it (button, Delete or Backspace) leaves the cell and the table as they were', () => {
    const { select, editor: e } = setup(cell(para('c'), img(1)));
    select(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete photo' }));
    expect(inCell(e).map(n => n.type)).toEqual(['paragraph']);
    expect(() => e.state.doc.check()).not.toThrow();
    for (const key of ['Delete', 'Backspace']) {
      let c = -1;
      e.state.doc.descendants((n, p) => {
        if (c < 0 && n.isText && n.text === 'c') c = p + 1;
      });
      e.commands.setTextSelection(c);
      e.commands.insertCellImages([{ photoId: ID(2), caption: 'x' }]);
      expect(inCell(e).map(n => n.type)).toEqual(['paragraph', 'galleryImage']);
      const ok = e.view.someProp('handleKeyDown', f =>
        f(e.view, new KeyboardEvent('keydown', { key })),
      );
      expect(ok || inCell(e).length === 1).toBeTruthy();
      expect(inCell(e).map(n => n.type)).toEqual(['paragraph']);
    }
  });
});

describe('aligning a photo in its frame', () => {
  const group = () => screen.getByRole('radiogroup', { name: 'Photo alignment' });
  const choice = (name: string) => within(group()).getByRole('radio', { name });
  const attrsOf = (e: Editor, n = 1) => {
    let seen = 0;
    let found: Record<string, unknown> | undefined;
    e.state.doc.descendants(node => {
      if (node.type.name === 'galleryImage' && ++seen === n) found = node.attrs;
    });
    return found;
  };

  it('has left, centre and right between the sizes and the caption, centre marked when there is no align', () => {
    const { select } = setup(row(1, img(1)));
    select(1);
    const names = within(screen.getByRole('toolbar', { name: 'Photo tools' }))
      .getAllByRole('radiogroup')
      .map(g => g.getAttribute('aria-label'));
    expect(names).toEqual(['Photos per row', 'Photo size', 'Photo alignment']);
    expect(choice('Center')).toBeChecked();
    expect(choice('Align left')).not.toBeChecked();
  });

  it('sets left or right, the active one marked; centre takes it off (it is the default, never written)', () => {
    const { select, editor: e } = setup(row(2, img(1), img(2)));
    select(1);
    fireEvent.click(choice('Align left'));
    expect(attrsOf(e, 1)).toMatchObject({ align: 'left' });
    expect(choice('Align left')).toBeChecked();
    expect(attrsOf(e, 2)?.align ?? null).toBeNull(); // only that photo
    fireEvent.click(choice('Align right'));
    expect(attrsOf(e, 1)).toMatchObject({ align: 'right' });
    fireEvent.click(choice('Center'));
    expect(attrsOf(e, 1)?.align ?? null).toBeNull();
    expect(choice('Center')).toBeChecked();
    expect(JSON.stringify(sanitizeDoc(e.getJSON()))).not.toContain('align');
  });

  it('works for a picture in a table cell, and one Undo takes the alignment back', () => {
    const table: DocNode = {
      type: 'table',
      content: [
        { type: 'tableRow', content: [{ type: 'tableCell', content: [para('c'), img(1)] }] },
      ],
    };
    const { select, editor: e } = setup(table);
    select(1);
    fireEvent.click(choice('Align right'));
    expect(attrsOf(e)).toMatchObject({ align: 'right' });
    expect(e.view.dom.querySelector('td figure')).toHaveAttribute('data-align', 'right'); // the figure carries it for the CSS
    e.commands.undo();
    expect(attrsOf(e)?.align ?? null).toBeNull();
    expect(e.view.dom.querySelector('td figure')).not.toHaveAttribute('data-align');
    e.commands.redo();
    expect(attrsOf(e)).toMatchObject({ align: 'right' });
  });
});

describe('moving a photo along its row from the toolbar', () => {
  const order = (e: Editor) =>
    ((e.getJSON() as DocNode).content!.find(n => n.type === 'imageRow') as DocNode).content!.map(
      n => n.attrs?.caption,
    );
  const left = () => screen.getByRole('button', { name: 'Move left' });
  const right = () => screen.getByRole('button', { name: 'Move right' });

  it('has move left / right in a row of two or three, disabled at the ends', () => {
    const { select } = setup(row(3, img(1), img(2), img(3)));
    select(1);
    expect(left()).toBeDisabled();
    expect(right()).toBeEnabled();
    select(2);
    expect(left()).toBeEnabled();
    expect(right()).toBeEnabled();
    select(3);
    expect(left()).toBeEnabled();
    expect(right()).toBeDisabled();
  });

  it('moves the photo one place and keeps it selected, so the next click moves it on; one Undo takes a move back', () => {
    const { select, editor: e } = setup(row(3, img(1), img(2), img(3)));
    select(1);
    fireEvent.click(right());
    expect(order(e)).toEqual(['Photo 2', 'Photo 1', 'Photo 3']);
    expect(left()).toBeEnabled();
    e.commands.undo(); // one step: back where it was
    expect(order(e)).toEqual(['Photo 1', 'Photo 2', 'Photo 3']);
    e.commands.redo();
    fireEvent.click(right());
    expect(order(e)).toEqual(['Photo 2', 'Photo 3', 'Photo 1']);
    expect(right()).toBeDisabled(); // at the end now
    fireEvent.click(left());
    expect(order(e)).toEqual(['Photo 2', 'Photo 1', 'Photo 3']);
  });

  it('is not there for a row of one, or a picture in a table cell', () => {
    const lone = setup(row(1, img(1)));
    lone.select(1);
    expect(screen.queryByRole('button', { name: 'Move left' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Move right' })).toBeNull();
    lone.unmount();
    const table: DocNode = {
      type: 'table',
      content: [
        { type: 'tableRow', content: [{ type: 'tableCell', content: [para('c'), img(1)] }] },
      ],
    };
    const inCell = setup(table);
    inCell.select(1);
    expect(screen.queryByRole('button', { name: 'Move left' })).toBeNull();
  });
});
