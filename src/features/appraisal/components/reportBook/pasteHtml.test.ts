import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { cleanPastedHtml } from './pasteHtml';
import { type DocNode, ensureTitle, sanitizeDoc } from './sectionDoc';
import { editorPasteProps, sectionExtensions } from './sectionExtensions';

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

/** What the editor holds, as it would be saved, after the HTML is pasted into an empty section. */
const paste = (html: string): DocNode => {
  editor = new Editor({
    element: document.body.appendChild(document.createElement('div')),
    extensions: sectionExtensions('— page break —', () => undefined),
    content: ensureTitle({ type: 'doc', content: [{ type: 'paragraph' }] }, 'T'),
    editorProps: editorPasteProps,
  });
  editor.commands.setTextSelection(editor.state.doc.firstChild!.nodeSize + 1); // the empty body paragraph
  editor.view.pasteHTML(html, new Event('paste') as ClipboardEvent);
  return sanitizeDoc(editor.getJSON());
};
const types = (n: DocNode): string[] => [n.type, ...(n.content ?? []).flatMap(types)];
const textOf = (n: DocNode): string =>
  n.type === 'text' ? (n.text ?? '') : (n.content ?? []).map(textOf).join('');
/** The pasted blocks: after the title line, without empty paragraphs. */
const blocks = (d: DocNode) =>
  (d.content ?? []).slice(1).filter(n => !(n.type === 'paragraph' && !n.content));

const WORD = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset=utf-8><style><!-- p.MsoNormal {margin:0cm; font-size:11.0pt; font-family:"Calibri"} --></style>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Normal</w:View></w:WordDocument></xml><![endif]--></head>
<body lang=TH style='tab-interval:36.0pt'><!--StartFragment-->
<p class=MsoNormal align=center style='text-align:center'><b style='mso-bidi-font-weight:normal'><span style='font-size:14.0pt;font-family:"Cordia New";color:#B91C1C'>Valuation notes</span></b><o:p></o:p></p>
<p class=MsoNormal style='margin-left:18.0pt;text-indent:36.0pt;text-align:justify'>Indented <span style='color:red'>red</span> and <span style='color:#1D4ED8;font-size:1.25em'>blue</span> <u>under</u><i>lined</i><o:p></o:p></p>
<h1 style='mso-style-name:"Heading 1"'><span style='font-size:16pt;color:windowtext'>Section</span></h1>
<h3>Deep heading</h3>
<p class=MsoListParagraphCxSpFirst style='text-indent:-18.0pt;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol;mso-list:Ignore'>·<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span></span><![endif]>Alpha<o:p></o:p></p>
<p class=MsoListParagraphCxSpMiddle style='margin-left:72pt;text-indent:-18.0pt;mso-list:l0 level2 lfo1'><![if !supportLists]><span style='mso-list:Ignore'>o<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;</span></span><![endif]>Nested<o:p></o:p></p>
<p class=MsoListParagraphCxSpLast style='text-indent:-18.0pt;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='mso-list:Ignore'>·<span>&nbsp;&nbsp;</span></span><![endif]>Beta<o:p></o:p></p>
<p class=MsoListParagraph style='text-indent:-18.0pt;mso-list:l1 level1 lfo2'><![if !supportLists]><span style='mso-list:Ignore'>1.<span>&nbsp;&nbsp;</span></span><![endif]>First step<o:p></o:p></p>
<p class=MsoListParagraph style='text-indent:-18.0pt;mso-list:l1 level1 lfo2'><![if !supportLists]><span style='mso-list:Ignore'>2.<span>&nbsp;&nbsp;</span></span><![endif]>Second step<o:p></o:p></p>
<p class=MsoNormal><a href="http://evil.example" onclick="x()">link</a><img src="file:///C:/x.png"><o:p>&nbsp;</o:p></p>
<!--EndFragment--></body></html>`;

const EXCEL = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
<body link="blue" vlink=purple><!--StartFragment-->
<table border=0 cellpadding=0 cellspacing=0 width=192 style='border-collapse:collapse;width:144pt'>
 <col width=64 span=3 style='width:48pt'>
 <tr height=20 style='height:15.0pt'>
  <td height=20 class=xl65 width=64 style='height:15.0pt;width:48pt;background:#FFFF00;font-weight:700'>Item</td>
  <td class=xl65 width=64 style='width:48pt'>Qty</td>
  <td class=xl65 align=right width=64 style='width:48pt'>Price</td>
 </tr>
 <tr height=20 style='height:15.0pt'>
  <td height=20 class=xl66>Land</td>
  <td class=xl66 align=right x:num>2</td>
  <td class=xl67 align=right x:num="1500" style='mso-number-format:"\\#\\,\\#\\#0"'>1,500</td>
 </tr>
 <tr height=20 style='height:15.0pt'>
  <td height=20 colspan=2 class=xl66 style='color:#15803D'>Total</td>
  <td class=xl66></td>
 </tr>
 <![if supportMisalignedColumns]>
 <tr height=0 style='display:none'>
  <td width=64 style='width:48pt'></td><td width=64 style='width:48pt'></td><td width=64 style='width:48pt'></td>
 </tr>
 <![endif]>
</table>
<!--EndFragment--></body></html>`;

