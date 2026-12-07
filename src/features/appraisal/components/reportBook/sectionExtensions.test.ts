import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { fixTables } from '@tiptap/pm/tables';
import { GapCursor } from '@tiptap/pm/gapcursor';
import { NodeSelection } from '@tiptap/pm/state';
import { editorPasteProps, effectiveAlign, sectionExtensions } from './sectionExtensions';
import { type DocNode, ensureTitle, sanitizeDoc } from './sectionDoc';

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

const text = (t: string, marks?: DocNode['marks']): DocNode => ({
  type: 'text',
  text: t,
  ...(marks && { marks }),
});
const para = (t: string, attrs?: Record<string, unknown>): DocNode => ({
  type: 'paragraph',
  ...(attrs && { attrs }),
  content: [text(t)],
});
const doc = (...content: DocNode[]): DocNode => ({ type: 'doc', content });
const item = (t: string): DocNode => ({ type: 'listItem', content: [para(t)] });
const cell = (t: string): DocNode => ({ type: 'tableCell', content: [para(t)] });
const row = (...texts: string[]): DocNode => ({ type: 'tableRow', content: texts.map(cell) });

let editors: Editor[] = [];
const make = (body: DocNode, labels?: Parameters<typeof sectionExtensions>[2]): Editor => {
  const content = ensureTitle(body, 'T'); // a section's first line is its title
  const editor = new Editor({
    element: document.body.appendChild(document.createElement('div')),
    extensions: sectionExtensions('— page break —', () => undefined, labels),
    content,
    editorProps: editorPasteProps,
  });
  editors.push(editor);
  return editor;
};
afterEach(() => {
  editors.forEach(e => e.destroy());
  editors = [];
  document.body.innerHTML = '';
});

/** Put the caret inside the first text that is `needle`. */
const caretIn = (editor: Editor, needle: string) => {
  let at = -1;
  editor.state.doc.descendants((node, pos) => {
    if (at < 0 && node.isText && node.text === needle) at = pos + node.nodeSize;
  });
  if (at < 0) throw new Error(`no text "${needle}"`);
  editor.commands.setTextSelection(at);
};
/** A key press on the editor's DOM; true when the editor took it (so the browser would not move focus). */
const press = (editor: Editor, key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  editor.view.dom.dispatchEvent(event);
  return event.defaultPrevented;
};
const json = (editor: Editor) => editor.getJSON() as DocNode;
/** The first node after the title line. */
const first = (editor: Editor) => json(editor).content?.[1] as DocNode;

describe('Tab stays in the editor', () => {
  it('in a list: Tab sinks the item, Shift+Tab lifts it back', () => {
    const editor = make(doc({ type: 'bulletList', content: [item('a'), item('b')] }));
    caretIn(editor, 'b');
    expect(press(editor, 'Tab')).toBe(true);
    const list = first(editor);
    expect(list.content).toHaveLength(1); // b went inside a
    expect(list.content?.[0].content?.map(n => n.type)).toEqual(['paragraph', 'bulletList']);
    expect(press(editor, 'Tab', { shiftKey: true })).toBe(true);
    expect(first(editor).content).toHaveLength(2);
  });

  it('in a list: the first item cannot sink, yet Tab is still taken', () => {
    const editor = make(doc({ type: 'bulletList', content: [item('a'), item('b')] }));
    caretIn(editor, 'a');
    const before = JSON.stringify(json(editor));
    expect(press(editor, 'Tab')).toBe(true);
    expect(JSON.stringify(json(editor))).toBe(before);
    // Shift+Tab on a top-level item takes it out of the list, as in Word
    expect(press(editor, 'Tab', { shiftKey: true })).toBe(true);
    expect(first(editor).type).toBe('paragraph');
  });

  it('in a table: Tab goes to the next cell, Shift+Tab to the previous', () => {
    const editor = make(doc({ type: 'table', content: [row('a1', 'a2'), row('b1', 'b2')] }));
    caretIn(editor, 'a1');
    expect(press(editor, 'Tab')).toBe(true);
    expect(editor.state.selection.$from.parent.textContent).toBe('a2');
    expect(press(editor, 'Tab')).toBe(true);
    expect(editor.state.selection.$from.parent.textContent).toBe('b1'); // wraps to the next row
    expect(press(editor, 'Tab', { shiftKey: true })).toBe(true);
    expect(editor.state.selection.$from.parent.textContent).toBe('a2');
  });

  it('in the last cell of a table: Tab adds a row and goes into it', () => {
    const editor = make(doc({ type: 'table', content: [row('a1', 'a2')] }));
    caretIn(editor, 'a2');
    expect(press(editor, 'Tab')).toBe(true);
    expect(first(editor).content).toHaveLength(2);
    expect(editor.state.selection.$from.parent.textContent).toBe('');
    const { $from } = editor.state.selection;
    const rowDepth = Array.from({ length: $from.depth + 1 }, (_, d) => d).find(
      d => $from.node(d).type.name === 'tableRow',
    ) as number;
    expect($from.index(rowDepth - 1)).toBe(1); // the new, second row
  });

  it('in a paragraph: Tab indents up to 4 levels, Shift+Tab takes one off', () => {
    const editor = make(doc(para('hello')));
    caretIn(editor, 'hello');
    const indent = () => first(editor).attrs?.indent ?? null;
    for (let i = 1; i <= 6; i++) {
      expect(press(editor, 'Tab')).toBe(true);
      expect(indent()).toBe(Math.min(i, 4));
    }
    press(editor, 'Tab', { shiftKey: true });
    expect(indent()).toBe(3);
    for (let i = 0; i < 5; i++) press(editor, 'Tab', { shiftKey: true });
    expect(indent()).toBeNull(); // 0 is "none"
    // and Shift+Tab at 0 still stays put
    expect(press(editor, 'Tab', { shiftKey: true })).toBe(true);
  });

  it('indents every paragraph of the selection, but never a list item', () => {
    const editor = make(
      doc(para('one'), para('two'), { type: 'bulletList', content: [item('li')] }),
    );
    editor.commands.setTextSelection({ from: 4, to: 12 }); // one..two
    expect(editor.commands.changeIndent(1)).toBe(true);
    const [, one, two] = json(editor).content ?? [];
    expect(one.attrs?.indent).toBe(1);
    expect(two.attrs?.indent).toBe(1);
    caretIn(editor, 'li');
    expect(editor.commands.changeIndent(1)).toBe(false);
    const li = json(editor).content?.[3].content?.[0].content?.[0] as DocNode;
    expect(li.attrs?.indent ?? null).toBeNull();
  });

  it('in a heading: Tab is taken and changes nothing', () => {
    const editor = make(doc({ type: 'heading', attrs: { level: 1 }, content: [text('H')] }));
    caretIn(editor, 'H');
    const before = JSON.stringify(json(editor));
    expect(press(editor, 'Tab')).toBe(true);
    expect(JSON.stringify(json(editor))).toBe(before);
  });
});

describe('table commands', () => {
  const table = () => doc({ type: 'table', content: [row('a1', 'a2'), row('b1', 'b2')] });
  const rows = (editor: Editor) => first(editor).content ?? [];
  const cellsOf = (r: DocNode) => r.content ?? [];

  it('adds a row above and below, a column left and right', () => {
    const editor = make(table());
    caretIn(editor, 'a1');
    editor.commands.addRowBefore();
    expect(rows(editor)).toHaveLength(3);
    expect(rows(editor)[1].content?.[0].content?.[0].content?.[0].text).toBe('a1');
    editor.commands.addRowAfter();
    expect(rows(editor)).toHaveLength(4);
    editor.commands.addColumnBefore();
    editor.commands.addColumnAfter();
    expect(cellsOf(rows(editor)[0])).toHaveLength(4);
  });

  it('deletes a row, a column, and the table', () => {
    const editor = make(table());
    caretIn(editor, 'a1');
    editor.commands.deleteRow();
    expect(rows(editor)).toHaveLength(1);
    caretIn(editor, 'b1');
    editor.commands.deleteColumn();
    expect(cellsOf(rows(editor)[0])).toHaveLength(1);
    editor.commands.deleteTable();
    expect(json(editor).content?.some(n => n.type === 'table')).toBe(false);
  });

  it('merges a selection of cells, splits it again, and toggles the header row', () => {
    const editor = make(table());
    caretIn(editor, 'a1');
    editor.commands.setCellSelection({ anchorCell: 5, headCell: 11 });
    expect(editor.can().mergeCells()).toBe(true);
    editor.commands.mergeCells();
    const merged = cellsOf(rows(editor)[0])[0];
    expect(merged.attrs).toMatchObject({ colspan: 2 });
    expect(editor.can().splitCell()).toBe(true);
    editor.commands.splitCell();
    expect(cellsOf(rows(editor)[0])).toHaveLength(2);

    caretIn(editor, 'a1');
    editor.commands.toggleHeaderRow();
    expect(cellsOf(rows(editor)[0]).every(c => c.type === 'tableHeader')).toBe(true);
    editor.commands.toggleHeaderRow();
    expect(cellsOf(rows(editor)[0]).every(c => c.type === 'tableCell')).toBe(true);
  });

  it('keeps a dragged width as colwidth, and the whole doc passes sanitizeDoc unchanged', () => {
    const editor = make(
      doc({
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [
              { type: 'tableCell', attrs: { colwidth: [180] }, content: [para('a')] },
              cell('b'),
            ],
          },
        ],
      }),
    );
    expect(cellsOf(rows(editor)[0])[0].attrs?.colwidth).toEqual([180]);
    expect(sanitizeDoc(json(editor))).toMatchObject({
      content: [
        {}, // the title line
        { content: [{ content: [{ attrs: { colwidth: [180] } }, { attrs: { colspan: 1 } }] }] },
      ],
    });
  });
});

