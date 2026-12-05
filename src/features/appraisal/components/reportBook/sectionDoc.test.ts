import { describe, expect, it } from 'vitest';
import {
  colorFromCss,
  fontSizeFromCss,
  FONT_SIZES,
  ensureTitle,
  normalizeTitle,
  titleOf,
  type DocNode,
  MAX_CAPTION,
  emptyDoc,
  parseSectionDoc,
  sameDoc,
  sanitizeDoc,
  serializeSectionDoc,
} from './sectionDoc';

const PHOTO = '0b8f6b2e-5d3a-4c1e-9a77-3f2b1c0d9e8f';
const p = (text: string, marks?: string[]): DocNode => ({
  type: 'paragraph',
  content: [{ type: 'text', text, ...(marks && { marks: marks.map(type => ({ type })) }) }],
});

describe('sanitizeDoc', () => {
  it('keeps every whitelisted node, mark and attribute', () => {
    const doc: DocNode = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'H' }] },
        p('x', ['bold', 'italic', 'underline']),
        { type: 'bulletList', content: [{ type: 'listItem', content: [p('a')] }] },
        { type: 'orderedList', content: [{ type: 'listItem', content: [p('b')] }] },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', attrs: { colspan: 2, rowspan: 1 }, content: [p('h')] },
                { type: 'tableCell', attrs: { colspan: 1, rowspan: 3 }, content: [p('c')] },
              ],
            },
          ],
        },
        {
          type: 'imageRow',
          attrs: { columns: 2 },
          content: [{ type: 'galleryImage', attrs: { photoId: PHOTO, caption: 'front' } }],
        },
        { type: 'pageBreak' },
        { type: 'paragraph', content: [{ type: 'text', text: 'a' }, { type: 'hardBreak' }] },
      ],
    };
    expect(sanitizeDoc(doc)).toEqual(doc);
  });

  it('drops anything off the list: nodes, marks, attributes, scripts', () => {
    const dirty = {
      type: 'doc',
      content: [
        { type: 'codeBlock', content: [{ type: 'text', text: 'rm -rf' }] },
        { type: 'blockquote', content: [p('quote')] },
        { type: 'horizontalRule' },
        { type: 'image', attrs: { src: 'javascript:alert(1)' } },
        {
          type: 'paragraph',
          attrs: { style: 'color:red', onclick: 'x()' },
          content: [
            {
              type: 'text',
              text: 'ok',
              marks: [
                { type: 'link', attrs: { href: 'javascript:x' } },
                { type: 'strike' },
                { type: 'bold' },
              ],
            },
            { type: 'script', content: [{ type: 'text', text: '<script>' }] },
          ],
        },
        {
          type: 'orderedList',
          attrs: { start: 5, type: 'a' },
          content: [{ type: 'listItem', content: [p('1')] }],
        },
        {
          type: 'table',
          attrs: { style: 'x' },
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  attrs: { colspan: 99, rowspan: -4, colwidth: [100] },
                  content: [p('c')],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(sanitizeDoc(dirty)).toEqual({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'ok', marks: [{ type: 'bold' }] }] },
        { type: 'orderedList', content: [{ type: 'listItem', content: [p('1')] }] },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', attrs: { colspan: 10, rowspan: 1 }, content: [p('c')] },
              ],
            },
          ],
        },
      ],
    });
  });

  it('clamps heading level and columns, and cuts a long caption', () => {
    const out = sanitizeDoc({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 5 }, content: [{ type: 'text', text: 'h' }] },
        {
          type: 'imageRow',
          attrs: { columns: 9 },
          content: [{ type: 'galleryImage', attrs: { photoId: PHOTO, caption: 'x'.repeat(500) } }],
        },
      ],
    });
    expect(out.content?.[0].attrs).toEqual({ level: 2 });
    expect(out.content?.[1].attrs).toEqual({ columns: 3 });
    expect(String(out.content?.[1].content?.[0].attrs?.caption)).toHaveLength(MAX_CAPTION);
  });

  it('rejects a photo that is not a guid, and an image row left empty', () => {
    const out = sanitizeDoc({
      type: 'doc',
      content: [
        {
          type: 'imageRow',
          attrs: { columns: 1 },
          content: [
            { type: 'galleryImage', attrs: { photoId: '../../etc/passwd', caption: '' } },
            { type: 'paragraph' },
          ],
        },
      ],
    });
    expect(out).toEqual(emptyDoc());
  });

  it('cuts nesting deeper than 20', () => {
    let node: DocNode = p('deep');
    for (let i = 0; i < 25; i++)
      node = { type: 'bulletList', content: [{ type: 'listItem', content: [node] }] };
    expect(JSON.stringify(sanitizeDoc({ type: 'doc', content: [node] }))).not.toContain('deep');
  });

  it('never throws: a non-doc becomes the empty doc', () => {
    for (const bad of [
      null,
      undefined,
      'x',
      3,
      { type: 'paragraph' },
      { type: 'doc', content: 'x' },
    ]) {
      expect(sanitizeDoc(bad)).toEqual(emptyDoc());
    }
  });
});

describe('parse / serialize', () => {
  it('reads the stored string or object, and a broken string as empty', () => {
    const doc = { type: 'doc', content: [p('hi')] };
    expect(parseSectionDoc(JSON.stringify(doc))).toEqual(doc);
    expect(parseSectionDoc(doc)).toEqual(doc);
    expect(parseSectionDoc('{nope')).toEqual(emptyDoc());
    expect(parseSectionDoc(undefined)).toEqual(emptyDoc());
  });

  it('serialises only the cleaned doc', () => {
    const out = serializeSectionDoc({ type: 'doc', content: [{ type: 'codeBlock' }, p('a')] });
    expect(JSON.parse(out)).toEqual({ type: 'doc', content: [p('a')] });
  });

  it('compares by what would be saved', () => {
    expect(
      sameDoc(
        { type: 'doc', content: [p('a')] },
        { type: 'doc', content: [{ type: 'blockquote' }, p('a')] },
      ),
    ).toBe(true);
    expect(sameDoc({ type: 'doc', content: [p('a')] }, { type: 'doc', content: [p('b')] })).toBe(
      false,
    );
  });
});