describe('pasting from Word', () => {
  const out = paste(WORD);

  it('leaves nothing outside the whitelist, and the result is already clean', () => {
    const allowed = new Set([
      'doc',
      'paragraph',
      'heading',
      'text',
      'bulletList',
      'orderedList',
      'listItem',
      'hardBreak',
    ]);
    expect(types(out).filter(t => !allowed.has(t))).toEqual([]);
    expect(out).toEqual(sanitizeDoc(out));
    const raw = JSON.stringify(out);
    for (const bad of [
      'evil.example',
      'onclick',
      'file:',
      'Calibri',
      'Cordia',
      'windowtext',
      'MsoNormal',
    ]) {
      expect(raw).not.toContain(bad);
    }
    expect(textOf(out)).not.toContain('\u00a0\u00a0'); // no typed-bullet filler
  });

  it('keeps alignment, bold / italic / underline, headings (levels 1-2 only)', () => {
    const [title, body, h1, h3] = blocks(out);
    expect(title).toMatchObject({ type: 'paragraph', attrs: { textAlign: 'center' } });
    expect(title.content?.[0]).toMatchObject({ text: 'Valuation notes' });
    expect(title.content?.[0].marks?.map(m => m.type)).toEqual(expect.arrayContaining(['bold']));
    expect(body.attrs).toMatchObject({ textAlign: 'justify' });
    const marks = (text: string) => body.content?.find(n => n.text === text)?.marks;
    expect(marks('under')?.map(m => m.type)).toContain('underline');
    expect(marks('lined')?.map(m => m.type)).toContain('italic');
    expect(h1).toMatchObject({ type: 'heading', attrs: { level: 1 } });
    expect(h3).toMatchObject({ type: 'paragraph' }); // h3 is not a heading here
    expect(textOf(h3)).toBe('Deep heading');
  });

  it('keeps colours as lower-case hex (names, rgb() and short hex converted) and pt sizes', () => {
    const [title, body, h1] = blocks(out);
    // Word's 14.0pt is the 14pt preset; #B91C1C is the palette red in lower case
    expect(title.content?.[0].marks).toEqual(
      expect.arrayContaining([
        { type: 'textStyle', attrs: { color: '#b91c1c', fontSize: '14pt' } },
      ]),
    );
    expect(JSON.stringify(title)).not.toContain('Cordia'); // the font family is gone
    const red = body.content?.find(n => n.text === 'red');
    expect(red?.marks).toEqual([{ type: 'textStyle', attrs: { color: '#ff0000' } }]); // a common name
    // an em size cannot be read; the colour stays
    const blue = body.content?.find(n => n.text === 'blue');
    expect(blue?.marks).toEqual([{ type: 'textStyle', attrs: { color: '#1d4ed8' } }]);
    // 16pt on a heading is kept, `windowtext` is not a colour
    expect(h1.content?.[0].marks).toEqual([{ type: 'textStyle', attrs: { fontSize: '16pt' } }]);
  });

  it('turns a first-line text-indent into an indent level, and ignores margin-left', () => {
    expect(blocks(out)[1].attrs).toMatchObject({ indent: 1 }); // text-indent 36pt = 1.27cm = 1 level
  });

  it('rebuilds Word\u2019s typed bullets and numbers as real, nested lists', () => {
    const lists = blocks(out).filter(n => n.type === 'bulletList' || n.type === 'orderedList');
    expect(lists.map(l => l.type)).toEqual(['bulletList', 'orderedList']);
    const [bullets, numbers] = lists;
    expect(bullets.content?.map(textOf)).toEqual(['AlphaNested', 'Beta']);
    expect(bullets.content?.[0].content?.map(n => n.type)).toEqual(['paragraph', 'bulletList']);
    expect(textOf(bullets.content?.[0].content?.[1] as DocNode)).toBe('Nested');
    expect(numbers.content?.map(textOf)).toEqual(['First step', 'Second step']);
  });

  it('keeps the link text and drops the link, the image and the filler paragraph mark', () => {
    expect(textOf(out)).toContain('link');
    expect(JSON.stringify(out)).not.toContain('"type":"link"');
    expect(JSON.stringify(out)).not.toContain('image');
  });
});