describe('formatting commands', () => {
  it('aligns a paragraph and a heading; "left" is a choice like the others, and is stored', () => {
    const editor = make(
      doc(para('p'), { type: 'heading', attrs: { level: 1 }, content: [text('h')] }),
    );
    caretIn(editor, 'p');
    editor.commands.setTextAlign('center');
    caretIn(editor, 'h');
    editor.commands.setTextAlign('justify');
    expect(json(editor).content?.[1].attrs?.textAlign).toBe('center');
    expect(json(editor).content?.[2].attrs?.textAlign).toBe('justify');
    caretIn(editor, 'p');
    editor.commands.setTextAlign('left');
    expect(json(editor).content?.[1].attrs?.textAlign).toBe('left');
    expect(editor.getHTML()).toContain('text-align: justify');
    expect(editor.getHTML()).toContain('text-align: left');
  });

  it('sets colour and size on a selection, each independently of the other', () => {
    const editor = make(doc(para('hello')));
    editor.commands.setTextSelection({ from: 4, to: 9 });
    editor.commands.setTextStyle({ color: '#b91c1c' });
    editor.commands.setTextStyle({ fontSize: '14pt' });
    expect(sanitizeDoc(json(editor)).content?.[1].content?.[0].marks).toEqual([
      { type: 'textStyle', attrs: { color: '#b91c1c', fontSize: '14pt' } },
    ]);
    editor.commands.setTextStyle({ fontSize: null }); // back to normal size, colour stays
    expect(sanitizeDoc(json(editor)).content?.[1].content?.[0].marks).toEqual([
      { type: 'textStyle', attrs: { color: '#b91c1c' } },
    ]);
    editor.commands.setTextStyle({ color: null });
    expect(sanitizeDoc(json(editor)).content?.[1].content?.[0].marks).toBeUndefined();
  });

  it('reads colours back from HTML as lower-case hex', () => {
    const editor = make(doc(para('x')));
    editor.commands.setContent(
      '<h1>T</h1><p><span style="color:#B91C1C">a</span><span style="color:red;font-size:7pt">b</span>' +
        '<span style="color:rgb(29, 78, 216);font-size:14.0pt">c</span><span style="font-size:10.5pt">d</span></p>',
    );
    const runs = sanitizeDoc(json(editor)).content?.[1].content ?? [];
    expect(runs.map(r => r.marks?.[0]?.attrs ?? null)).toEqual([
      { color: '#b91c1c' },
      { color: '#ff0000', fontSize: '7pt' }, // 7pt is a preset; "red" is #ff0000
      { color: '#1d4ed8', fontSize: '14pt' }, // Word writes 14.0pt
      null, // the body size is null
    ]);
  });
});

describe('the title line', () => {
  const labels = {
    number: () => '5.',
    titlePlaceholder: 'Section title',
    bodyPlaceholder: 'Type here',
  };
  const titleEl = (e: Editor) => e.view.dom.querySelector('h1.rb-title') as HTMLElement;

  it('is always the first node: a level-1 heading the schema will not let go of', () => {
    const editor = make(doc(para('body')));
    expect(json(editor).content?.[0]).toMatchObject({ type: 'heading', attrs: { level: 1 } });
    // the doc cannot start with anything else: turning the title into a paragraph is refused
    caretIn(editor, 'T');
    editor.commands.setParagraph();
    expect(json(editor).content?.[0].type).toBe('heading');
    // a level-2 button on the title is put back to level 1
    editor.commands.setHeading({ level: 2 });
    expect(json(editor).content?.[0].attrs?.level).toBe(1);
    // select-all + delete leaves a title line first, not an invalid doc
    editor.commands.selectAll();
    editor.commands.deleteSelection();
    expect(json(editor).content?.[0].type).toBe('heading');
    expect(sanitizeDoc(json(editor)).content?.[0].type).toBe('heading');
  });

  it('is plain text: no marks, alignment or line breaks survive in it', () => {
    const editor = make(doc(para('body')));
    editor.commands.setTextSelection({ from: 1, to: 2 });
    editor.commands.toggleBold();
    editor.commands.setTextStyle({ color: '#b91c1c' });
    editor.commands.setTextAlign('center');
    expect(json(editor).content?.[0].content?.[0].marks).toBeUndefined();
    expect(json(editor).content?.[0].attrs?.textAlign ?? null).toBeNull();
    caretIn(editor, 'T');
    expect(press(editor, 'Enter', { shiftKey: true })).toBe(true); // no line break
    expect(JSON.stringify(json(editor).content?.[0])).not.toContain('hardBreak');
  });

  it('Enter moves to the body instead of splitting the title', () => {
    const editor = make(doc(para('body')));
    caretIn(editor, 'T');
    expect(press(editor, 'Enter')).toBe(true);
    expect(json(editor).content?.filter(n => n.type === 'heading')).toHaveLength(1);
    expect(editor.state.selection.$from.parent.textContent).toBe('body');
  });

  it('holds at most 200 characters: a longer title (typed or pasted) is refused', () => {
    const editor = make(doc(para('body')));
    caretIn(editor, 'T');
    editor.commands.insertContent('x'.repeat(199)); // 200 in all
    expect(editor.state.doc.firstChild?.textContent).toHaveLength(200);
    editor.commands.insertContent('y');
    editor.view.pasteHTML('<p>zzzz</p>', new Event('paste') as ClipboardEvent);
    expect(editor.state.doc.firstChild?.textContent).toHaveLength(200);
    expect(editor.state.doc.firstChild?.textContent.startsWith('Txx')).toBe(true);
  });

  it('shows the part number before it, and a title placeholder only while it is empty', () => {
    const editor = make(
      { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 } }, { type: 'paragraph' }] },
      labels,
    );
    expect(titleEl(editor)).toHaveAttribute('data-number', '5.');
    expect(titleEl(editor)).toHaveClass('rb-empty');
    expect(titleEl(editor)).toHaveAttribute('data-placeholder', 'Section title');
  });

  it('has no number or placeholder once it has text, and none for a part without a number', () => {
    const none = make(doc(para('body')), { ...labels, number: () => '' });
    expect(titleEl(none)).not.toHaveAttribute('data-number');
    expect(titleEl(none)).not.toHaveClass('rb-empty');
    expect(titleEl(none)).not.toHaveAttribute('data-placeholder');
  });
});

describe('the body placeholder', () => {
  const labels = {
    number: () => '',
    titlePlaceholder: 'Section title',
    bodyPlaceholder: 'Type here',
  };
  const placeholder = (e: Editor) => e.view.dom.querySelector('p.rb-empty');
  const emptyDocWithTitle = (): DocNode => ({ type: 'doc', content: [{ type: 'paragraph' }] });

  const inBody = (editor: Editor) =>
    editor.commands.setTextSelection(editor.state.doc.firstChild!.nodeSize + 1);

  it('shows on the first empty body paragraph, and goes once text is typed', () => {
    const editor = make(emptyDocWithTitle(), labels);
    expect(placeholder(editor)).toHaveAttribute('data-placeholder', 'Type here');
    inBody(editor);
    editor.commands.insertContent('a');
    expect(placeholder(editor)).toBeNull();
  });

  it('goes after a Tab indents the empty paragraph, and returns on Shift+Tab back to 0', () => {
    const editor = make(emptyDocWithTitle(), labels);
    inBody(editor);
    expect(placeholder(editor)).not.toBeNull();
    press(editor, 'Tab');
    expect(first(editor).attrs?.indent).toBe(1);
    expect(placeholder(editor)).toBeNull();
    press(editor, 'Tab');
    press(editor, 'Tab', { shiftKey: true });
    expect(placeholder(editor)).toBeNull(); // indent 1 still
    press(editor, 'Tab', { shiftKey: true });
    expect(first(editor).attrs?.indent ?? null).toBeNull();
    expect(placeholder(editor)).not.toBeNull();
  });

  it('goes when the empty paragraph is aligned, and returns when it is back to left', () => {
    const editor = make(emptyDocWithTitle(), labels);
    inBody(editor);
    editor.commands.setTextAlign('center');
    expect(placeholder(editor)).toBeNull();
    editor.commands.setTextAlign('left');
    expect(placeholder(editor)).not.toBeNull();
    expect(placeholder(editor)?.tagName).toBe('P'); // on the body paragraph, never the title
  });

  it('is not shown when the body already has content below it', () => {
    const editor = make(doc({ type: 'paragraph' }, para('later')), labels);
    expect(placeholder(editor)).toBeNull();
  });
});

describe('an untitled page', () => {
  const labels = {
    number: () => '5.',
    titlePlaceholder: 'Section title',
    bodyPlaceholder: 'Type here',
  };
  const make0 = (content: DocNode) => {
    const editor = new Editor({
      element: document.body.appendChild(document.createElement('div')),
      extensions: sectionExtensions('— page break —', () => undefined, labels, false),
      content,
    });
    editors.push(editor);
    return editor;
  };

  it('has no title line: it may start with any block, even a heading, and nothing is the title', () => {
    const editor = make0({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [text('Body heading')] },
        para('x'),
      ],
    });
    expect(editor.view.dom.querySelector('.rb-title')).toBeNull();
    // a first heading may carry marks and alignment here: it is an ordinary heading
    caretIn(editor, 'Body heading');
    editor.commands.setTextAlign('center');
    expect(json(editor).content?.[0].attrs?.textAlign).toBe('center');
    // the first node can be a paragraph
    editor.commands.setHeading({ level: 2 });
    editor.commands.setParagraph();
    expect(json(editor).content?.[0].type).toBe('paragraph');
  });

  it('shows the body placeholder on an empty first paragraph, and Enter in the first line splits it', () => {
    const editor = make0({ type: 'doc', content: [{ type: 'paragraph' }] });
    expect(editor.view.dom.querySelector('p.rb-empty')).toHaveAttribute(
      'data-placeholder',
      'Type here',
    );
    editor.commands.setTextSelection(1);
    press(editor, 'Tab');
    expect(editor.view.dom.querySelector('p.rb-empty')).toBeNull();
  });
});