describe('sanitizeDoc: formatting attributes', () => {
  const doc = (...content: DocNode[]): DocNode => ({ type: 'doc', content });
  const styled = (attrs: Record<string, unknown>): DocNode =>
    doc({
      type: 'paragraph',
      content: [{ type: 'text', text: 'x', marks: [{ type: 'textStyle', attrs }] }],
    });
  const markOf = (d: DocNode) => d.content?.[0].content?.[0].marks;

  it('keeps alignment on a paragraph and a heading, and indent on a paragraph', () => {
    const out = sanitizeDoc(
      doc(
        { type: 'paragraph', attrs: { textAlign: 'justify', indent: 3 }, content: [] },
        { type: 'heading', attrs: { level: 1, textAlign: 'center', indent: 2 } },
      ),
    );
    expect(out.content).toEqual([
      { type: 'paragraph', attrs: { textAlign: 'justify', indent: 3 } },
      { type: 'heading', attrs: { level: 1, textAlign: 'center' } }, // a heading has no indent
    ]);
  });

  it('drops an unknown or injected alignment, a non-integer indent and an indent of 0; clamps one that is too deep', () => {
    const para = (attrs: Record<string, unknown>) =>
      sanitizeDoc(doc({ type: 'paragraph', attrs })).content?.[0];
    expect(para({ textAlign: 'start; x:y' })).toEqual({ type: 'paragraph' });
    expect(para({ textAlign: 'CENTER ' })).toEqual({
      type: 'paragraph',
      attrs: { textAlign: 'center' },
    }); // written out as the contract has it
    expect(para({ textAlign: 'center;color:red' })).toEqual({ type: 'paragraph' });
    expect(para({ indent: '2' })).toEqual({ type: 'paragraph' });
    expect(para({ indent: 0 })).toEqual({ type: 'paragraph' });
    expect(para({ indent: 99 })).toEqual({ type: 'paragraph', attrs: { indent: 4 } });
  });

  it('keeps any #rrggbb colour and each of the 18 sizes, together or alone', () => {
    expect(FONT_SIZES).toHaveLength(18);
    for (const color of ['#000000', '#ffffff', '#6b7281', '#5b9bd5', '#c00000', '#123abc']) {
      expect(markOf(sanitizeDoc(styled({ color })))).toEqual([
        { type: 'textStyle', attrs: { color } },
      ]);
    }
    for (const fontSize of FONT_SIZES) {
      expect(markOf(sanitizeDoc(styled({ fontSize })))).toEqual([
        { type: 'textStyle', attrs: { fontSize } },
      ]);
    }
    expect(markOf(sanitizeDoc(styled({ color: '#b91c1c', fontSize: '36pt' })))).toEqual([
      { type: 'textStyle', attrs: { color: '#b91c1c', fontSize: '36pt' } },
    ]);
  });

  it('strips what is not a six-digit hex colour, and what is not a size, and the mark when nothing is left', () => {
    for (const color of [
      'red;x:y',
      'red', // a name is not the contract's form
      'rgb(255, 0, 0)',
      '#f00', // three digits
      '#12345',
      '#1234567',
      '#ff000080', // with alpha
      '#gggggg',
      '#ff0000;background:url(x)',
      ' #ff0000;',
      'url(javascript:alert(1))',
      7,
      null,
    ]) {
      expect(markOf(sanitizeDoc(styled({ color })))).toBeUndefined();
    }
    for (const fontSize of [
      '10.5pt', // the body size is null, never written
      '5.5pt', // below the list
      '37pt',
      '12',
      '12px',
      '1.25em',
      '12pt;x:y',
      12,
      null,
    ]) {
      expect(markOf(sanitizeDoc(styled({ fontSize })))).toBeUndefined();
    }
    // upper case is the same colour: it is written out in lower case, as the contract has it
    expect(markOf(sanitizeDoc(styled({ color: '#B91C1C' })))).toEqual([
      { type: 'textStyle', attrs: { color: '#b91c1c' } },
    ]);
    // the good one survives next to a bad one; an unknown key never does
    expect(markOf(sanitizeDoc(styled({ color: 'red;x:y', fontSize: '14pt', extra: 1 })))).toEqual([
      { type: 'textStyle', attrs: { fontSize: '14pt' } },
    ]);
  });

  it('keeps a column width that matches the span, rounded and kept in 24..1200', () => {
    const cell = (attrs: Record<string, unknown>) =>
      sanitizeDoc(
        doc({
          type: 'table',
          content: [{ type: 'tableRow', content: [{ type: 'tableCell', attrs }] }],
        }),
      ).content?.[0].content?.[0].content?.[0].attrs;
    expect(cell({ colspan: 1, colwidth: [120.6] })).toEqual({
      colspan: 1,
      rowspan: 1,
      colwidth: [121],
    });
    expect(cell({ colspan: 2, colwidth: [100, 5000] })).toMatchObject({ colwidth: [100, 1200] });
    expect(cell({ colspan: 1, colwidth: [3] })).toMatchObject({ colwidth: [24] }); // 3 is below the minimum, not "unset";
    // 0 = "not set" (a merged cell with only one of its columns sized): kept, never raised to 24
    expect(cell({ colspan: 2, colwidth: [100, 0] })).toMatchObject({ colwidth: [100, 0] });
    expect(cell({ colspan: 3, colwidth: [0, 250.4, 0] })).toMatchObject({ colwidth: [0, 250, 0] });
    // no width at all, a wrong length, NaN, text, a negative number: dropped
    for (const [span, colwidth] of [
      [1, [0]],
      [2, [0, 0]],
      [1, [100, 100]],
      [1, [Number.NaN]],
      [1, ['100']],
      [1, '100'],
      [1, 100],
      [1, [-5]],
      [1, []],
      [2, [100]],
      [2, [100, -1]],
    ] as [number, unknown][]) {
      expect(cell({ colspan: span, colwidth })).toEqual({ colspan: span, rowspan: 1 });
    }
  });

  it('does not let cell alignment or other table attributes through', () => {
    const out = sanitizeDoc(
      doc({
        type: 'table',
        attrs: { style: 'x' },
        content: [
          {
            type: 'tableRow',
            content: [{ type: 'tableCell', attrs: { align: 'center', style: 'x' } }],
          },
        ],
      }),
    );
    expect(JSON.stringify(out)).not.toContain('align');
    expect(JSON.stringify(out)).not.toContain('"style"');
  });

  it('is idempotent', () => {
    const once = sanitizeDoc(
      doc({
        type: 'paragraph',
        attrs: { textAlign: 'right', indent: 1 },
        content: [
          {
            type: 'text',
            text: 'x',
            marks: [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#15803d' } }],
          },
        ],
      }),
    );
    expect(sanitizeDoc(once)).toEqual(once);
  });
});

describe('the title line', () => {
  const heading = (level: number, text: string, extra: Record<string, unknown> = {}): DocNode => ({
    type: 'heading',
    attrs: { level, ...extra },
    content: [
      {
        type: 'text',
        text,
        marks: [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#b91c1c' } }],
      },
    ],
  });
  const body = { type: 'paragraph', content: [{ type: 'text', text: 'x' }] } as DocNode;

  it('is plain text when it is the first level-1 heading: no marks, no alignment', () => {
    const out = sanitizeDoc({
      type: 'doc',
      content: [heading(1, 'Title', { textAlign: 'center' }), body],
    });
    expect(out.content?.[0]).toEqual({
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Title' }],
    });
    // a heading further down keeps its formatting
    const later = sanitizeDoc({
      type: 'doc',
      content: [heading(1, 'T'), heading(1, 'Sub', { textAlign: 'right' })],
    });
    expect(later.content?.[1].attrs).toEqual({ level: 1, textAlign: 'right' });
    expect(later.content?.[1].content?.[0].marks).toBeDefined();
  });

  it('is only a title line in a titled section: an untitled page keeps a leading heading as it is', () => {
    const styled = heading(1, 'Real heading', { textAlign: 'center' });
    const out = sanitizeDoc({ type: 'doc', content: [styled, body] }, { untitled: true });
    expect(out.content?.[0]).toEqual({
      type: 'heading',
      attrs: { level: 1, textAlign: 'center' },
      content: [
        {
          type: 'text',
          text: 'Real heading',
          marks: [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#b91c1c' } }],
        },
      ],
    });
    // the same doc in a titled section: plain text
    expect(sanitizeDoc({ type: 'doc', content: [styled, body] }).content?.[0].attrs).toEqual({
      level: 1,
    });
    // serialize follows the mode, and the whitelist still applies in both
    const bad = { ...styled, attrs: { level: 1, textAlign: 'center;x:y' } };
    expect(
      JSON.parse(serializeSectionDoc({ type: 'doc', content: [bad] }, { untitled: true }))
        .content[0].attrs,
    ).toEqual({ level: 1 });
    expect(
      JSON.parse(serializeSectionDoc({ type: 'doc', content: [styled, body] }, { untitled: true }))
        .content[0].content[0].marks,
    ).toHaveLength(2);
    expect(
      JSON.parse(serializeSectionDoc({ type: 'doc', content: [styled, body] })).content[0]
        .content[0].marks,
    ).toBeUndefined();
    // loading and comparing do not apply the title rule: a mark change on that heading is a change
    expect(
      parseSectionDoc(JSON.stringify({ type: 'doc', content: [styled] })).content?.[0].content?.[0]
        .marks,
    ).toHaveLength(2);
    expect(
      sameDoc(
        { type: 'doc', content: [styled] },
        { type: 'doc', content: [heading(1, 'Real heading', { textAlign: 'center' })] },
      ),
    ).toBe(true);
    const plain = {
      type: 'heading',
      attrs: { level: 1, textAlign: 'center' },
      content: [{ type: 'text', text: 'Real heading' }],
    } as DocNode;
    expect(sameDoc({ type: 'doc', content: [styled] }, { type: 'doc', content: [plain] })).toBe(
      false,
    );
  });

  it('normalizeTitle collapses whitespace and control runs and cuts at 200 UTF-16 units without splitting a pair', () => {
    expect(normalizeTitle(' A  \tB\u0007C ')).toBe('A B C');
    expect(normalizeTitle('😀'.repeat(300))).toBe('😀'.repeat(100));
    expect(normalizeTitle(`a${'😀'.repeat(150)}`)).toBe(`a${'😀'.repeat(99)}`);
    expect(normalizeTitle(`${'a'.repeat(198)} ${'😀'.repeat(5)}`)).toBe('a'.repeat(198));
  });

  it('titleOf reads the first line, trimmed and cut at 200', () => {
    expect(titleOf({ type: 'doc', content: [heading(1, '  Notes  '), body] })).toBe('Notes');
    expect(titleOf({ type: 'doc', content: [heading(1, 'x'.repeat(300))] })).toHaveLength(200);
    expect(titleOf({ type: 'doc', content: [body] })).toBe('');
    // the API's own normal form: runs of whitespace and control characters are one space
    expect(titleOf({ type: 'doc', content: [heading(1, ' A  \tB\u0007C ')] })).toBe('A B C');
    expect(titleOf({ type: 'doc', content: [heading(2, 'Sub')] })).toBe('');
  });

  it('ensureTitle prepends a title built from the stored one, and leaves a titled doc alone', () => {
    const old: DocNode = { type: 'doc', content: [body] };
    const fixed = ensureTitle(old, ' Old title ');
    expect(fixed.content?.[0]).toEqual({
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Old title' }],
    });
    expect(fixed.content?.[1]).toBe(body);
    const titled: DocNode = { type: 'doc', content: [heading(1, 'Mine'), body] };
    expect(ensureTitle(titled, 'Other')).toBe(titled);
    // a first level-2 heading is not a title
    expect(ensureTitle({ type: 'doc', content: [heading(2, 'Sub')] }, 'T').content).toHaveLength(2);
    // an empty stored title gives an empty line
    expect(ensureTitle(old, '').content?.[0]).toEqual({ type: 'heading', attrs: { level: 1 } });
  });
});

describe('fontSizeFromCss (pasted sizes)', () => {
  it('maps pt and px (px = 0.75pt) to the nearest preset', () => {
    for (const [css, size] of [
      ['14pt', '14pt'],
      ['14.0pt', '14pt'],
      ['13pt', '12pt'], // a tie goes to the smaller
      ['13.1pt', '14pt'],
      ['7pt', '7pt'],
      ['6.6pt', '6.5pt'],
      ['5pt', '6pt'], // below the list: the smallest
      ['6.0pt', '6pt'],
      ['100pt', '36pt'],
      ['16px', '12pt'], // 12pt
      ['24px', '18pt'],
      ['32px', '24pt'],
      ['15px', '11pt'], // 11.25pt: 0.75 from the body size, so not null
    ] as const) {
      const got = fontSizeFromCss(css);
      expect(got, css).toBe(size);
    }
  });

  it('is null within 0.5pt of the body size (10.5pt), and for what cannot be read', () => {
    for (const css of ['10pt', '10.5pt', '11pt', '10.01pt', '14px', '14.6px']) {
      expect(fontSizeFromCss(css), css).toBeNull();
    }
    for (const css of [
      '1.25em',
      '120%',
      'large',
      'x-small',
      '',
      '12',
      'pt',
      '-4pt',
      '0pt',
      12,
      null,
    ]) {
      expect(fontSizeFromCss(css), String(css)).toBeNull();
    }
    expect(fontSizeFromCss('11.6pt')).toBe('12pt');
    expect(fontSizeFromCss(' 12PT ')).toBe('12pt'); // case and spaces
  });
});

describe('colorFromCss (pasted colours)', () => {
  it('reads hex, short hex and rgb() as lower-case #rrggbb', () => {
    expect(colorFromCss('#B91C1C')).toBe('#b91c1c');
    expect(colorFromCss(' #F00 ')).toBe('#ff0000');
    expect(colorFromCss('rgb(185, 28, 28)')).toBe('#b91c1c');
    expect(colorFromCss('RGB(0,0,255)')).toBe('#0000ff');
  });

  it('knows a few common names, and not Word’s automatic colour', () => {
    expect(colorFromCss('red')).toBe('#ff0000');
    expect(colorFromCss('Blue')).toBe('#0000ff');
    expect(colorFromCss('navy')).toBe('#000080');
    for (const css of [
      'black',
      'windowtext',
      'currentcolor',
      'inherit',
      'transparent',
      'chartreuse',
    ]) {
      expect(colorFromCss(css), css).toBeNull();
    }
  });

  it('drops anything with more in it', () => {
    for (const css of [
      'red;x:y',
      'rgb(1,2,3,0.5)',
      'rgba(1,2,3,0.5)',
      '#12345',
      '#ff0000 !important',
      '',
      7,
      null,
    ]) {
      expect(colorFromCss(css), String(css)).toBeNull();
    }
    expect(colorFromCss('rgb(300, 0, 0)')).toBe('#ff0000'); // out of range is clamped
  });
});

describe('sanitizeDoc: a photo’s width', () => {
  const PHOTO = '0b8f6b2e-5d3a-4c1e-9a77-3f2b1c0d9e8f';
  const imageOf = (attrs: Record<string, unknown>) =>
    sanitizeDoc({
      type: 'doc',
      content: [
        {
          type: 'imageRow',
          attrs: { columns: 1 },
          content: [{ type: 'galleryImage', attrs: { photoId: PHOTO, caption: 'c', ...attrs } }],
        },
      ],
    }).content?.[0].content?.[0].attrs;

  it('keeps a whole percent from 10 to 100, and writes nothing for the cell’s own width', () => {
    for (const width of [10, 25, 50, 75, 95, 100]) {
      expect(imageOf({ width })).toEqual({ photoId: PHOTO, caption: 'c', width });
    }
    expect(imageOf({})).toEqual({ photoId: PHOTO, caption: 'c' });
    expect(imageOf({ width: null })).toEqual({ photoId: PHOTO, caption: 'c' });
  });

  it('strips anything else: out of range, a fraction, text, an injection', () => {
    for (const width of [
      0,
      9,
      101,
      250,
      -50,
      50.5,
      Number.NaN,
      Infinity,
      '50',
      '50%',
      '50;x:y',
      [50],
      {},
      true,
    ]) {
      expect(imageOf({ width }), JSON.stringify(width)).toEqual({ photoId: PHOTO, caption: 'c' });
    }
  });
});

describe('sanitizeDoc: a table without borders', () => {
  const tableOf = (attrs: Record<string, unknown> | undefined) =>
    sanitizeDoc({
      type: 'doc',
      content: [
        {
          type: 'table',
          ...(attrs && { attrs }),
          content: [
            {
              type: 'tableRow',
              content: [{ type: 'tableCell', content: [{ type: 'paragraph' }] }],
            },
          ],
        },
      ],
    }).content?.[0];

  it('keeps `borderless: true`, and writes nothing for a table with borders', () => {
    expect(tableOf({ borderless: true })?.attrs).toEqual({ borderless: true });
    expect(tableOf(undefined)?.attrs).toBeUndefined();
    expect(tableOf({ borderless: null })?.attrs).toBeUndefined();
    expect(tableOf({ borderless: false })?.attrs).toBeUndefined();
  });

  it('strips anything but true: text, numbers, objects, other attributes', () => {
    for (const borderless of ['true', 'yes', 1, 0, [true], {}, 'true;x:y']) {
      expect(tableOf({ borderless })?.attrs, JSON.stringify(borderless)).toBeUndefined();
    }
    expect(tableOf({ borderless: true, style: 'x', width: 3 })?.attrs).toEqual({
      borderless: true,
    });
  });
});

describe('sanitizeDoc: the short form (checkbox, dotted, bar)', () => {
  const doc = (...content: DocNode[]): DocNode => ({ type: 'doc', content });
  const para = (...content: DocNode[]): DocNode => ({ type: 'paragraph', content });

  it('keeps a checkbox in a paragraph or a heading, ticked only when it is `true`', () => {
    const out = sanitizeDoc(
      doc(
        para(
          { type: 'checkbox', attrs: { checked: true } },
          { type: 'text', text: 'a' },
          { type: 'checkbox' },
        ),
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'checkbox', attrs: { checked: 'true' } }],
        },
      ),
    );
    expect(out.content?.[0].content?.map(n => n.attrs?.checked ?? n.text)).toEqual([
      true,
      'a',
      false,
    ]);
    expect(out.content?.[1].content?.[0]).toEqual({ type: 'checkbox', attrs: { checked: false } });
  });

  it('drops a checkbox where a block should be, and any attribute it does not have', () => {
    const out = sanitizeDoc(
      doc(
        { type: 'checkbox', attrs: { checked: true } } as DocNode,
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [
                    { type: 'checkbox' } as DocNode,
                    para({ type: 'checkbox', attrs: { checked: true, x: 1 } }),
                  ],
                },
              ],
            },
          ],
        },
        {
          type: 'bulletList',
          content: [{ type: 'listItem', content: [{ type: 'checkbox' } as DocNode] }],
        },
      ),
    );
    expect(out.content?.some(n => n.type === 'checkbox')).toBe(false); // none straight in the doc
    const cell = out.content?.find(n => n.type === 'table')?.content?.[0].content?.[0];
    expect(cell?.content?.map(n => n.type)).toEqual(['paragraph']);
    expect(cell?.content?.[0].content?.[0]).toEqual({ type: 'checkbox', attrs: { checked: true } });
    expect(out.content?.some(n => n.type === 'bulletList')).toBe(false); // a list item with only a box in it is nothing
  });

  it('keeps the dotted mark as a mark with no attributes, with the others, and strips an unknown one', () => {
    const out = sanitizeDoc(
      doc(
        para({
          type: 'text',
          text: 'x',
          marks: [
            { type: 'dotted', attrs: { style: 'x' } },
            { type: 'bold' },
            { type: 'highlight' },
          ] as DocNode['marks'],
        }),
      ),
    );
    expect(out.content?.[0].content?.[0].marks).toEqual([{ type: 'dotted' }, { type: 'bold' }]);
    // a blank line of no-break spaces survives as text
    const blank = sanitizeDoc(
      doc(para({ type: 'text', text: '\u00a0'.repeat(20), marks: [{ type: 'dotted' }] })),
    );
    expect(blank.content?.[0].content?.[0].text).toHaveLength(20);
  });

  it('keeps `bar: true` on a heading, and nothing else for it: not on a paragraph, not as text, and never on the title line', () => {
    const heading = (attrs: Record<string, unknown>): DocNode => ({
      type: 'heading',
      attrs: { level: 2, ...attrs },
      content: [{ type: 'text', text: 'h' }],
    });
    const title = heading({ level: 1 });
    expect(sanitizeDoc(doc(title, heading({ bar: true }))).content?.[1].attrs).toEqual({
      level: 2,
      bar: true,
    });
    for (const bar of ['true', 1, false, null, {}, 'yes']) {
      expect(
        sanitizeDoc(doc(title, heading({ bar }))).content?.[1].attrs,
        JSON.stringify(bar),
      ).toEqual({ level: 2 });
    }
    expect(
      sanitizeDoc(doc({ ...para(), attrs: { bar: true } })).content?.[0].attrs,
    ).toBeUndefined();
    // the title line is plain
    expect(sanitizeDoc(doc(heading({ level: 1, bar: true }), para())).content?.[0].attrs).toEqual({
      level: 1,
    });
    // ...but in an untitled page a leading heading is an ordinary one, bar and all
    expect(
      sanitizeDoc(doc(heading({ level: 1, bar: true })), { untitled: true }).content?.[0].attrs,
    ).toEqual({ level: 1, bar: true });
  });
});