describe('pasting from Excel', () => {
  const out = paste(EXCEL);
  const table = blocks(out).find(n => n.type === 'table') as DocNode;

  it('arrives as a table of whitelisted nodes only', () => {
    expect(table).toBeDefined();
    const allowed = new Set([
      'doc',
      'heading', // the title line
      'paragraph',
      'text',
      'table',
      'tableRow',
      'tableCell',
      'tableHeader',
    ]);
    expect(types(out).filter(t => !allowed.has(t))).toEqual([]);
    expect(out).toEqual(sanitizeDoc(out));
    const raw = JSON.stringify(table);
    for (const bad of ['xl65', 'FFFF00', 'background', 'mso-', 'style'])
      expect(raw).not.toContain(bad);
  });

  it('keeps the grid: rows, columns and a merged cell, without Excel\u2019s hidden row', () => {
    expect(table.content).toHaveLength(3); // the display:none sizing row is gone
    expect(table.content?.map(r => r.content?.map(textOf))).toEqual([
      ['Item', 'Qty', 'Price'],
      ['Land', '2', '1,500'],
      ['Total', ''],
    ]);
    expect(table.content?.[2].content?.[0].attrs).toMatchObject({ colspan: 2 });
  });

  it('keeps a cell\u2019s allowed colour and bold on its text, and takes no column width from the clipboard', () => {
    expect(JSON.stringify(table.content?.[2])).toContain('#15803d');
    expect(table.content?.[0].content?.[0].content?.[0].content?.[0].marks).toEqual([
      { type: 'bold' },
    ]); // font-weight:700 on the cell
    expect(JSON.stringify(table)).not.toContain('FFFF00'); // the fill is not kept
    const widths = table.content?.flatMap(r => r.content?.map(c => c.attrs?.colwidth));
    expect(widths?.every(w => w === undefined)).toBe(true);
  });
});

describe('pasted sizes', () => {
  it('map pt and px to the nearest preset; the body size and unreadable ones are null', () => {
    const out = paste(
      '<p><span style="font-size:16px">a</span><span style="font-size:7pt">b</span>' +
        '<span style="font-size:10.5pt">c</span><span style="font-size:1.2em">d</span>' +
        '<span style="font-size:13pt;color:#7F1D1D">e</span></p>',
    );
    const runs = blocks(out)[0].content ?? [];
    expect(runs.map(r => r.marks?.[0]?.attrs ?? null)).toEqual([
      { fontSize: '12pt' },
      { fontSize: '7pt' },
      null, // c and d have no style left, so they are one run
      { color: '#7f1d1d', fontSize: '12pt' },
    ]);
  });
});

describe('cleanPastedHtml', () => {
  it('removes hidden elements and Office filler, and leaves ordinary HTML alone', () => {
    const html = cleanPastedHtml(
      '<p>keep<o:p>&nbsp;</o:p><span style="display:none">hide</span><span style="mso-hide:all">x</span></p>',
    );
    expect(html).toBe('<p>keep</p>');
  });

  it('does not make a list of a paragraph that says mso-list:none', () => {
    expect(cleanPastedHtml('<p style="mso-list:none">a</p>')).not.toContain('<li>');
  });

  it('a margin-left alone is not an indent (it moves the whole paragraph)', () => {
    const only = paste(
      "<p style='margin-left:72pt'>block</p><p style='text-indent:-18pt'>hanging</p>",
    );
    expect(blocks(only).map(n => n.attrs ?? null)).toEqual([null, null]);
  });
});