describe('indent is a first-line indent, for one paragraph', () => {
  it('Enter after an indented paragraph starts an unindented one, and keeps its alignment', () => {
    const editor = make(doc(para('first', { indent: 2, textAlign: 'justify' })));
    caretIn(editor, 'first');
    expect(press(editor, 'Enter')).toBe(true); // the editor's own split
    const [one, two] = (json(editor).content ?? []).slice(1, 3);
    expect(one.attrs).toMatchObject({ indent: 2, textAlign: 'justify' });
    expect(two.attrs).toMatchObject({ indent: null, textAlign: 'justify' });
    // Tab on the new one indents it alone; the first keeps its own
    press(editor, 'Tab');
    const paras = (json(editor).content ?? []).slice(1, 3);
    expect(paras.map(p => p.attrs?.indent ?? null)).toEqual([2, 1]);
  });

  it('Shift+Tab takes one level off the paragraph it is pressed in', () => {
    const editor = make(doc(para('a', { indent: 3 }), para('b', { indent: 2 })));
    caretIn(editor, 'a');
    press(editor, 'Tab', { shiftKey: true });
    const [a, b] = (json(editor).content ?? []).slice(1, 3);
    expect([a.attrs?.indent, b.attrs?.indent]).toEqual([2, 2]);
  });

  it('is drawn as text-indent, never as a margin', () => {
    const editor = make(doc(para('a', { indent: 2 })));
    expect(editor.getHTML()).toContain('data-indent="2"');
    expect(editor.getHTML()).not.toMatch(/margin/);
  });
});

describe('a table without borders', () => {
  it('is read from data-borderless, shown by a class on its wrapper, and toggled for the table the caret is in', () => {
    const editor = make(doc(para('x')));
    editor.commands.setContent(
      '<h1>T</h1><table data-borderless="true"><tbody><tr><td colwidth="220">a</td><td>b</td></tr></tbody></table><p>after</p>',
    );
    const table = () => (json(editor).content ?? []).find(n => n.type === 'table')!;
    expect(table().attrs).toMatchObject({ borderless: true });
    expect(table().content![0].content![0].attrs?.colwidth).toEqual([220]);
    expect(editor.view.dom.querySelector('.rb-borderless')).not.toBeNull();
    expect(sanitizeDoc(json(editor)).content![1].attrs).toEqual({ borderless: true });

    caretIn(editor, 'a');
    editor.commands.setTableBorderless(false);
    expect(table().attrs?.borderless ?? null).toBeNull();
    expect(editor.view.dom.querySelector('.rb-borderless')).toBeNull();
    editor.commands.setTableBorderless(true);
    expect(table().attrs?.borderless).toBe(true);
    // outside a table it does nothing
    caretIn(editor, 'after');
    expect(editor.commands.setTableBorderless(false)).toBe(false);
  });

  it('a table inserted with the toolbar has borders', () => {
    const editor = make(doc(para('x')));
    caretIn(editor, 'x');
    editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true });
    const table = (json(editor).content ?? []).find(n => n.type === 'table')!;
    expect(table.attrs?.borderless ?? null).toBeNull();
  });
});