describe('sanitizeDoc keeps to the book’s container table', () => {
  const t = (x: string): DocNode => ({ type: 'text', text: x });
  const p = (x: string): DocNode => ({ type: 'paragraph', content: [t(x)] });
  const wrapCell = (...kids: DocNode[]): DocNode => ({
    type: 'table',
    content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: kids }] }],
  });
  const cellOf = (d: DocNode) => d.content![1].content![0].content![0].content!;
  const run = (...kids: DocNode[]) =>
    sanitizeDoc({ type: 'doc', content: [p('Title'), wrapCell(...kids)] }, { untitled: true });
  const cells = (d: DocNode) => d.content![1].content![0].content![0].content!;

  it('turns a heading in a cell into a bold paragraph, keeping its text', () => {
    const out = run({ type: 'heading', attrs: { level: 2 }, content: [t('Head')] });
    expect(cells(out)).toEqual([
      { type: 'paragraph', content: [{ type: 'text', text: 'Head', marks: [{ type: 'bold' }] }] },
    ]);
  });

  it('flattens a table nested in a cell to a line of text per row', () => {
    const nested: DocNode = {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [p('a')] },
            { type: 'tableCell', content: [p('b')] },
          ],
        },
        { type: 'tableRow', content: [{ type: 'tableCell', content: [p('c')] }] },
      ],
    };
    expect(cells(run(nested))).toEqual([p('a b'), p('c')]);
  });

  it('drops a picture row and a page break from a cell and from a list item', () => {
    const img: DocNode = {
      type: 'imageRow',
      content: [
        { type: 'galleryImage', attrs: { photoId: '11111111-1111-1111-1111-111111111111' } },
      ],
    };
    expect(cells(run(p('keep'), img, { type: 'pageBreak' }))).toEqual([p('keep')]);
    const list: DocNode = {
      type: 'bulletList',
      content: [{ type: 'listItem', content: [p('i'), img, { type: 'pageBreak' }] }],
    };
    const out = sanitizeDoc({ type: 'doc', content: [list] }, { untitled: true });
    expect(out.content![0].content![0].content).toEqual([p('i')]);
  });

  it('keeps nested lists in cells and items, and starts an item with a paragraph', () => {
    const inner: DocNode = {
      type: 'orderedList',
      content: [{ type: 'listItem', content: [p('x')] }],
    };
    expect(cells(run(inner))).toEqual([inner]);
    const out = sanitizeDoc(
      {
        type: 'doc',
        content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [inner] }] }],
      },
      { untitled: true },
    );
    expect(out.content![0].content![0].content).toEqual([{ type: 'paragraph' }, inner]);
  });

  it('keeps only what each container may hold: text under a list, a row under a table, a checkbox only in text', () => {
    const out = sanitizeDoc(
      {
        type: 'doc',
        content: [
          { type: 'bulletList', content: [t('stray'), { type: 'listItem', content: [p('i')] }] },
          {
            type: 'table',
            content: [
              p('stray'),
              {
                type: 'tableRow',
                content: [{ type: 'tableCell', content: [{ type: 'checkbox' }, p('c')] }],
              },
            ],
          },
          { type: 'tableRow' },
          { type: 'checkbox' },
        ],
      },
      { untitled: true },
    );
    expect(out.content).toHaveLength(2);
    expect(out.content![0].content).toEqual([{ type: 'listItem', content: [p('i')] }]);
    expect(cellOf({ type: 'doc', content: [p('t'), out.content![1]] })).toEqual([p('c')]);
  });

  it('a heading and a checkbox may sit in a paragraph only as the book allows: paragraph content is text, break, checkbox', () => {
    const out = sanitizeDoc(
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              t('a'),
              { type: 'checkbox', attrs: { checked: true } },
              p('inner'),
              { type: 'hardBreak' },
            ],
          },
        ],
      },
      { untitled: true },
    );
    expect(out.content![0].content!.map(n => n.type)).toEqual(['text', 'checkbox', 'hardBreak']);
  });
});

describe('sameDoc', () => {
  const t = {
    type: 'table',
    content: [
      { type: 'tableRow', content: [{ type: 'tableCell', content: [{ type: 'paragraph' }] }] },
    ],
  };
  const p = (x: string): DocNode => ({ type: 'paragraph', content: [{ type: 'text', text: x }] });
  it('ignores the empty paragraphs at the end (the editor keeps one after a last table)', () => {
    const a: DocNode = { type: 'doc', content: [p('x'), t] };
    const b: DocNode = {
      type: 'doc',
      content: [p('x'), t, { type: 'paragraph' }, { type: 'paragraph' }],
    };
    expect(sameDoc(a, b)).toBe(true);
  });
  it('still tells a real difference, and an empty paragraph that is not at the end', () => {
    expect(sameDoc({ type: 'doc', content: [p('x')] }, { type: 'doc', content: [p('y')] })).toBe(
      false,
    );
    expect(
      sameDoc(
        { type: 'doc', content: [p('x'), p('z')] },
        { type: 'doc', content: [p('x'), { type: 'paragraph' }, p('z')] },
      ),
    ).toBe(false);
  });
});

describe('hideTitle: a title line kept for the contents and left out of print', () => {
  const t = (x: string) => ({ type: 'text', text: x });
  const title = (extra: Record<string, unknown> = {}): DocNode => ({
    type: 'heading',
    attrs: { level: 1, ...extra },
    content: [t('Location')],
  });
  const body: DocNode = { type: 'paragraph', content: [t('x')] };

  it('is kept on the first level-1 heading, titled or not, and written back clean', () => {
    const doc = { type: 'doc', content: [title({ hideTitle: true }), body] };
    expect(sanitizeDoc(doc).content![0]).toEqual({
      type: 'heading',
      attrs: { level: 1, hideTitle: true },
      content: [t('Location')],
    });
    expect(sanitizeDoc(doc, { untitled: true }).content![0].attrs).toMatchObject({
      hideTitle: true,
    });
    expect(parseSectionDoc(JSON.stringify(doc)).content![0].attrs).toMatchObject({
      hideTitle: true,
    });
  });

  it('only `true` counts, and nothing else carries it: a later heading, a level 2, a paragraph', () => {
    expect(
      sanitizeDoc({ type: 'doc', content: [title({ hideTitle: 'yes' }), body] }).content![0].attrs,
    ).toEqual({ level: 1 });
    const later = sanitizeDoc({
      type: 'doc',
      content: [title(), { ...title({ hideTitle: true }) }, body],
    });
    expect(JSON.stringify(later.content!.slice(1))).not.toContain('hideTitle');
    const level2 = sanitizeDoc(
      {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2, hideTitle: true }, content: [t('H')] },
          body,
        ],
      },
      { untitled: true },
    );
    expect(JSON.stringify(level2)).not.toContain('hideTitle');
    expect(
      JSON.stringify(
        sanitizeDoc({
          type: 'doc',
          content: [title(), { type: 'paragraph', attrs: { hideTitle: true }, content: [t('x')] }],
        }),
      ),
    ).not.toContain('hideTitle');
  });

  it('is a change: the same doc with and without it is not the same doc', () => {
    expect(
      sameDoc(
        { type: 'doc', content: [title(), body] },
        { type: 'doc', content: [title({ hideTitle: true }), body] },
      ),
    ).toBe(false);
  });
});