describe('the short form: checkbox, dotted line, bar', () => {
  const box = (checked = false): DocNode => ({ type: 'checkbox', attrs: { checked } });
  const boxes = (editor: Editor) => {
    const out: boolean[] = [];
    editor.state.doc.descendants(n => {
      if (n.type.name === 'checkbox') out.push(n.attrs.checked);
    });
    return out;
  };
  const posOfBox = (editor: Editor) => {
    let at = -1;
    editor.state.doc.descendants((n, pos) => {
      if (at < 0 && n.type.name === 'checkbox') at = pos;
    });
    return at;
  };

  it('a click ticks and clears a checkbox, and only while the text is editable', () => {
    const editor = make(doc({ type: 'paragraph', content: [box(), text(' a')] }));
    const click = () =>
      editor.view.someProp('handleClickOn', f =>
        f(
          editor.view,
          posOfBox(editor),
          editor.state.doc.nodeAt(posOfBox(editor))!,
          posOfBox(editor),
          new MouseEvent('click'),
          true,
        ),
      );
    expect(boxes(editor)).toEqual([false]);
    expect(click()).toBe(true);
    expect(boxes(editor)).toEqual([true]);
    click();
    expect(boxes(editor)).toEqual([false]);
    editor.setEditable(false);
    expect(click()).toBeFalsy();
    expect(boxes(editor)).toEqual([false]);
  });

  it('Space ticks a selected checkbox, and is left alone otherwise', () => {
    const editor = make(doc({ type: 'paragraph', content: [box(), text(' a')] }));
    caretIn(editor, ' a');
    expect(press(editor, ' ')).toBe(false); // an ordinary space in the text
    editor.commands.setNodeSelection(posOfBox(editor));
    expect(press(editor, ' ')).toBe(true);
    expect(boxes(editor)).toEqual([true]);
    expect(press(editor, ' ')).toBe(true);
    expect(boxes(editor)).toEqual([false]);
  });

  it('inserts an empty checkbox at the caret, read back from HTML as the book writes it, and drawn with its state', () => {
    const editor = make(doc(para('ab')));
    caretIn(editor, 'ab');
    editor.commands.insertCheckbox();
    expect(boxes(editor)).toEqual([false]);
    editor.commands.setContent(
      '<h1>T</h1><p><span data-type="checkbox" data-checked="true"></span> yes <span data-type="checkbox" data-checked="false"></span> no <span data-type="checkbox"></span></p>',
    );
    expect(boxes(editor)).toEqual([true, false, false]);
    const dom = Array.from(editor.view.dom.querySelectorAll('.rb-checkbox'));
    expect(dom.map(b => b.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
    expect(dom.every(b => b.getAttribute('role') === 'checkbox')).toBe(true);
  });

  it('is deleted whole (an atom), and is not allowed as a block', () => {
    const editor = make(doc({ type: 'paragraph', content: [text('a'), box(), text('b')] }));
    editor.commands.setNodeSelection(posOfBox(editor));
    editor.commands.deleteSelection();
    expect(boxes(editor)).toEqual([]);
    expect(first(editor).content?.map(n => n.text)).toEqual(['ab']);
  });

  it('toggles the dotted underline on a selection', () => {
    const editor = make(doc(para('hello')));
    editor.commands.setTextSelection({ from: 4, to: 9 });
    editor.commands.toggleDotted();
    expect(first(editor).content?.[0].marks).toEqual([{ type: 'dotted' }]);
    expect(editor.getHTML()).toContain('<span data-dotted="true" class="rb-dotted">hello</span>');
    editor.commands.toggleDotted();
    expect(first(editor).content?.[0].marks).toBeUndefined();
  });

  it('a blank dotted line is about 20 no-break spaces carrying the mark', () => {
    const editor = make(doc(para('ab')));
    caretIn(editor, 'ab');
    editor.commands.insertDottedLine();
    const run = (first(editor).content ?? []).find(n => n.marks?.some(m => m.type === 'dotted'))!;
    expect(run.text).toBe('\u00a0'.repeat(20));
  });

  it('typing into a blank line takes the place of a no-break space, and keeps the mark', () => {
    const editor = make(doc(para('ab')));
    caretIn(editor, 'ab');
    editor.commands.insertDottedLine();
    const start = editor.state.doc.firstChild!.nodeSize + 3; // after "ab": the first space of the line
    editor.commands.setTextSelection(start);
    const type = (t: string) =>
      editor.view.someProp('handleTextInput', f =>
        f(
          editor.view,
          editor.state.selection.from,
          editor.state.selection.from,
          t,
          () => editor.state.tr,
        ),
      );
    expect(type('x')).toBe(true);
    expect(type('y')).toBe(true);
    const runs = (first(editor).content ?? []).map(n => [
      n.text,
      !!n.marks?.some(m => m.type === 'dotted'),
    ]);
    expect(runs).toEqual([
      ['ab', false],
      ['xy' + '\u00a0'.repeat(18), true],
    ]);
    // text outside a blank line is typed as usual (not taken over)
    caretIn(editor, 'ab');
    expect(type('z')).toBeFalsy();
  });

  it('text typed after a blank line is plain (a unit after the line is not dotted), but a dotted toggle still reaches it', () => {
    const editor = make(doc(para('ab')));
    caretIn(editor, 'ab');
    editor.commands.insertDottedLine(); // the caret is after the line
    editor.view.dispatch(editor.state.tr.insertText('sqm'));
    const runs = (first(editor).content ?? []).map(n => [
      n.text,
      !!n.marks?.some(m => m.type === 'dotted'),
    ]);
    expect(runs).toEqual([
      ['ab', false],
      ['\u00a0'.repeat(20), true],
      ['sqm', false],
    ]);
    // the long way round: the saved doc reads back the same (the mark ends where the line does)
    expect(editor.getHTML()).toContain('</span>sqm');
  });

  it('typing into the middle or the last space of a blank line keeps the mark on what was typed', () => {
    const editor = make(doc(para('ab')));
    caretIn(editor, 'ab');
    editor.commands.insertDottedLine();
    const end = editor.state.selection.from; // after the 20th space
    editor.commands.setTextSelection(end - 1); // before the last one
    const typed = editor.view.someProp('handleTextInput', f =>
      f(editor.view, end - 1, end - 1, 'z', () => editor.state.tr),
    );
    expect(typed).toBe(true);
    const runs = (first(editor).content ?? []).map(n => [
      n.text,
      !!n.marks?.some(m => m.type === 'dotted'),
    ]);
    expect(runs).toEqual([
      ['ab', false],
      ['\u00a0'.repeat(19) + 'z', true],
    ]);
  });

  it('a grey bar heading: read from data-bar, written back, and not carried by the title line', () => {
    const editor = make(doc(para('x')));
    editor.commands.setContent('<h1>T</h1><h2 data-bar="true">Bar</h2><h2>Plain</h2>');
    const [, bar, plain] = json(editor).content ?? [];
    expect(bar.attrs).toMatchObject({ level: 2, bar: true });
    expect(plain.attrs?.bar ?? null).toBeNull();
    expect(editor.getHTML()).toContain('<h2 data-bar="true"');
    caretIn(editor, 'Bar');
    editor.commands.setNode('heading', { level: 2, bar: null }); // back to an ordinary heading: the bar goes
    expect(json(editor).content?.[1].attrs?.bar ?? null).toBeNull();
    // the title line cannot be made a bar
    caretIn(editor, 'T');
    editor.commands.setNode('heading', { level: 1, bar: true });
    expect(json(editor).content?.[0].attrs?.bar ?? null).toBeNull();
  });
});

describe('explicit left alignment, and the alignment the text really has', () => {
  const header = (t: string, attrs?: Record<string, unknown>): DocNode => ({
    type: 'table',
    content: [
      {
        type: 'tableRow',
        content: [
          { type: 'tableHeader', content: [para(t, attrs)] },
          { type: 'tableCell', content: [para('body')] },
        ],
      },
    ],
  });

  it('a header cell’s text is centre until someone chooses; choosing left stores "left", which the paragraph then carries', () => {
    const editor = make(doc(header('Name')));
    caretIn(editor, 'Name');
    expect(effectiveAlign(editor.state)).toBe('center'); // the header's own centring
    editor.commands.setTextAlign('left');
    expect(effectiveAlign(editor.state)).toBe('left'); // not null: that would fall back to the centring
    const cellPara = () =>
      json(editor).content?.[1].content?.[0].content?.[0].content?.[0] as DocNode;
    expect(cellPara().attrs?.textAlign).toBe('left');
    // the paragraph carries it in its own style, which beats what the header cell sets
    expect(editor.view.dom.querySelector('th p')).toHaveStyle({ textAlign: 'left' });
    editor.commands.setTextAlign('right');
    expect(effectiveAlign(editor.state)).toBe('right');
    // an ordinary cell and paragraph default to left
    caretIn(editor, 'body');
    expect(effectiveAlign(editor.state)).toBe('left');
  });

  it('left, in a header cell, is kept by sanitizeDoc', () => {
    const editor = make(doc(header('Name', { textAlign: 'left' })));
    const out = sanitizeDoc(json(editor));
    expect(JSON.stringify(out)).toContain('"textAlign":"left"');
  });

  it('the placeholder of an empty body paragraph stays while it is only set to left', () => {
    const editor = make(
      { type: 'doc', content: [{ type: 'paragraph' }] },
      { number: () => '', titlePlaceholder: 'T', bodyPlaceholder: 'Type' },
    );
    editor.commands.setTextSelection(editor.state.doc.firstChild!.nodeSize + 1);
    editor.commands.setTextAlign('left');
    expect(editor.view.dom.querySelector('p.rb-empty')).not.toBeNull();
  });
});

describe('the schema is the book’s container table', () => {
  const schema = () => make(doc(para('x'))).schema;
  const p = (t = 'a'): DocNode => para(t);
  const heading: DocNode = { type: 'heading', attrs: { level: 2 }, content: [text('h')] };
  const nestedTable: DocNode = { type: 'table', content: [row('n1', 'n2')] };
  const image: DocNode = {
    type: 'imageRow',
    attrs: { columns: 1 },
    content: [{ type: 'galleryImage', attrs: { photoId: 'a', caption: '' } }],
  };
  const valid = (node: DocNode) => {
    try {
      schema().nodeFromJSON(node).check();
      return true;
    } catch {
      return false;
    }
  };
  const inCell = (child: DocNode): DocNode => ({
    type: 'table',
    content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [child] }] }],
  });
  const inItem = (child: DocNode): DocNode => ({
    type: 'bulletList',
    content: [{ type: 'listItem', content: [p(), child] }],
  });

  it('a cell and a list item take paragraphs and lists', () => {
    const list: DocNode = { type: 'bulletList', content: [item('i')] };
    expect(valid(inCell(p()))).toBe(true);
    expect(valid(inCell(list))).toBe(true);
    expect(valid(inItem(list))).toBe(true);
    expect(valid(inItem(p('second')))).toBe(true);
  });

  it.each([
    ['a heading', heading],
    ['a table', nestedTable],
    ['a picture row', image],
    ['a page break', { type: 'pageBreak' } as DocNode],
  ])('a cell rejects %s, and so does a list item', (_, child) => {
    expect(valid(inCell(child))).toBe(false);
    expect(valid(inItem(child))).toBe(false);
  });

  it('a list item starts with a paragraph', () => {
    expect(
      valid({
        type: 'bulletList',
        content: [{ type: 'listItem', content: [{ type: 'bulletList', content: [item('i')] }] }],
      }),
    ).toBe(false);
  });

  it('pasting a heading or a table into a cell never nests them: the doc stays valid and nothing is lost', () => {
    const editor = make(doc({ type: 'table', content: [row('cell')] }));
    caretIn(editor, 'cell');
    editor.view.pasteHTML('<h2>Pasted head</h2><table><tr><td>one</td><td>two</td></tr></table>');
    const text = JSON.stringify(json(editor));
    for (const word of ['Pasted head', 'one', 'two']) expect(text).toContain(word);
    let nested = false;
    editor.state.doc.descendants((n, _pos, parent) => {
      if (['heading', 'table'].includes(n.type.name) && parent?.type.name !== 'doc') nested = true;
    });
    expect(nested).toBe(false);
    expect(() => editor.state.doc.check()).not.toThrow();
    // what the API sees keeps its shape
    expect(JSON.stringify(sanitizeDoc(json(editor)))).toContain('Pasted head');
  });

  it('a heading, a page break or a picture inserted with the caret in a cell lands outside it, never in it', () => {
    for (const node of [
      { type: 'pageBreak' } as DocNode,
      image,
      { type: 'heading', attrs: { level: 2 }, content: [text('H')] } as DocNode,
    ]) {
      const editor = make(doc({ type: 'table', content: [row('cell')] }));
      caretIn(editor, 'cell');
      editor.chain().focus().insertContent(node).run();
      let inside = false;
      editor.state.doc.descendants((n, _pos, parent) => {
        if (
          ['pageBreak', 'imageRow', 'heading'].includes(n.type.name) &&
          parent?.type.name !== 'doc' &&
          n.type.name !== 'text'
        )
          inside = true;
      });
      expect(inside).toBe(false);
      expect(editor.state.doc.firstChild?.type.name).toBe('heading'); // the title is still first
    }
    const editor = make(doc({ type: 'table', content: [row('cell')] }));
    caretIn(editor, 'cell');
    expect(editor.can().setNode('heading', { level: 2 })).toBe(false); // the style cannot be put on a cell's paragraph
  });
});

describe('splitting a line with a dotted blank in it', () => {
  it('Enter in the middle of a blank leaves nothing stored to type with: what is typed next is plain', () => {
    const editor = make(doc(para('ab')));
    caretIn(editor, 'ab');
    editor.commands.insertDottedLine();
    editor.commands.setTextSelection(editor.state.selection.from - 5);
    editor.commands.splitBlock();
    expect(editor.state.storedMarks?.some(m => m.type.name === 'dotted') ?? false).toBe(false);
    // the rest of the blank went on to the new paragraph, as it was
    const second = json(editor).content![2];
    expect(second.content![0].text).toBe('\u00a0'.repeat(5));
    expect(second.content![0].marks).toEqual([{ type: 'dotted' }]);
  });

  it('a dotted toggle on an empty line still works (nothing was split)', () => {
    const editor = make(doc(para('ab')));
    caretIn(editor, 'ab');
    editor.commands.splitBlock();
    editor.commands.toggleDotted();
    expect(editor.state.storedMarks?.some(m => m.type.name === 'dotted')).toBe(true);
    editor.view.dispatch(editor.state.tr.insertText('x'));
    expect(json(editor).content![2].content![0].marks).toEqual([{ type: 'dotted' }]);
  });
});

describe('the title line that is left out of print', () => {
  it('carries hideTitle through the editor (kept by the title guard), writes data-hide-title, and reads it back', () => {
    const labels = {
      number: () => '2.',
      titlePlaceholder: 'T',
      bodyPlaceholder: 'B',
      hiddenNote: 'Not printed',
    };
    const editor = make(
      doc(
        { type: 'heading', attrs: { level: 1, hideTitle: true }, content: [text('Head')] },
        para('body'),
      ),
      labels,
    );
    expect(json(editor).content![0].attrs).toMatchObject({ level: 1, hideTitle: true });
    expect(editor.getHTML()).toContain('data-hide-title="true"');
    // typing in the title does not lose it (the guard that keeps the line a plain level 1 leaves it)
    caretIn(editor, 'Head');
    editor.view.dispatch(editor.state.tr.insertText('!'));
    expect(json(editor).content![0].attrs).toMatchObject({ hideTitle: true });
    const title = editor.view.dom.querySelector('h1')!;
    expect(title).toHaveClass('rb-title', 'rb-title-hidden');
    expect(title).toHaveAttribute('data-hidden-note', 'Not printed');
    expect(title).toHaveAttribute('data-number', '2.');
    const again = make(editor.getHTML() as unknown as DocNode);
    editor.commands.setContent(editor.getHTML());
    expect(json(editor).content![0].attrs).toMatchObject({ hideTitle: true });
    expect(again).toBeDefined();
  });

  it('a printed title has no marker', () => {
    const editor = make(doc(para('body')));
    expect(editor.view.dom.querySelector('h1')).not.toHaveClass('rb-title-hidden');
    expect(editor.getHTML()).not.toContain('data-hide-title');
  });
});