describe('a page break that turns the paper', () => {
  const doc = (brk: DocNode): DocNode => ({
    type: 'doc',
    content: [{ type: 'paragraph' }, brk, { type: 'paragraph' }],
  });
  const kept = (brk: DocNode) => sanitizeDoc(doc(brk), { untitled: true }).content![1];

  it('keeps exactly "landscape" or "portrait", and writes a plain break with no attrs at all', () => {
    expect(kept({ type: 'pageBreak', attrs: { orientation: 'landscape' } })).toEqual({
      type: 'pageBreak',
      attrs: { orientation: 'landscape' },
    });
    expect(kept({ type: 'pageBreak', attrs: { orientation: 'portrait' } })).toEqual({
      type: 'pageBreak',
      attrs: { orientation: 'portrait' },
    });
    for (const orientation of [
      null,
      undefined,
      '',
      'Landscape',
      'LANDSCAPE',
      'sideways',
      true,
      1,
      {},
    ]) {
      expect(kept({ type: 'pageBreak', attrs: { orientation } })).toEqual({ type: 'pageBreak' });
    }
    expect(kept({ type: 'pageBreak' })).toEqual({ type: 'pageBreak' });
  });

  it('is for a page break only, and a page break is for the top level only', () => {
    const other = sanitizeDoc(
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            attrs: { orientation: 'landscape' },
            content: [{ type: 'text', text: 'x' }],
          },
        ],
      },
      { untitled: true },
    );
    expect(JSON.stringify(other)).not.toContain('orientation');
    const inCell = sanitizeDoc(
      {
        type: 'doc',
        content: [
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  {
                    type: 'tableCell',
                    content: [
                      { type: 'pageBreak', attrs: { orientation: 'landscape' } },
                      { type: 'paragraph' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      { untitled: true },
    );
    expect(JSON.stringify(inCell)).not.toContain('pageBreak');
  });
});

describe('font sizes in the contract\u2019s canonical spelling', () => {
  const size = (fontSize: unknown) =>
    sanitizeDoc({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'x', marks: [{ type: 'textStyle', attrs: { fontSize } }] },
          ],
        },
      ],
    }).content![0].content![0].marks?.[0]?.attrs?.fontSize ?? null;

  it('writes "6.50pt" as "6.5pt" and "12.0pt" as "12pt": no trailing zeros', () => {
    expect(size('6.50pt')).toBe('6.5pt');
    expect(size('12.0pt')).toBe('12pt');
    expect(size('06pt')).toBe('6pt');
    expect(size(' 7.5PT ')).toBe('7.5pt');
  });

  it('keeps the new small sizes, and nothing that is not one of the sizes to choose from', () => {
    for (const ok of ['6pt', '6.5pt', '7pt', '7.5pt']) expect(size(ok)).toBe(ok);
    for (const no of ['5.5pt', '6.25pt', '12px', '6.5', 'pt', '10.5pt', 6.5, null, undefined])
      expect(size(no)).toBeNull();
  });
});

describe('table.compact', () => {
  const table = (attrs: Record<string, unknown> | undefined): DocNode => ({
    type: 'table',
    ...(attrs && { attrs }),
    content: [
      { type: 'tableRow', content: [{ type: 'tableCell', content: [{ type: 'paragraph' }] }] },
    ],
  });
  const out = (attrs?: Record<string, unknown>) =>
    sanitizeDoc({ type: 'doc', content: [table(attrs)] }, { untitled: true }).content![0];

  it('is kept as `true` on a table, with or without borders, and written only then', () => {
    expect(out({ compact: true }).attrs).toEqual({ compact: true });
    expect(out({ compact: true, borderless: true }).attrs).toEqual({
      borderless: true,
      compact: true,
    });
    expect(out({ borderless: true }).attrs).toEqual({ borderless: true });
    for (const compact of [false, null, 'true', 1, undefined])
      expect(out({ compact }).attrs).toBeUndefined();
  });

  it('is for a table only', () => {
    const doc = sanitizeDoc(
      {
        type: 'doc',
        content: [
          { type: 'paragraph', attrs: { compact: true }, content: [{ type: 'text', text: 'x' }] },
          {
            type: 'bulletList',
            attrs: { compact: true },
            content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }],
          },
        ],
      },
      { untitled: true },
    );
    expect(JSON.stringify(doc)).not.toContain('compact');
    const cell = sanitizeDoc(
      {
        type: 'doc',
        content: [
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  { type: 'tableCell', attrs: { compact: true }, content: [{ type: 'paragraph' }] },
                ],
              },
            ],
          },
        ],
      },
      { untitled: true },
    );
    expect(JSON.stringify(cell)).not.toContain('compact');
  });
});