describe('the page-break rule that turns the paper', () => {
  const labels = { plain: 'plain', landscape: 'to landscape', portrait: 'to portrait' };
  const make2 = (content: DocNode) =>
    new Editor({
      element: document.body.appendChild(document.createElement('div')),
      extensions: sectionExtensions(labels, () => undefined, undefined, false),
      content,
    });

  it('reads the orientation from the html, writes it back, and says what the break does', () => {
    const editor = make2({
      type: 'doc',
      content: [
        { type: 'paragraph' },
        { type: 'pageBreak', attrs: { orientation: 'landscape' } },
        { type: 'paragraph' },
      ],
    });
    const rule = editor.view.dom.querySelector('.rb-page-break')!;
    expect(rule).toHaveAttribute('data-orientation', 'landscape');
    expect(rule).toHaveAttribute('data-label', 'to landscape');
    editor.commands.setContent(editor.getHTML());
    expect((editor.getJSON() as DocNode).content![1].attrs).toMatchObject({
      orientation: 'landscape',
    });
    editor.destroy();
  });

  it('a plain break (or an unknown word) is plain: no data-orientation, the plain label', () => {
    const editor = make2({
      type: 'doc',
      content: [{ type: 'paragraph' }, { type: 'pageBreak' }, { type: 'paragraph' }],
    });
    const rule = editor.view.dom.querySelector('.rb-page-break')!;
    expect(rule).not.toHaveAttribute('data-orientation');
    expect(rule).toHaveAttribute('data-label', 'plain');
    editor.commands.setContent(
      '<p>a</p><div data-type="pageBreak" data-orientation="sideways"></div><p>b</p>',
    );
    expect(((editor.getJSON() as DocNode).content![1].attrs ?? {}).orientation ?? null).toBeNull();
    editor.destroy();
  });
});

describe('compact tables', () => {
  it('setTableCompact toggles the attribute on the table around the caret, and the table is marked for the editor\u2019s CSS', () => {
    const editor = make(doc({ type: 'table', content: [row('a', 'b')] }));
    caretIn(editor, 'a');
    expect(editor.commands.setTableCompact(true)).toBe(true);
    expect((json(editor).content![1] as DocNode).attrs).toMatchObject({ compact: true });
    expect(editor.view.dom.querySelector('.rb-compact')).not.toBeNull();
    expect(editor.getHTML()).toContain('data-compact="true"');
    editor.commands.setTableCompact(false);
    expect((json(editor).content![1] as DocNode).attrs?.compact ?? null).toBeNull();
    expect(editor.view.dom.querySelector('.rb-compact')).toBeNull();
    // outside a table there is nothing to do
    caretIn(editor, 'T');
    expect(editor.commands.setTableCompact(true)).toBe(false);
  });

  it('compact and borderless go together on one table', () => {
    const editor = make(
      doc({ type: 'table', attrs: { borderless: true, compact: true }, content: [row('a')] }),
    );
    const wrapper = editor.view.dom.querySelector('.rb-compact')!;
    expect(wrapper).toHaveClass('rb-borderless');
  });
});

describe('a picture in a table cell', () => {
  const ID = '0b8f6b2e-5d3a-4c1e-9a77-3f2b1c0d9e81';
  const image = (n = ID): DocNode => ({
    type: 'galleryImage',
    attrs: { photoId: n, caption: 'P' },
  });
  const table = (): DocNode => ({ type: 'table', content: [row('a', 'b'), row('c', 'd')] });
  const tableJson = (e: Editor) => json(e).content!.find(n => n.type === 'table') as DocNode;
  const cellOf = (e: Editor, r: number, c: number) => tableJson(e).content![r].content![c].content!;

  it('the schema takes a galleryImage in a cell, and nowhere else but an image row', () => {
    const schema = make(doc(para('x'))).schema;
    const ok = (n: DocNode) => {
      try {
        schema.nodeFromJSON(n).check();
        return true;
      } catch {
        return false;
      }
    };
    const inCell = (...c: DocNode[]): DocNode => ({
      type: 'table',
      content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: c }] }],
    });
    expect(ok(inCell(para('a'), image(), image()))).toBe(true); // stacked
    expect(ok(inCell(image()))).toBe(true);
    expect(
      ok({ type: 'bulletList', content: [{ type: 'listItem', content: [para('i'), image()] }] }),
    ).toBe(false);
    expect(ok({ type: 'doc', content: [image()] })).toBe(false); // never loose in the doc
    // still no row of pictures, table, heading or page break in a cell
    const row2: DocNode = { type: 'imageRow', attrs: { columns: 1 }, content: [image()] };
    for (const bad of [
      row2,
      table(),
      { type: 'heading', attrs: { level: 2 }, content: [text('h')] } as DocNode,
      { type: 'pageBreak' } as DocNode,
    ])
      expect(ok(inCell(para('a'), bad))).toBe(false);
  });

  it('insertCellImages puts pictures after the paragraph with the caret, selects the first, and does nothing outside a cell', () => {
    const editor = make(doc(para('out'), table()));
    caretIn(editor, 'a');
    expect(
      editor.commands.insertCellImages([
        { photoId: ID, caption: 'one' },
        { photoId: ID, caption: 'two' },
      ]),
    ).toBe(true);
    expect(cellOf(editor, 0, 0).map(n => n.type)).toEqual([
      'paragraph',
      'galleryImage',
      'galleryImage',
    ]);
    expect(cellOf(editor, 0, 1).map(n => n.type)).toEqual(['paragraph']);
    expect(editor.state.selection.constructor.name).toBe('NodeSelection');
    caretIn(editor, 'out');
    expect(editor.commands.insertCellImages([{ photoId: ID, caption: '' }])).toBe(false);
  });

  it('undo and redo keep the table whole: same rows and cells every step, nothing for the table plugin to mend', () => {
    const editor = make(doc(table()));
    const shape = () =>
      JSON.stringify(
        tableJson(editor).content!.map(r =>
          r.content!.map(c => [c.attrs?.colspan, c.attrs?.rowspan, c.content!.map(n => n.type)]),
        ),
      );
    const before = shape();
    caretIn(editor, 'b');
    editor.commands.insertCellImages([{ photoId: ID, caption: 'x' }]);
    const after = shape();
    expect(after).not.toBe(before);
    expect(fixTables(editor.state)).toBeFalsy();
    for (let i = 0; i < 3; i++) {
      editor.commands.undo();
      expect(shape()).toBe(before);
      expect(fixTables(editor.state)).toBeFalsy();
      expect(() => editor.state.doc.check()).not.toThrow();
      editor.commands.redo();
      expect(shape()).toBe(after);
      expect(fixTables(editor.state)).toBeFalsy();
    }
    expect(editor.can().undo()).toBe(true);
  });

  it('resize (setImageWidth) and delete (deleteImage) work on a picture in a cell, and delete takes only the picture', () => {
    const editor = make(doc(table()));
    caretIn(editor, 'c');
    editor.commands.insertCellImages([{ photoId: ID, caption: 'x' }]);
    expect(editor.commands.setImageWidth(40)).toBe(true);
    expect(cellOf(editor, 1, 0)[1].attrs).toMatchObject({ width: 40 });
    expect(editor.commands.setImageWidth(5)).toBe(true); // below 10 is no width: the cell's
    expect(cellOf(editor, 1, 0)[1].attrs?.width ?? null).toBeNull();
    editor.commands.setNodeSelection(editor.state.doc.resolve(0).posAtIndex(0) + 0); // no-op guard
    const sel = (() => {
      let at = -1;
      editor.state.doc.descendants((n, p) => {
        if (n.type.name === 'galleryImage') at = p;
      });
      return at;
    })();
    editor.commands.setNodeSelection(sel);
    expect(editor.commands.deleteImage()).toBe(true);
    expect(cellOf(editor, 1, 0).map(n => n.type)).toEqual(['paragraph']);
    expect(tableJson(editor).content).toHaveLength(2);
    expect(() => editor.state.doc.check()).not.toThrow();
  });

  it('the figure carries the width for the CSS (the book gives a cell figure N% and the picture fills it): data-w and --rb-w, off at 100%', () => {
    const editor = make(doc(table()));
    caretIn(editor, 'a');
    editor.commands.insertCellImages([{ photoId: ID, caption: 'cap' }]);
    const fig = () => editor.view.dom.querySelector('td figure') as HTMLElement;
    expect(fig()).not.toHaveAttribute('data-w');
    editor.commands.setImageWidth(60);
    expect(fig()).toHaveAttribute('data-w');
    expect(fig().style.getPropertyValue('--rb-w')).toBe('60%');
    editor.commands.setImageWidth(100);
    expect(fig()).not.toHaveAttribute('data-w');
    expect(fig().style.getPropertyValue('--rb-w')).toBe('');
    expect(fig().querySelector('figcaption')?.textContent).toBe('cap'); // the caption shows under the picture
  });

  it('a picture that is the only thing in a cell can be deleted: the cell gets its paragraph back', () => {
    const lone: DocNode = {
      type: 'table',
      content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [image()] }] }],
    };
    const editor = make(doc(lone));
    let at = -1;
    editor.state.doc.descendants((n, p) => {
      if (n.type.name === 'galleryImage') at = p;
    });
    editor.commands.setNodeSelection(at);
    expect(editor.commands.deleteImage()).toBe(true);
    expect(cellOf(editor, 0, 0).map(n => n.type)).toEqual(['paragraph']);
    expect(() => editor.state.doc.check()).not.toThrow();
  });

  it('pasting a row of pictures and a table into a cell never leaves them in it', () => {
    const editor = make(doc(table()));
    caretIn(editor, 'a');
    editor.view.pasteHTML(
      '<div data-type="imageRow" data-columns="1"><figure data-photo-id="' +
        ID +
        '"></figure></div><table><tr><td>zz</td></tr></table>',
    );
    let bad = false;
    editor.state.doc.descendants((n, _p, parent) => {
      if (
        ['imageRow', 'table'].includes(n.type.name) &&
        parent &&
        ['tableCell', 'tableHeader'].includes(parent.type.name)
      )
        bad = true;
    });
    expect(bad).toBe(false);
    expect(() => editor.state.doc.check()).not.toThrow();
  });
});