describe('a picture in a table cell (sanitize)', () => {
  const ID = '0b8f6b2e-5d3a-4c1e-9a77-3f2b1c0d9e81';
  const image = (width?: unknown): DocNode => ({
    type: 'galleryImage',
    attrs: { photoId: ID, caption: 'c', ...(width !== undefined && { width }) },
  });
  const p = (x: string): DocNode => ({ type: 'paragraph', content: [{ type: 'text', text: x }] });
  const cellWith = (...kids: DocNode[]): DocNode => ({
    type: 'table',
    content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: kids }] }],
  });
  const run = (n: DocNode) =>
    sanitizeDoc({ type: 'doc', content: [n] }, { untitled: true }).content![0];
  const inCell = (t: DocNode) => t.content![0].content![0].content!;

  it('keeps single pictures in a cell, stacked, with their width (10..100) and caption', () => {
    const out = inCell(run(cellWith(p('a'), image(40), image())));
    expect(out.map(n => n.type)).toEqual(['paragraph', 'galleryImage', 'galleryImage']);
    expect(out[1].attrs).toEqual({ photoId: ID, caption: 'c', width: 40 });
    expect(out[2].attrs).toEqual({ photoId: ID, caption: 'c' });
    expect(inCell(run(cellWith(image(9))))[0].attrs).toEqual({ photoId: ID, caption: 'c' }); // below 10: no width
    expect(inCell(run(cellWith(image())))[0].type).toBe('galleryImage'); // a cell may hold only a picture
  });

  it('drops a row of pictures, a table (flattened to text), a heading (bold text) and a page break from a cell', () => {
    const row: DocNode = { type: 'imageRow', attrs: { columns: 1 }, content: [image()] };
    const nested: DocNode = cellWith(p('n'));
    const heading: DocNode = {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'H' }],
    };
    const out = inCell(
      run(cellWith(p('keep'), row, nested, heading, { type: 'pageBreak' }, image())),
    );
    expect(out.map(n => n.type)).toEqual(['paragraph', 'paragraph', 'paragraph', 'galleryImage']);
    expect(JSON.stringify(out)).not.toContain('imageRow');
  });

  it('a picture is still only for a cell or an image row: loose in the doc or in a list item it goes', () => {
    expect(
      sanitizeDoc({ type: 'doc', content: [image(), p('x')] }, { untitled: true }).content!.map(
        n => n.type,
      ),
    ).toEqual(['paragraph']);
    const list = sanitizeDoc(
      {
        type: 'doc',
        content: [
          { type: 'bulletList', content: [{ type: 'listItem', content: [p('i'), image()] }] },
        ],
      },
      { untitled: true },
    );
    expect(JSON.stringify(list)).not.toContain('galleryImage');
  });
});