describe('a line above or below a picture', () => {
  const ID = '0b8f6b2e-5d3a-4c1e-9a77-3f2b1c0d9e81';
  const image = (caption = 'P'): DocNode => ({
    type: 'galleryImage',
    attrs: { photoId: ID, caption },
  });
  const imageRow = (...n: DocNode[]): DocNode => ({
    type: 'imageRow',
    attrs: { columns: n.length },
    content: n,
  });
  const types = (nodes: DocNode[] | undefined) => (nodes ?? []).map(n => n.type);
  const selectImage = (editor: Editor, nth = 1) => {
    let seen = 0;
    let at = -1;
    editor.state.doc.descendants((n, p) => {
      if (n.type.name === 'galleryImage' && ++seen === nth) at = p;
    });
    editor.commands.setNodeSelection(at);
  };
  const caretParent = (editor: Editor) => editor.state.selection.$from.parent;
  const cellTable = (...content: DocNode[]): DocNode => ({
    type: 'table',
    content: [
      {
        type: 'tableRow',
        content: [
          { type: 'tableCell', content },
          { type: 'tableCell', content: [para('side')] },
        ],
      },
    ],
  });
  const cell = (e: Editor) =>
    json(e).content!.find(n => n.type === 'table')!.content![0].content![0].content!;
  const untitled = (content: DocNode) =>
    new Editor({
      element: document.body.appendChild(document.createElement('div')),
      extensions: sectionExtensions('—', () => undefined, undefined, false),
      content,
    });

  describe('a row of pictures (top level)', () => {
    it('Enter makes a line after the WHOLE row, the caret in it; Shift+Enter one before the row', () => {
      const editor = make(doc(para('a'), imageRow(image(), image('Q')), para('z')));
      selectImage(editor, 2); // the second picture of the row
      expect(press(editor, 'Enter')).toBe(true);
      expect(types(json(editor).content)).toEqual([
        'heading',
        'paragraph',
        'imageRow',
        'paragraph',
        'paragraph',
      ]);
      expect(caretParent(editor).type.name).toBe('paragraph');
      expect(caretParent(editor).content.size).toBe(0);
      expect(editor.state.selection.$from.index(0)).toBe(3); // the new line, after the row
      // the row was not split
      expect((json(editor).content![2] as DocNode).content).toHaveLength(2);

      selectImage(editor, 1);
      expect(press(editor, 'Enter', { shiftKey: true })).toBe(true);
      expect(types(json(editor).content)).toEqual([
        'heading',
        'paragraph',
        'paragraph',
        'imageRow',
        'paragraph',
        'paragraph',
      ]);
      expect(editor.state.selection.$from.index(0)).toBe(2); // the new line, before the row
    });

    it('the row itself selected (not one of its pictures) gets the same', () => {
      const editor = make(doc(para('a'), imageRow(image()), para('z')));
      let at = -1;
      editor.state.doc.descendants((n, p) => {
        if (n.type.name === 'imageRow') at = p;
      });
      editor.commands.setNodeSelection(at);
      expect(press(editor, 'Enter')).toBe(true);
      expect(types(json(editor).content)).toEqual([
        'heading',
        'paragraph',
        'imageRow',
        'paragraph',
        'paragraph',
      ]);
    });

    it('one Undo puts it all back: the same doc, and the same again after Redo', () => {
      const editor = make(doc(para('a'), imageRow(image()), para('z')));
      const before = JSON.stringify(json(editor));
      selectImage(editor);
      press(editor, 'Enter');
      const after = JSON.stringify(json(editor));
      expect(after).not.toBe(before);
      editor.commands.undo();
      expect(JSON.stringify(json(editor))).toBe(before);
      editor.commands.redo();
      expect(JSON.stringify(json(editor))).toBe(after);
    });

    it('typing in the new line is ordinary text; with no picture selected Enter is as it was', () => {
      const editor = make(doc(para('a'), imageRow(image())));
      selectImage(editor);
      press(editor, 'Enter');
      editor.view.dispatch(editor.state.tr.insertText('typed'));
      expect(
        json(editor).content!.some(n => n.type === 'paragraph' && n.content?.[0]?.text === 'typed'),
      ).toBe(true);
      caretIn(editor, 'a');
      press(editor, 'Enter');
      expect(types(json(editor).content).filter(t => t === 'paragraph').length).toBeGreaterThan(2); // split as usual
    });
  });

  describe('a picture in a table cell', () => {
    it('Enter makes a line after it in the SAME cell, Shift+Enter one before it; the other cell and the table are untouched', () => {
      const editor = make(doc(cellTable(para('c'), image(), para('d'))));
      selectImage(editor);
      expect(press(editor, 'Enter')).toBe(true);
      expect(types(cell(editor))).toEqual(['paragraph', 'galleryImage', 'paragraph', 'paragraph']);
      expect(caretParent(editor).content.size).toBe(0);
      expect(
        editor.state.selection.$from.node(editor.state.selection.$from.depth - 1).type.name,
      ).toBe('tableCell');
      selectImage(editor);
      expect(press(editor, 'Enter', { shiftKey: true })).toBe(true);
      expect(types(cell(editor))).toEqual([
        'paragraph',
        'paragraph',
        'galleryImage',
        'paragraph',
        'paragraph',
      ]);
      const t = json(editor).content!.find(n => n.type === 'table')!;
      expect(t.content![0].content![1].content!.map(n => n.type)).toEqual(['paragraph']);
      expect(fixTables(editor.state)).toBeFalsy();
      expect(() => editor.state.doc.check()).not.toThrow();
    });

    it('a picture that is the only thing in the cell gets its lines above and below', () => {
      const editor = make(doc(cellTable(image())));
      selectImage(editor);
      press(editor, 'Enter');
      selectImage(editor);
      press(editor, 'Enter', { shiftKey: true });
      expect(types(cell(editor))).toEqual(['paragraph', 'galleryImage', 'paragraph']);
    });

    it('Undo and Redo keep the table whole, one step each', () => {
      const editor = make(doc(cellTable(para('c'), image())));
      // the editor keeps an empty line after a last table; it is not part of what is compared
      const shape = () =>
        JSON.stringify(
          json(editor).content!.filter(
            (n, i, all) => !(i === all.length - 1 && n.type === 'paragraph' && !n.content),
          ),
        );
      const before = shape();
      selectImage(editor);
      press(editor, 'Enter');
      const after = shape();
      for (let i = 0; i < 2; i++) {
        editor.commands.undo();
        expect(shape()).toBe(before);
        expect(fixTables(editor.state)).toBeFalsy();
        editor.commands.redo();
        expect(shape()).toBe(after);
        expect(fixTables(editor.state)).toBeFalsy();
      }
    });
  });

  describe('clicking and dragging a picture', () => {
    const down = (target: Element, init: MouseEventInit = {}) => {
      const event = new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        ...init,
      });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const figures = (editor: Editor) =>
      [...editor.view.dom.querySelectorAll('figure.rb-figure')] as HTMLElement[];

    it('pressing on the picture, its caption or the room beside it selects that picture, in a row and in a cell; the press is not cancelled (the drag still starts)', () => {
      const editor = make(doc(para('a'), imageRow(image('R')), cellTable(para('c'), image('C'))));
      const [inRow, inCell] = figures(editor);
      for (const target of [
        inRow,
        inRow.querySelector('img')!,
        inRow.querySelector('figcaption')!,
      ]) {
        caretIn(editor, 'a');
        expect(down(target)).toBe(false); // nothing cancelled: the browser may start the drag
        expect(editor.state.selection).toBeInstanceOf(NodeSelection);
        expect((editor.state.selection as NodeSelection).node.attrs.caption).toBe('R');
      }
      for (const target of [
        inCell,
        inCell.querySelector('img')!,
        inCell.querySelector('figcaption')!,
      ]) {
        caretIn(editor, 'a');
        down(target);
        expect((editor.state.selection as NodeSelection).node.attrs.caption).toBe('C');
      }
    });

    it('a picture is draggable at all times, not only once it is selected', () => {
      const editor = make(doc(imageRow(image('R')), cellTable(para('c'), image('C'))));
      for (const fig of figures(editor)) expect(fig.draggable).toBe(true);
    });

    it('a picture that already is the selection stays it (no second dispatch, no caret into the next text)', () => {
      const editor = make(doc(imageRow(image('R')), para('after')));
      selectImage(editor);
      const before = editor.state;
      down(figures(editor)[0].querySelector('img')!);
      expect(editor.state.doc).toBe(before.doc);
      expect(editor.state.selection.eq(before.selection)).toBe(true);
    });

    it('a right click, a shift/ctrl/cmd click, and a click elsewhere are left to the editor; nothing is selected in a read-only editor', () => {
      const editor = make(doc(para('a'), imageRow(image('R'))));
      const fig = figures(editor)[0];
      caretIn(editor, 'a');
      down(fig, { button: 2 });
      down(fig, { shiftKey: true });
      down(fig, { metaKey: true });
      expect(editor.state.selection).not.toBeInstanceOf(NodeSelection);
      down(editor.view.dom.querySelector('p')!);
      expect(editor.state.selection).not.toBeInstanceOf(NodeSelection);
      editor.setEditable(false);
      down(fig);
      expect(editor.state.selection).not.toBeInstanceOf(NodeSelection);
    });
  });

  describe('dropping a picture', () => {
    /** A drag of the selected picture (or row) to document position `pos`; `y` above 0 is the lower half of the block under the pointer. */
    const drop = (
      editor: Editor,
      pos: number,
      { y = 5, x = 5, move = true }: { y?: number; x?: number; move?: boolean } = {},
    ) => {
      const view = editor.view;
      const slice = view.state.selection.content();
      (view as unknown as { dragging: unknown }).dragging = { slice, move };
      (view as unknown as { posAtCoords: unknown }).posAtCoords = () => ({ pos, inside: -1 });
      const event = new MouseEvent('drop', {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        ctrlKey: !move,
        altKey: !move,
      });
      Object.defineProperty(event, 'dataTransfer', {
        value: { getData: () => '', types: [], files: [] },
      });
      view.dom.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const textPos = (editor: Editor, needle: string) => {
      let at = -1;
      editor.state.doc.descendants((n, p) => {
        if (at < 0 && n.isText && n.text === needle) at = p + 1;
      });
      return at;
    };
    // (the empty line the editor keeps after a last picture row or table is not part of what is compared)
    const top = (e: Editor) =>
      (json(e).content ?? [])
        .filter((n, i, all) => !(i === all.length - 1 && n.type === 'paragraph' && !n.content))
        .map(n =>
          n.type === 'imageRow'
            ? `row(${n.content!.map(i => i.attrs?.caption).join(',')})`
            : n.type === 'paragraph'
              ? `p:${n.content?.[0]?.text ?? ''}`
              : n.type,
        );
    const cellsOf = (e: Editor) =>
      (json(e).content!.find(n => n.type === 'table')!.content![0].content ?? []).map(c =>
        c.content!.map(n =>
          n.type === 'galleryImage' ? `img:${n.attrs?.caption}` : `p:${n.content?.[0]?.text ?? ''}`,
        ),
      );
    const noLoosePicture = (e: Editor) =>
      (json(e).content ?? []).every(n => n.type !== 'galleryImage');

    it('a lone picture (a row of one) dropped between blocks moves: its old row goes, a row of its own comes', () => {
      const editor = make(doc(para('a'), imageRow(image('R')), para('z')));
      selectImage(editor);
      expect(drop(editor, textPos(editor, 'a'), { y: 5 })).toBe(true); // below the middle of the paragraph "a"
      expect(top(editor)).toEqual(['heading', 'p:a', 'row(R)', 'p:z']);
      expect(noLoosePicture(editor)).toBe(true);
      expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    });

    it('a picture dragged out of a row of two leaves the other where it is, and gets a row of its own', () => {
      const editor = make(doc(para('a'), imageRow(image('R1'), image('R2')), para('z')));
      selectImage(editor, 1);
      drop(editor, textPos(editor, 'z'), { y: 5 });
      expect(top(editor)).toEqual(['heading', 'p:a', 'row(R2)', 'p:z', 'row(R1)']);
    });

    it('dropped on a row with room, a lone picture joins it where the pointer is, and the row\u2019s columns follow', () => {
      const editor = make(
        doc(imageRow(image('R1')), para('a'), imageRow(image('S1'), image('S2'))),
      );
      selectImage(editor, 1);
      let row2 = -1;
      editor.state.doc.descendants((n, p) => {
        if (n.type.name === 'imageRow') row2 = p;
      });
      editor.state.doc.forEach((n, p) => {
        if (n.type.name === 'imageRow') row2 = p;
      });
      drop(editor, row2 + 1, { x: 5 }); // the pointer is right of the pictures' middles (no layout: they all sit at 0)
      expect(top(editor)).toEqual(['heading', 'p:a', 'row(S1,S2,R1)']);
      expect(
        (json(editor).content!.find(n => n.type === 'imageRow') as DocNode).attrs,
      ).toMatchObject({ columns: 3 });
    });

    it('a full row (three) is not joined: the picture lands beside it as a row of its own', () => {
      const editor = make(
        doc(imageRow(image('A')), para('a'), imageRow(image('B1'), image('B2'), image('B3'))),
      );
      selectImage(editor, 1);
      let row2 = -1;
      editor.state.doc.forEach((n, p) => {
        if (n.type.name === 'imageRow') row2 = p;
      });
      drop(editor, row2 + 1);
      expect(top(editor)).toEqual(['heading', 'p:a', 'row(B1,B2,B3)', 'row(A)']);
    });

    it('from a cell to another cell: a bare picture there, and the first cell keeps a paragraph', () => {
      const editor = make(doc(cellTable(image('C'))));
      selectImage(editor);
      drop(editor, textPos(editor, 'side'), { y: 5 });
      expect(cellsOf(editor)).toEqual([['p:'], ['p:side', 'img:C']]);
      expect(noLoosePicture(editor)).toBe(true);
    });

    it('from a cell out to the document: it becomes an image row, never a loose picture', () => {
      const editor = make(doc(para('a'), cellTable(para('c'), image('C'))));
      selectImage(editor);
      drop(editor, textPos(editor, 'a'), { y: 5 });
      expect(top(editor)).toEqual(['heading', 'p:a', 'row(C)', 'table']);
      expect(cellsOf(editor)[0]).toEqual(['p:c']);
      expect(noLoosePicture(editor)).toBe(true);
    });

    it('from a row into a cell: a bare picture in the cell; a whole row dragged into a cell gives its pictures, stacked', () => {
      const editor = make(doc(imageRow(image('R')), cellTable(para('c'))));
      selectImage(editor);
      drop(editor, textPos(editor, 'c'), { y: 5 });
      expect(cellsOf(editor)[0]).toEqual(['p:c', 'img:R']);
      expect(top(editor)[1]).toBe('table');
      // a row selected as a whole
      const two = make(doc(imageRow(image('X'), image('Y')), cellTable(para('c'))));
      let at = -1;
      two.state.doc.forEach((n, p) => {
        if (n.type.name === 'imageRow') at = p;
      });
      two.commands.setNodeSelection(at);
      drop(two, textPos(two, 'c'), { y: 5 });
      expect(cellsOf(two)[0]).toEqual(['p:c', 'img:X', 'img:Y']);
    });

    it('copying (not moving) leaves the original', () => {
      const editor = make(doc(para('a'), imageRow(image('R')), para('z')));
      selectImage(editor);
      drop(editor, textPos(editor, 'z'), { y: 5, move: false });
      expect(top(editor)).toEqual(['heading', 'p:a', 'row(R)', 'p:z', 'row(R)']);
    });

    it('dropped on itself (its own row, or the edge next to it), nothing changes; the title line stays first', () => {
      const editor = make(doc(para('a'), imageRow(image('R')), para('z')));
      selectImage(editor);
      const before = JSON.stringify(json(editor));
      let row = -1;
      editor.state.doc.forEach((n, p) => {
        if (n.type.name === 'imageRow') row = p;
      });
      expect(drop(editor, row + 1)).toBe(true);
      expect(JSON.stringify(json(editor))).toBe(before);
      // above the title line is not a place: it goes below it
      selectImage(editor);
      drop(editor, 1, { y: -1 });
      expect(top(editor)[0]).toBe('heading');
    });

    it('one Undo puts it back (the same doc), and the table plugin has nothing to mend', () => {
      const editor = make(doc(para('a'), cellTable(para('c'), image('C'))));
      const shape = () =>
        JSON.stringify(
          (json(editor).content ?? []).filter(
            (n, i, all) => !(i === all.length - 1 && n.type === 'paragraph' && !n.content),
          ),
        );
      const before = shape();
      selectImage(editor);
      drop(editor, textPos(editor, 'a'), { y: 5 });
      expect(shape()).not.toBe(before);
      expect(fixTables(editor.state)).toBeFalsy();
      editor.commands.undo();
      expect(shape()).toBe(before);
      expect(fixTables(editor.state)).toBeFalsy();
      editor.commands.redo();
      expect(top(editor)[2]).toBe('row(C)');
      expect(() => editor.state.doc.check()).not.toThrow();
    });
  });

  describe('reordering the pictures of a row', () => {
    /** Each picture of the row is 100px wide, side by side from 0 (jsdom has no layout). */
    const lay = (editor: Editor) => {
      [...editor.view.dom.querySelectorAll('figure.rb-figure')].forEach((fig, i) => {
        (fig as HTMLElement).getBoundingClientRect = () =>
          ({
            left: i * 100,
            right: i * 100 + 100,
            width: 100,
            top: 0,
            bottom: 50,
            height: 50,
            x: i * 100,
            y: 0,
            toJSON: () => ({}),
          }) as DOMRect;
      });
    };
    const rowPos = (editor: Editor) => {
      let at = -1;
      editor.state.doc.forEach((n, p) => {
        if (n.type.name === 'imageRow' && at < 0) at = p;
      });
      return at;
    };
    const dragOver = (editor: Editor, x: number, type: 'drop' | 'dragover' = 'drop') => {
      const view = editor.view;
      (view as unknown as { dragging: unknown }).dragging = {
        slice: view.state.selection.content(),
        move: true,
      };
      (view as unknown as { posAtCoords: unknown }).posAtCoords = () => ({
        pos: rowPos(editor) + 1,
        inside: -1,
      });
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: 5,
      });
      Object.defineProperty(event, 'dataTransfer', {
        value: { getData: () => '', types: [], files: [] },
      });
      if (type === 'dragover') {
        // straight to the picture handlers: the editor's drop cursor draws into the page, which a test has none of
        view.someProp('handleDOMEvents', h => {
          h.dragover?.(view, event as unknown as DragEvent);
          return false;
        });
      } else view.dom.dispatchEvent(event);
    };
    const order = (editor: Editor) =>
      ((json(editor).content!.find(n => n.type === 'imageRow') as DocNode).content ?? []).map(
        n => n.attrs?.caption,
      );
    const rowAttrs = (editor: Editor) =>
      (json(editor).content!.find(n => n.type === 'imageRow') as DocNode).attrs;
    const three = () => doc(imageRow(image('A'), image('B'), image('C')));

    it('a picture dropped on the left or right half of another picture of its row goes before or after it', () => {
      const editor = make(three());
      lay(editor);
      selectImage(editor, 1); // A
      dragOver(editor, 160); // right half of B: after B
      expect(order(editor)).toEqual(['B', 'A', 'C']);
      selectImage(editor, 3); // C
      lay(editor);
      dragOver(editor, 10); // left half of the first: before it
      expect(order(editor)).toEqual(['C', 'B', 'A']);
      selectImage(editor, 1); // C again, first now
      lay(editor);
      dragOver(editor, 290); // past the last
      expect(order(editor)).toEqual(['B', 'A', 'C']);
    });

    it('in a row of two the picture dropped on the other one swaps them', () => {
      const editor = make(doc(imageRow(image('L'), image('R'))));
      lay(editor);
      selectImage(editor, 1);
      dragOver(editor, 190); // right half of R
      expect(order(editor)).toEqual(['R', 'L']);
      lay(editor);
      selectImage(editor, 2); // L, now last
      dragOver(editor, 10); // left half of R, now first
      expect(order(editor)).toEqual(['L', 'R']);
    });

    it('where it already is changes nothing, and what the row had stays: columns, widths, alignments', () => {
      const editor = make(
        doc(
          imageRow(
            {
              type: 'galleryImage',
              attrs: { photoId: ID, caption: 'A', width: 40, align: 'left' },
            },
            {
              type: 'galleryImage',
              attrs: { photoId: ID, caption: 'B', width: 60, align: 'right' },
            },
            image('C'),
          ),
        ),
      );
      lay(editor);
      selectImage(editor, 1);
      const before = JSON.stringify(json(editor));
      dragOver(editor, 20); // its own left half
      dragOver(editor, 120); // the left half of B: just after itself
      expect(JSON.stringify(json(editor))).toBe(before);
      dragOver(editor, 290); // to the end
      const row = json(editor).content!.find(n => n.type === 'imageRow') as DocNode;
      expect(row.attrs).toMatchObject({ columns: 3 });
      expect(
        row.content!.map(n => [n.attrs?.caption, n.attrs?.width ?? null, n.attrs?.align ?? null]),
      ).toEqual([
        ['B', 60, 'right'],
        ['C', null, null],
        ['A', 40, 'left'],
      ]);
      expect(editor.state.selection).toBeInstanceOf(NodeSelection); // the moved picture stays selected
      expect((editor.state.selection as NodeSelection).node.attrs.caption).toBe('A');
    });

    it('one Undo puts the order back, and Redo does it again', () => {
      const editor = make(three());
      lay(editor);
      selectImage(editor, 1);
      dragOver(editor, 290);
      expect(order(editor)).toEqual(['B', 'C', 'A']);
      editor.commands.undo();
      expect(order(editor)).toEqual(['A', 'B', 'C']);
      editor.commands.redo();
      expect(order(editor)).toEqual(['B', 'C', 'A']);
    });

    it('dragged over a row a bar is shown where it would land, before or after a picture; none where it would not move; gone after the drop', () => {
      const editor = make(three());
      lay(editor);
      selectImage(editor, 1);
      const bar = () =>
        [...editor.view.dom.querySelectorAll('.rb-drop-before, .rb-drop-after')].map(e => [
          e.className.includes('before') ? 'before' : 'after',
          e.getAttribute('data-photo-id') && e.querySelector('figcaption')?.textContent,
        ]);
      dragOver(editor, 160, 'dragover'); // past B's middle: between B and C, drawn before C
      expect(bar()).toEqual([['before', 'C']]);
      dragOver(editor, 290, 'dragover'); // past the last: after C
      expect(bar()).toEqual([['after', 'C']]);
      dragOver(editor, 20, 'dragover'); // where A already is
      expect(bar()).toEqual([]);
      dragOver(editor, 60, 'dragover'); // just after A: the same place, so no bar
      expect(bar()).toEqual([]);
      dragOver(editor, 160, 'dragover');
      expect(bar()).toHaveLength(1);
      dragOver(editor, 160, 'drop');
      expect(bar()).toEqual([]);
    });

    it('over another row with room it shows the same bar; over a full row, none', () => {
      const editor = make(doc(imageRow(image('A')), para('x'), imageRow(image('B'), image('C'))));
      lay(editor);
      selectImage(editor, 1);
      const view = editor.view;
      let second = -1;
      editor.state.doc.forEach((n, p) => {
        if (n.type.name === 'imageRow') second = p;
      });
      (view as unknown as { dragging: unknown }).dragging = {
        slice: view.state.selection.content(),
        move: true,
      };
      (view as unknown as { posAtCoords: unknown }).posAtCoords = () => ({
        pos: second + 1,
        inside: -1,
      });
      const over = (x: number) => {
        const ev = new MouseEvent('dragover', {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: 5,
        });
        view.someProp('handleDOMEvents', h => {
          h.dragover?.(view, ev as unknown as DragEvent);
          return false;
        });
        return [...view.dom.querySelectorAll('.rb-drop-before, .rb-drop-after')].length;
      };
      expect(over(20)).toBe(1);
      const full = make(
        doc(imageRow(image('A')), para('x'), imageRow(image('B'), image('C'), image('D'))),
      );
      lay(full);
      selectImage(full, 1);
      (full.view as unknown as { dragging: unknown }).dragging = {
        slice: full.view.state.selection.content(),
        move: true,
      };
      let row2 = -1;
      full.state.doc.forEach((n, p) => {
        if (n.type.name === 'imageRow') row2 = p;
      });
      (full.view as unknown as { posAtCoords: unknown }).posAtCoords = () => ({
        pos: row2 + 1,
        inside: -1,
      });
      const fev = new MouseEvent('dragover', {
        bubbles: true,
        cancelable: true,
        clientX: 20,
        clientY: 5,
      });
      full.view.someProp('handleDOMEvents', h => {
        h.dragover?.(full.view, fev as unknown as DragEvent);
        return false;
      });
      expect(full.view.dom.querySelectorAll('.rb-drop-before, .rb-drop-after')).toHaveLength(0);
    });

    it('moveImageInRow shifts the selected picture one place, stops at the ends, and is one step to undo', () => {
      const editor = make(three());
      selectImage(editor, 2);
      expect(editor.commands.moveImageInRow(-1)).toBe(true);
      expect(order(editor)).toEqual(['B', 'A', 'C']);
      expect((editor.state.selection as NodeSelection).node.attrs.caption).toBe('B');
      expect(editor.commands.moveImageInRow(-1)).toBe(false); // already first
      expect(editor.commands.moveImageInRow(1)).toBe(true);
      expect(order(editor)).toEqual(['A', 'B', 'C']);
      selectImage(editor, 3);
      expect(editor.commands.moveImageInRow(1)).toBe(false); // already last
      editor.commands.moveImageInRow(-1);
      editor.commands.undo();
      expect(order(editor)).toEqual(['A', 'B', 'C']);
      expect(rowAttrs(editor)).toMatchObject({ columns: 3 });
    });

    it('moveImageInRow needs a row of two or more: a lone picture, or one in a cell, has nowhere to go', () => {
      const lone = make(doc(imageRow(image('A'))));
      selectImage(lone);
      expect(lone.commands.moveImageInRow(1)).toBe(false);
      expect(lone.commands.moveImageInRow(-1)).toBe(false);
      const inCell = make(doc(cellTable(para('c'), image('C'))));
      selectImage(inCell);
      expect(inCell.commands.moveImageInRow(1)).toBe(false);
    });
  });

  describe('the gap cursor', () => {
    it('is on, and a picture that starts the doc gets a caret before it: Arrow Up / Left from the selected picture', () => {
      const editor = untitled({ type: 'doc', content: [imageRow(image()), para('after')] });
      for (const key of ['ArrowUp', 'ArrowLeft']) {
        selectImage(editor);
        expect(press(editor, key)).toBe(true);
        expect(editor.state.selection).toBeInstanceOf(GapCursor);
        expect(editor.state.selection.from).toBe(0);
      }
      editor.destroy();
    });

    it('a caret after a picture that ends a cell: Arrow Down / Right from it, inside that cell (at doc level an empty line always follows the last block)', () => {
      const editor = make(doc(cellTable(para('c'), image())));
      for (const key of ['ArrowDown', 'ArrowRight']) {
        selectImage(editor);
        expect(press(editor, key)).toBe(true);
        expect(editor.state.selection).toBeInstanceOf(GapCursor);
        expect(editor.state.selection.$from.parent.type.name).toBe('tableCell');
        expect(editor.state.selection.from).toBe(editor.state.selection.$from.end());
      }
      // Enter at that gap: a line after the picture
      expect(press(editor, 'Enter')).toBe(true);
      expect(types(cell(editor))).toEqual(['paragraph', 'galleryImage', 'paragraph']);
    });

    it('a picture first in a cell gets a caret before it, inside that cell, and typing there makes a line (table keys still work)', () => {
      const editor = make(doc(cellTable(image(), para('c'))));
      selectImage(editor);
      expect(press(editor, 'ArrowLeft')).toBe(true);
      expect(editor.state.selection).toBeInstanceOf(GapCursor);
      expect(editor.state.selection.$from.parent.type.name).toBe('tableCell');
      // Enter at the gap: a line before the picture, the caret in it
      expect(press(editor, 'Enter')).toBe(true);
      expect(types(cell(editor))).toEqual(['paragraph', 'galleryImage', 'paragraph']);
      expect(caretParent(editor).type.name).toBe('paragraph');
      // Tab still moves between cells
      expect(press(editor, 'Tab')).toBe(true);
      expect(fixTables(editor.state)).toBeFalsy();
    });
  });
});