describe('a picture\u2019s alignment (sanitize)', () => {
  const ID = '0b8f6b2e-5d3a-4c1e-9a77-3f2b1c0d9e81';
  const run = (align: unknown, extra: Record<string, unknown> = {}) =>
    sanitizeDoc(
      {
        type: 'doc',
        content: [
          {
            type: 'imageRow',
            attrs: { columns: 1 },
            content: [
              { type: 'galleryImage', attrs: { photoId: ID, caption: '', align, ...extra } },
            ],
          },
        ],
      },
      { untitled: true },
    ).content![0].content![0].attrs;

  it('keeps "left" and "right" exactly, and writes centre as nothing', () => {
    expect(run('left')).toEqual({ photoId: ID, caption: '', align: 'left' });
    expect(run('right', { width: 50 })).toEqual({
      photoId: ID,
      caption: '',
      width: 50,
      align: 'right',
    });
    for (const none of [
      'center',
      null,
      undefined,
      '',
      'Left',
      'LEFT',
      'middle',
      'justify',
      true,
      1,
    ]) {
      expect(run(none)).toEqual({ photoId: ID, caption: '' });
    }
  });

  it('is for a picture only (a cell picture too), never on a paragraph, a row, a table or a cell', () => {
    const cellPic = sanitizeDoc(
      {
        type: 'doc',
        content: [
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  {
                    type: 'tableCell',
                    attrs: { align: 'right' },
                    content: [{ type: 'galleryImage', attrs: { photoId: ID, align: 'right' } }],
                  },
                ],
              },
            ],
          },
        ],
      },
      { untitled: true },
    );
    expect(cellPic.content![0].content![0].content![0].content![0].attrs).toMatchObject({
      align: 'right',
    });
    expect(JSON.stringify(cellPic.content![0].content![0].content![0].attrs)).not.toContain(
      'align',
    ); // not on the cell
    const others = sanitizeDoc(
      {
        type: 'doc',
        content: [
          { type: 'paragraph', attrs: { align: 'right' }, content: [{ type: 'text', text: 'x' }] },
          {
            type: 'imageRow',
            attrs: { columns: 1, align: 'left' },
            content: [{ type: 'galleryImage', attrs: { photoId: ID } }],
          },
        ],
      },
      { untitled: true },
    );
    expect(JSON.stringify(others)).not.toContain('align');
  });
});
