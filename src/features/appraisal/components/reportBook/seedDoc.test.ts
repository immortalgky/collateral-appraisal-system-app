import { describe, expect, it, vi } from 'vitest';
import { type DocNode, sanitizeDoc, textOf } from './sectionDoc';
import { Editor } from '@tiptap/core';
import { sectionExtensions } from './sectionExtensions';
import type { DraftSeed } from './CustomSectionPane';
import { draftFromSeed, seedDocFromPartHtml, seedFromDocument } from './seedDoc';

// Fixtures follow the book templates (book-intro.html, book-land-location.html, the `vk` row
// function in book-funcs.html, `table.vt` in the flow styles). Every value is made up.

/** Section 1 as the template prints it (Scriban leaves its own indentation and newlines in). */
const INTRO = `
<!-- PART: body s1 --><!-- pdf-margin-y:24mm -->
<div class="bk">
<div class="bk-h1"><span>1.</span><span>วัตถุประสงค์</span></div>
<div class="bk-h2"><span>1.1</span><span>การมอบหมาย</span></div>
<p class="bk-p">ธนาคารตัวอย่าง จำกัด (มหาชน) มอบหมายให้บริษัทตัวอย่างประเมิน
จำกัด ประเมินมูลค่าทรัพย์สินตามคำขอเลขที่ 2569-0001</p>
<div class="bk-h2"><span>1.2</span><span>วัตถุประสงค์ในการประเมินมูลค่าทรัพย์สิน</span></div>
<p class="bk-p">เพื่อประกอบการพิจารณาสินเชื่อ</p>
<div class="bk-h2"><span>1.3</span><span>วันที่สำรวจและประเมินมูลค่าทรัพย์สิน</span></div>
<p class="bk-p">ได้ทำการสำรวจและประเมินมูลค่าทรัพย์สิน เมื่อวันที่ 14 ตุลาคม 2569</p>
<div class="bk-h2"><span>1.4</span><span>ลักษณะทรัพย์สินที่ประเมินมูลค่า</span></div>
<p class="bk-p">-</p>
</div>`;

/** 2.2 and 2.3 of a land part: `vk` rows, a unit pair, a missing value, a note, a sub-heading. */
const LOCATION = `
<div class="bk">
<div class="bk-h1"><span>2.</span><span>รายละเอียดที่ดิน</span></div>
<div class="bk-keep">
<div class="bk-h2"><span>2.2</span><span>สภาพแวดล้อมและการใช้ประโยชน์</span></div>
<div class="vk">
  <span class="l">ทรัพย์สินอยู่ในพื้นที่</span><span class="c">:</span><span class="v">ชุมชนเมือง</span>
  <span class="l">ผังเมือง</span><span class="c">:</span><span class="v">สีเหลือง (ที่อยู่อาศัยหนาแน่นปานกลาง)</span>
  <span class="l miss">ความเจริญของพื้นที่</span><span class="c miss">:</span><span class="v miss"><span class="na">-</span></span>
</div>
</div>
<div class="bk-keep">
<div class="bk-h2"><span>2.3</span><span>การคมนาคมและสิทธิการใช้ทาง</span></div>
<div class="vk-sub">ที่ดินแปลงที่ 1</div>
<div class="vk">
  <span class="l">ผิวจราจรกว้าง</span><span class="c">:</span><span class="v"><span class="u"><span>7.50</span><span>เมตร</span></span></span>
  <span class="l">การเข้าถึงที่ดิน</span><span class="c">:</span><span class="v">ทางเข้าออกกว้าง 6 เมตร
ใช้ร่วมกับที่ดินแปลงข้างเคียง<span class="rm">หมายเหตุ: ยังไม่ได้จดทะเบียนภาระจำยอม</span></span>
</div>
</div>
<div class="bk-img"><img src="data:image/png;base64,AAAA" alt="map"/></div>
</div>`;

/** A `table.vt` with a header row, a spanning cell and a total row, then two lists. */
const TABLE = `
<div class="bk">
<div class="bk-h1"><span>5.</span><span>สิ่งปลูกสร้าง</span></div>
<div class="bk-h2"><span>5.1</span><span>รายการสิ่งปลูกสร้าง</span></div>
<table class="vt">
<thead><tr><th>รายการ</th><th>พื้นที่ (ตร.ม.)</th><th colspan="2">มูลค่า (บาท)</th></tr></thead>
<tbody>
<tr><td>อาคารพักอาศัย 2 ชั้น</td><td class="r">120.00</td><td class="r" colspan="2">1,500,000</td></tr>
<tr class="tot"><td>รวม</td><td class="r">120.00</td><td class="r">1,500,000</td><td></td></tr>
</tbody>
</table>
<ul><li>โครงสร้างคอนกรีตเสริมเหล็ก</li><li>หลังคา<b> กระเบื้องซีเมนต์ใยหิน</b></li></ul>
<ol><li>ข้อหนึ่ง</li><li>ข้อสอง</li></ol>
</div>`;

const types = (n: DocNode): string[] => [n.type, ...(n.content ?? []).flatMap(types)];
const body = (d: DocNode) => (d.content ?? []).slice(1);
const heading = (n: DocNode) => `${n.type}${n.attrs?.level}:${textOf(n)}`;
describe('seedDocFromPartHtml', () => {
  it('starts with the title line, from the given title: the part’s numbered heading is dropped', async () => {
    const doc = await seedDocFromPartHtml(INTRO, 'วัตถุประสงค์');
    expect(doc.content?.[0]).toEqual({
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'วัตถุประสงค์' }],
    });
    expect(JSON.stringify(doc)).not.toContain('"text":"1."'); // no "1." number from .bk-h1
    expect(textOf((await seedDocFromPartHtml(INTRO, 'วัตถุประสงค์ (ฉบับแก้ไข)')).content![0])).toBe(
      'วัตถุประสงค์ (ฉบับแก้ไข)',
    );
  });

  it('keeps the sub-headings as level-2 headings with their numbers, and the texts as paragraphs', async () => {
    const doc = await seedDocFromPartHtml(INTRO, 'วัตถุประสงค์');
    expect(body(doc).map(n => (n.type === 'heading' ? heading(n) : n.type))).toEqual([
      'heading2:1.1 การมอบหมาย',
      'paragraph',
      'heading2:1.2 วัตถุประสงค์ในการประเมินมูลค่าทรัพย์สิน',
      'paragraph',
      'heading2:1.3 วันที่สำรวจและประเมินมูลค่าทรัพย์สิน',
      'paragraph',
      'heading2:1.4 ลักษณะทรัพย์สินที่ประเมินมูลค่า',
      'paragraph',
    ]);
    // the template's own line break inside a text stays a line break
    expect(JSON.stringify(body(doc)[1])).toContain('hardBreak');
    expect(textOf(body(doc)[1])).toContain('ธนาคารตัวอย่าง จำกัด (มหาชน)');
    expect(textOf(body(doc)[7])).toBe('-');
  });

  it('turns each label : value block into ONE borderless table: label | ": value" | unit', async () => {
    const doc = await seedDocFromPartHtml(LOCATION, 'รายละเอียดที่ดิน');
    const parts = body(doc);
    expect(parts.map(n => n.type)).toEqual([
      'heading',
      'table', // 2.2 and its rows
      'heading',
      'paragraph', // the sub-heading line
      'table',
      'paragraph', // after a last table, where the editor always keeps one
    ]);
    const [, t1, , sub, t2] = parts;
    expect(t1.attrs).toEqual({ borderless: true });
    // no row has a unit: two columns
    expect(t1.content!.map(r => r.content!.map(textOf))).toEqual([
      ['ทรัพย์สินอยู่ในพื้นที่', ': ชุมชนเมือง'],
      ['ผังเมือง', ': สีเหลือง (ที่อยู่อาศัยหนาแน่นปานกลาง)'],
      ['ความเจริญของพื้นที่', ': -'],
    ]);
    expect(t1.content!.flatMap(r => r.content!.map(c => c.type))).toEqual(
      Array(6).fill('tableCell'),
    );
    expect(sub.content?.[0].marks).toEqual([{ type: 'bold' }]); // the sub-heading line is bold
    // one row has a unit: three columns, the unit apart from its value
    expect(t2.attrs).toEqual({ borderless: true });
    expect(t2.content!.map(r => r.content!.map(textOf))).toEqual([
      ['ผิวจราจรกว้าง', ': 7.50', 'เมตร'],
      // a row with no unit lets its value run across the unit's column
      ['การเข้าถึงที่ดิน', ': ทางเข้าออกกว้าง 6 เมตร\nใช้ร่วมกับที่ดินแปลงข้างเคียง'],
      ['', 'หมายเหตุ: ยังไม่ได้จดทะเบียนภาระจำยอม'], // a remark: a row with an empty label
    ]);
    // a multi-line value keeps its line break inside the cell
    expect(JSON.stringify(t2.content![1].content![1])).toContain('hardBreak');
    // no picture, and nothing of the markup
    expect(types(doc)).not.toContain('image');
    expect(JSON.stringify(doc)).not.toMatch(/data:image|<|class=|bk-keep/);
    expect(doc).toEqual(sanitizeDoc(doc));
  });

  it('sets the column widths where the browser put them (stubbed here: jsdom has no layout)', async () => {
    const real = Element.prototype.getBoundingClientRect;
    const at = (left: number, right: number) =>
      ({
        left,
        right,
        top: 0,
        bottom: 20,
        width: right - left,
        height: 20,
        x: left,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const c = this.classList;
      if (c.contains('vk')) return at(0, 680);
      if (c.contains('l')) return at(0, 220);
      if (c.contains('c')) return at(220, 234);
      if (this.parentElement?.classList.contains('u') && this.nextElementSibling === null)
        return at(344, 400); // the unit
      return at(0, 0);
    };
    try {
      const doc = await seedDocFromPartHtml(LOCATION, 'x');
      const [, t1, , , t2] = body(doc);
      const widths = (t: DocNode) => t.content![0].content!.map(c => c.attrs?.colwidth);
      expect(widths(t1)).toEqual([[220], [460]]); // label to the colon; the rest of the line
      expect(widths(t2)).toEqual([[220], [124], [336]]); // from the colon to the unit | the unit to the margin
      // a row with no unit spans the value and unit columns, so its value has their width
      expect(t2.content!.map(r => r.content!.map(c => c.attrs?.colwidth))).toEqual([
        [[220], [124], [336]],
        [[220], [124, 336]],
        [[220], [124, 336]],
      ]);
      expect(t2.content![1].content![1].attrs).toMatchObject({ colspan: 2 });
      expect(doc).toEqual(sanitizeDoc(doc));
    } finally {
      Element.prototype.getBoundingClientRect = real;
    }
  });

  it('keeps a table: its header row, spans, and cell text; and lists', async () => {
    const doc = await seedDocFromPartHtml(TABLE, 'สิ่งปลูกสร้าง');
    const [h2, tbl, ul, ol] = body(doc);
    expect(heading(h2)).toBe('heading2:5.1 รายการสิ่งปลูกสร้าง');
    expect(tbl.type).toBe('table');
    const rows = tbl.content ?? [];
    expect(rows).toHaveLength(3);
    expect(rows[0].content?.map(c => c.type)).toEqual([
      'tableHeader',
      'tableHeader',
      'tableHeader',
    ]);
    expect(rows[0].content?.[2].attrs).toMatchObject({ colspan: 2 });
    expect(rows[1].content?.map(textOf)).toEqual(['อาคารพักอาศัย 2 ชั้น', '120.00', '1,500,000']);
    expect(rows[1].content?.[2].attrs).toMatchObject({ colspan: 2 });
    expect(rows[2].content?.map(c => c.type)).toEqual([
      'tableCell',
      'tableCell',
      'tableCell',
      'tableCell',
    ]);
    expect(ul.type).toBe('bulletList');
    expect(ul.content?.map(textOf)).toEqual([
      'โครงสร้างคอนกรีตเสริมเหล็ก',
      'หลังคา กระเบื้องซีเมนต์ใยหิน',
    ]);
    expect(JSON.stringify(ul)).toContain('"bold"'); // inline bold survives
    expect(ol.type).toBe('orderedList');
  });

  it('is always inside the whitelist, whatever comes in', async () => {
    for (const html of [
      INTRO,
      LOCATION,
      TABLE,
      '',
      '   ',
      '<script>alert(1)</script><p onclick="x()">a</p>',
      '<div><div><div></div></div></div>',
      'just text',
      '<table></table><ul></ul>',
    ]) {
      const doc = await seedDocFromPartHtml(html, 'ชื่อ');
      expect(doc).toEqual(sanitizeDoc(doc));
      expect(doc.content?.[0].type).toBe('heading');
    }
    const hostile = await seedDocFromPartHtml(
      '<script>alert(1)</script><p onclick="x()" style="color:red">a</p><a href="javascript:x">l</a>',
      'T',
    );
    expect(JSON.stringify(hostile)).not.toMatch(/script|onclick|javascript|alert/);
  });

  it('an empty part is the title line and an empty paragraph', async () => {
    expect((await seedDocFromPartHtml('', 'ปก')).content).toEqual([
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'ปก' }] },
      { type: 'paragraph' },
    ]);
  });

  it('cuts a very long title to the limit', async () => {
    expect(textOf((await seedDocFromPartHtml(INTRO, 'ก'.repeat(300))).content![0])).toHaveLength(
      200,
    );
  });
});

/** The cover of an external book, in the template's structure, with the styles of book-cover-styles.html. */
const COVER_STYLES = `
  * { box-sizing:border-box; margin:0; padding:0; }
  body { font-size:10pt; line-height:1.5; color:#000; background:#fff; }
  .cover { width:100%; min-height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:30px 48px 60px; page-break-after:always; }
  .cover-title { font-size:22pt; font-weight:700; text-align:center; margin-bottom:32px; line-height:1.35; }
  .cover-sub { font-size:12pt; text-align:center; margin-bottom:6px; }
  .cover-property-type { font-size:10.5pt; text-align:center; margin-bottom:4px; color:#333; }
  .cover-section-label { font-size:10pt; text-align:center; margin-bottom:4px; color:#555; }
  .cover-bank { font-size:12pt; font-weight:700; text-align:center; margin-bottom:28px; }
  .letter { width:100%; padding:24px 40px 40px; page-break-before:auto; }
  .letter-date { text-align:center; margin-bottom:12px; font-size:10.5pt; }
  .letter-re { margin-bottom:4px; font-size:10.5pt; }
`;
const COVER = `<!DOCTYPE html>
<html lang="th"><head><meta charset="UTF-8"/><title>เล่มรายงานการประเมิน</title>
<style>${COVER_STYLES}</style></head>
<body>
<div class="cover">
  <div class="cover-logo-box"><img src="logo-lh-bank.svg" alt="LH Bank"/></div>
  <div class="cover-title">รายงานประเมินมูลค่าทรัพย์สิน</div>
  <div class="cover-sub">
    บริษัท ตัวอย่าง จำกัด (2569-0001)
  </div>
  <div class="cover-property-type">ที่ดินพร้อมสิ่งปลูกสร้าง</div>
  <div class="cover-section-label">เสนอ</div>
  <div class="cover-bank">ธนาคารตัวอย่าง จำกัด (มหาชน)</div>
</div>
<div class="letter">
  <div class="letter-date">14 ตุลาคม 2569</div>
  <div class="letter-re">เรื่อง ส่งรายงานการประเมินมูลค่าทรัพย์สิน</div>
</div>
</body></html>`;

/** A short-form part (the `.sf` markup of book-short-styles.html): bars, label / value rows, fields, option grids. */
const SHORT = `<style>
  body { font-size:10pt; } .sf { font-size:9.5pt; } .sf .row > .l { font-weight:700; } .sf .tx { border-bottom:1px dotted #000; }
</style>
<div class="bk">
<div class="bk-h1"><span>2.</span><span>ทำเลที่ตั้ง</span></div>
<div class="sf">
<div class="bar">ที่ตั้งทรัพย์สินที่ประเมิน</div>
<div class="row "><div class="l">ที่ตั้ง</div><div class="v"><div class="tx">เลขที่ 1/2 ถนนตัวอย่าง
ตำบลตัวอย่าง</div></div></div>
<div class="row "><div class="l">พิกัด</div><div class="v"><span class="f"><span class="fl"></span><span class="fill" style="min-width:60mm">N 13.700000 E 100.500000</span></span></div></div>
<div class="row "><div class="l">ระยะห่างจากถนนสายหลัก</div><div class="v"><span class="f"><span class="fl"></span><span class="fill" style="min-width:22mm">650</span><span class="fu">เมตร</span></span></div></div>
<div class="row "><div class="l">ที่ตั้งเพิ่มเติม</div><div class="v"><span class="f"><span class="fl">เลขที่</span><span class="fill" style="min-width:30mm">&nbsp;</span></span></div></div>
<div class="bar">สภาพแวดล้อม</div>
<div class="row "><div class="l">ทรัพย์สินอยู่ในพื้นที่</div><div class="v"><div class="og" style="--c:2"><span class="o"><i class="bx"></i><span class="t">ในเขตสุขาภิบาล</span></span><span class="o"><i class="bx on"></i><span class="t">ในเขตเทศบาล</span></span><span class="o"><i class="bx"></i><span class="t">เขต อบต.</span></span><span class="o oth"><i class="bx"></i><span class="t">อื่นๆ <span class="fill grow">&nbsp;</span></span></span></div></div></div>
<div class="row "><div class="l">ผังเมือง (ประเภท)</div><div class="v"><div class="of"><span class="o"><i class="bx"></i><span class="t">พาณิชยกรรม</span></span><span class="o"><i class="bx on"></i><span class="t">ที่อยู่อาศัย</span></span></div></div></div>
<div class="row r2"><div class="l">จำนวนช่องจราจร</div><div class="v"><span class="f"><span class="fl"></span><span class="fill" style="min-width:14mm">2</span><span class="fu">ช่อง</span></span></div><div class="l">ผิวจราจรกว้าง</div><div class="v"><span class="f"><span class="fl"></span><span class="fill" style="min-width:14mm">6.00</span><span class="fu">เมตร</span></span></div></div>
</div>
</div>`;

const marksOf = (n: DocNode) => (n.content ?? []).flatMap(c => c.marks ?? []);

describe('seedDocFromPartHtml: only the body', () => {
  const FULL = `<!DOCTYPE html><html><head><meta charset="UTF-8"/>
<title>เล่มรายงานการประเมิน</title>
<style>.bk-p { color:#ff0000 } p::before { content:"LEAKED-STYLE" }</style>
<script>window.LEAKED_SCRIPT = 1</script></head>
<body><style>.x { color:blue }</style><div class="bk"><div class="bk-h1"><span>1.</span><span>วัตถุประสงค์</span></div>
<p class="bk-p">เนื้อหาจริง</p></div><title>ชื่อในตัว</title></body></html>`;

  it('does not turn the document’s <title> into a paragraph, nor any <style> or <script> text', async () => {
    const doc = await seedDocFromPartHtml(FULL, 'วัตถุประสงค์');
    const all = JSON.stringify(doc);
    for (const leaked of [
      'เล่มรายงานการประเมิน',
      'ชื่อในตัว',
      'LEAKED',
      'color:',
      '.bk-p',
      'window.',
    ]) {
      expect(all, leaked).not.toContain(leaked);
    }
    expect(textOf(doc.content![1])).toBe('เนื้อหาจริง');
    expect(doc.content).toHaveLength(2); // the title line and that one paragraph
  });

  it('also reads a bare fragment, and ignores a head that is not in a document', async () => {
    const doc = await seedDocFromPartHtml('<title>x</title><style>p{}</style><p>a</p>', 'T');
    expect(JSON.stringify(doc)).not.toMatch(/"text":"x"|p\{\}/);
    expect(textOf(doc.content![1])).toBe('a');
  });
});

describe('seedDocFromPartHtml: the book’s own look', () => {
  it('keeps a centred, large, bold title and the grey of the small lines', async () => {
    const doc = await seedDocFromPartHtml(COVER, 'หน้าปก', { untitled: true });
    const [title, sub, kind, label, bank] = doc.content!;
    expect(textOf(title)).toBe('รายงานประเมินมูลค่าทรัพย์สิน');
    expect(title.attrs).toMatchObject({ textAlign: 'center' });
    expect(marksOf(title)).toEqual(
      expect.arrayContaining([
        { type: 'bold' },
        { type: 'textStyle', attrs: { fontSize: '22pt' } },
      ]),
    );
    // 12pt is a size of its own; not bold
    expect(marksOf(sub)).toEqual([{ type: 'textStyle', attrs: { fontSize: '12pt' } }]);
    expect(sub.attrs).toMatchObject({ textAlign: 'center' });
    // 10.5pt is the body size: no size mark; #333 is a colour the body does not have
    expect(marksOf(kind)).toEqual([{ type: 'textStyle', attrs: { color: '#333333' } }]);
    // 10pt is within half a point of 10.5, and #555 is a colour
    expect(marksOf(label)).toEqual([{ type: 'textStyle', attrs: { color: '#555555' } }]);
    expect(marksOf(bank)).toEqual(
      expect.arrayContaining([
        { type: 'bold' },
        { type: 'textStyle', attrs: { fontSize: '12pt' } },
      ]),
    );
  });

  it('gives no mark for what is the body’s own: black text at the body size, left-aligned', async () => {
    const doc = await seedDocFromPartHtml(COVER, 'x', { untitled: true });
    const re = doc.content!.find(n => textOf(n).startsWith('เรื่อง'))!;
    expect(re).toEqual({
      type: 'paragraph',
      content: [{ type: 'text', text: 'เรื่อง ส่งรายงานการประเมินมูลค่าทรัพย์สิน' }],
    });
  });

  it('puts a page break between the cover and the letter, none at either end', async () => {
    const doc = await seedDocFromPartHtml(COVER, 'x', { untitled: true });
    const kinds = doc.content!.map(n => n.type);
    expect(kinds.filter(k => k === 'pageBreak')).toHaveLength(1);
    expect(kinds[0]).not.toBe('pageBreak');
    expect(kinds[kinds.length - 1]).not.toBe('pageBreak');
    const at = kinds.indexOf('pageBreak');
    expect(textOf(doc.content![at - 1])).toBe('ธนาคารตัวอย่าง จำกัด (มหาชน)');
    expect(textOf(doc.content![at + 1])).toBe('14 ตุลาคม 2569');
  });

  it('breaks on CSS break-before / break-after: page, and the legacy page-break-*', () => {
    const dom = new DOMParser().parseFromString(
      '<body><p>a</p><p id="b">b</p><p>c</p><p id="d">d</p><p>e</p></body>',
      'text/html',
    );
    const real = window.getComputedStyle.bind(window);
    const win = {
      getComputedStyle: (el: Element) => {
        const s = real(el) as unknown as Record<string, string>;
        const extra: Record<string, string> =
          el.id === 'b'
            ? { breakBefore: 'page' }
            : el.id === 'd'
              ? { pageBreakAfter: 'always' }
              : {};
        return new Proxy(s, {
          get: (t, k: string) => extra[k] ?? t[k],
        }) as unknown as CSSStyleDeclaration;
      },
    } as unknown as Window;
    const doc = seedFromDocument(dom, win, 'T');
    expect(doc.content!.map(n => (n.type === 'pageBreak' ? '|' : textOf(n)))).toEqual([
      'T',
      'a',
      '|',
      'b',
      'c',
      'd',
      '|',
      'e',
    ]);
  });

  it('on a page that prints as drawn (the cover), blank space becomes empty paragraphs, a line each, 8 at most', async () => {
    const html = (px: number) =>
      `<body style="font-size:10.5pt"><div class="cover"><p>top</p><p style="margin-top:${px}px">after the gap</p></div></body>`;
    const count = async (px: number) => {
      const doc = await seedDocFromPartHtml(html(px), 'T', { untitled: true });
      return doc.content!.filter(n => n.type === 'paragraph' && !n.content).length;
    };
    expect(await count(10)).toBe(0); // the book's ordinary spacing is not blank lines
    expect(await count(40)).toBe(0); // under two lines
    expect(await count(120)).toBe(5);
    expect(await count(5000)).toBe(8); // capped
  });

  it('never before the first block, and never in a flowing part: the intro gets no blank paragraphs', async () => {
    // big gaps everywhere: the part's padding, the dropped heading's margin, the headings' margins
    const loud = `<style>
      .bk { padding-top: 200px; } .bk-h1 { margin: 120px 0 120px; }
      .bk-h2 { margin: 90px 0 90px; } .bk-p { margin-top: 90px; }
    </style>`;
    const doc = await seedDocFromPartHtml(loud + INTRO, 'วัตถุประสงค์');
    expect(doc.content!.filter(n => n.type === 'paragraph' && !n.content)).toHaveLength(0);
    expect(doc.content![0].type).toBe('heading'); // the title line
    expect(heading(doc.content![1])).toBe('heading2:1.1 การมอบหมาย'); // right under it
    // the gaps after the first block on the cover are kept (its own top offset: see the next test)
    const cover = await seedDocFromPartHtml(
      COVER.replace('.cover-bank {', '.cover-bank { margin-top:120px;'),
      'x',
      { untitled: true },
    );
    expect(cover.content![0].content).toBeDefined(); // the title text, not a blank line
    const kinds = cover.content!.map(n => (n.type === 'paragraph' && !n.content ? '_' : n.type[0]));
    expect(kinds.filter(k => k === '_')).toHaveLength(5);
  });

  it('keeps the cover’s top offset (the flex-centred title starts a third down the page), capped at 8 lines', async () => {
    const real = Element.prototype.getBoundingClientRect;
    const at = (top: number, height = 30) =>
      ({
        left: 0,
        right: 680,
        top,
        bottom: top + height,
        width: 680,
        height,
        x: 0,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const c = this.classList;
      if (c.contains('cover')) return at(0, 1123);
      if (c.contains('cover-title')) return at(390); // a third down: far more than 8 lines
      return at(0, 0);
    };
    try {
      const doc = await seedDocFromPartHtml(COVER, 'x', { untitled: true });
      const blanks = doc.content!.findIndex(n => n.type === 'paragraph' && n.content);
      expect(blanks).toBe(8); // eight blank lines, then the title
      expect(textOf(doc.content![8])).toBe('รายงานประเมินมูลค่าทรัพย์สิน');
      // a flowing part's first block never gets any, whatever its position
      const flowing = await seedDocFromPartHtml(INTRO, 'วัตถุประสงค์');
      expect(flowing.content![1].type).toBe('heading');
    } finally {
      Element.prototype.getBoundingClientRect = real;
    }
  });

  it('an untitled seed has no title line and "print a heading" starts off', async () => {
    const doc = await seedDocFromPartHtml(COVER, 'หน้าปก', { untitled: true });
    expect(doc.content!.some(n => n.type === 'heading')).toBe(false);
    expect(textOf(doc.content![0])).toBe('รายงานประเมินมูลค่าทรัพย์สิน');
    expect(doc).toEqual(sanitizeDoc(doc, { untitled: true }));
    const seed: DraftSeed = {
      doc,
      title: 'หน้าปก',
      untitled: true,
      anchorPartKey: 'cover',
      replacesPartKey: 'cover',
      sortOrder: 0,
    };
    expect(draftFromSeed(seed)).toMatchObject({
      title: '',
      startNewPage: true,
      orientation: 'Portrait',
    });
    // a titled seed keeps its title
    expect(draftFromSeed({ ...seed, untitled: false }).title).toBe('หน้าปก');
    // an empty untitled part still has somewhere to type
    expect((await seedDocFromPartHtml('', 'ปก', { untitled: true })).content).toEqual([
      { type: 'paragraph' },
    ]);
  });

  it('removes its hidden page when it is done', async () => {
    await seedDocFromPartHtml(COVER, 'x');
    expect(document.querySelectorAll('iframe')).toHaveLength(0);
  });

  it('is always inside the whitelist, with the book’s looks as well', async () => {
    for (const untitled of [false, true]) {
      const doc = await seedDocFromPartHtml(COVER, 'x', { untitled });
      expect(doc).toEqual(sanitizeDoc(doc, { untitled }));
    }
  });
});

describe('opening a draft changes nothing', () => {
  /** What the editor makes of a document when it is opened (its plugins run on the first transaction). */
  const throughEditor = (doc: DocNode, untitled: boolean): DocNode => {
    const editor = new Editor({
      element: document.createElement('div'),
      extensions: sectionExtensions('x', () => undefined, undefined, !untitled),
      content: doc,
    });
    editor.view.dispatch(editor.state.tr);
    const out = sanitizeDoc(editor.getJSON(), { untitled });
    editor.destroy();
    return out;
  };

  const cases: [string, string, boolean][] = [
    ['intro', INTRO, false],
    ['location (ends with a table)', LOCATION, false],
    ['a table and lists', TABLE, false],
    ['cover and letter (page break, ends with a table)', COVER, true],
    ['a part with nothing in it', '', false],
    ['a part with nothing in it, untitled', '', true],
  ];
  for (const [name, html, untitled] of cases) {
    it(`${name}: the editor gives back exactly the seed`, async () => {
      const seed = await seedDocFromPartHtml(html, 'ชื่อ', { untitled });
      expect(throughEditor(seed, untitled)).toEqual(seed);
    });
  }

  it('a last table gets its paragraph in the seed, not as an edit later', async () => {
    const seed = await seedDocFromPartHtml(TABLE.replace(/<ul>[\s\S]*<\/ol>/, ''), 'T');
    expect(seed.content![seed.content!.length - 1].type).toBe('paragraph');
  });
});

describe('seedDocFromPartHtml: the short form', () => {
  const NB = '\u00a0';
  const isDotted = (n: DocNode) => !!n.marks?.some(m => m.type === 'dotted');
  const cellText = (c: DocNode) => textOf(c).replace(/\u00a0+/g, '␣');
  const rowsOf = (t: DocNode) => (t.content ?? []).map(r => (r.content ?? []).map(cellText));
  const parts = async () => body(await seedDocFromPartHtml(SHORT, 'ทำเลที่ตั้ง'));

  it('turns a grey bar (div.bar) into a heading with `bar: true`', async () => {
    const out = await parts();
    const bars = out.filter(n => n.type === 'heading');
    expect(bars.map(heading)).toEqual([
      'heading2:ที่ตั้งทรัพย์สินที่ประเมิน',
      'heading2:สภาพแวดล้อม',
    ]);
    expect(bars.every(b => b.attrs?.bar === true)).toBe(true);
  });

  it('turns consecutive label / value rows into ONE borderless table, the label in bold', async () => {
    const out = await parts();
    const t = out[1];
    expect(t.type).toBe('table');
    expect(t.attrs).toEqual({ borderless: true });
    expect(rowsOf(t)).toEqual([
      ['ที่ตั้ง', 'เลขที่ 1/2 ถนนตัวอย่าง\nตำบลตัวอย่าง'],
      ['พิกัด', 'N 13.700000 E 100.500000'],
      ['ระยะห่างจากถนนสายหลัก', '650 เมตร'],
      ['ที่ตั้งเพิ่มเติม', 'เลขที่ ␣'],
    ]);
    // the label is bold, and the short form's smaller size is carried (9.5pt is between 9 and 10)
    expect(t.content![0].content![0].content![0].content![0].marks).toEqual(
      expect.arrayContaining([{ type: 'bold' }, { type: 'textStyle', attrs: { fontSize: '9pt' } }]),
    );
    expect(t.content![0].content![1].content![0].content![0].marks).toEqual(
      expect.arrayContaining([{ type: 'textStyle', attrs: { fontSize: '9pt' } }]),
    );
  });

  it('writes a field’s value under the dotted mark, its unit plain, and an empty field as blanks to write on', async () => {
    const t = (await parts())[1];
    const value = (row: number) => t.content![row].content![1].content![0].content!;
    // a text under the dotted line
    expect(
      value(0)
        .filter(n => n.type === 'text')
        .every(isDotted),
    ).toBe(true);
    // a value dotted, then its unit not
    expect(value(2).map(n => [n.text, isDotted(n)])).toEqual([
      ['650', true],
      [' เมตร', false],
    ]);
    // an empty field: its label, then no-break spaces carrying the mark, as wide as the field
    const empty = value(3);
    expect(empty[0]).toMatchObject({ text: 'เลขที่ ' });
    expect(isDotted(empty[1])).toBe(true);
    expect(empty[1].text).toMatch(new RegExp(`^${NB}{4,30}$`));
  });

  it('turns an option grid into a table of its own: the label, then one cell per option with its tick box', async () => {
    const out = await parts();
    const grid = out[3];
    expect(grid.type).toBe('table');
    expect(grid.attrs).toEqual({ borderless: true });
    // --c:2 and four options: the label spans two rows, two options a row
    expect(grid.content!.map(r => r.content!.length)).toEqual([3, 2]);
    expect(grid.content![0].content![0].attrs).toMatchObject({ rowspan: 2 });
    const cell = (r: number, c: number) => grid.content![r].content![c];
    const first = cell(0, 1).content![0].content!;
    expect(first[0]).toEqual({ type: 'checkbox', attrs: { checked: false } });
    expect(first[1].text).toBe('ในเขตสุขาภิบาล');
    // "on" is ticked, and only that one
    const ticks = grid.content!.flatMap(r =>
      r
        .content!.slice(r === grid.content![0] ? 1 : 0)
        .flatMap(c =>
          c.content![0].content!.filter(n => n.type === 'checkbox').map(n => n.attrs?.checked),
        ),
    );
    expect(ticks).toEqual([false, true, false, false]);
    // "อื่นๆ ____": its label, then a blank to write on
    const other = cell(1, 1).content![0].content!;
    expect(
      other.map(n => (n.type === 'checkbox' ? '☐' : n.text?.replace(/\u00a0+/g, '␣'))),
    ).toEqual(['☐', 'อื่นๆ ', '␣']);
    expect(isDotted(other[2])).toBe(true);
  });

  it('options that flow (`.of`) become tick boxes and text in a line of the value cell', async () => {
    const t = (await parts())[4];
    expect(rowsOf(t)).toEqual([['ผังเมือง (ประเภท)', 'พาณิชยกรรม␣ที่อยู่อาศัย']]); // a few spaces between the options
    const line = t.content![0].content![1].content![0].content!;
    expect(line.filter(n => n.type === 'checkbox').map(n => n.attrs?.checked)).toEqual([
      false,
      true,
    ]);
  });

  it('a row of two label / value pairs (`.r2`) is a table of four columns', async () => {
    const t = (await parts())[5];
    expect(t.attrs).toEqual({ borderless: true });
    expect(rowsOf(t)).toEqual([['จำนวนช่องจราจร', '2 ช่อง', 'ผิวจราจรกว้าง', '6.00 เมตร']]);
  });

  it('sets the columns of a grid and of the rows from where the browser put them', async () => {
    const real = Element.prototype.getBoundingClientRect;
    const at = (left: number, right: number) =>
      ({
        left,
        right,
        top: 0,
        bottom: 20,
        width: right - left,
        height: 20,
        x: left,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const c = this.classList;
      const p = this.parentElement;
      if (c.contains('row')) return at(0, 680);
      if (c.contains('l')) return at(0, 190);
      if (c.contains('v')) return at(196, 680);
      if (c.contains('og')) return at(196, 680);
      if (c.contains('o') && p?.classList.contains('og')) {
        const i = Array.from(p.children).indexOf(this);
        return at(196 + (i % 2) * 245, 196 + (i % 2) * 245 + 230);
      }
      return at(0, 0);
    };
    try {
      const out = body(await seedDocFromPartHtml(SHORT, 'x'));
      const widths = (t: DocNode, r = 0) => t.content![r].content!.map(c => c.attrs?.colwidth);
      expect(widths(out[1])).toEqual([[196], [484]]); // the label with its gap, then the value
      expect(widths(out[3])).toEqual([[196], [245], [239]]); // the label, then the grid's two columns
      expect(widths(out[3], 1)).toEqual([[245], [239]]);
      // positions that do not add up (the stub puts both label / value pairs at the same place): no widths
      expect(widths(out[5])).toEqual([undefined, undefined, undefined, undefined]);
    } finally {
      Element.prototype.getBoundingClientRect = real;
    }
  });

  it('is inside the whitelist, and the editor gives back exactly the seed', async () => {
    const seed = await seedDocFromPartHtml(SHORT, 'ทำเลที่ตั้ง');
    expect(seed).toEqual(sanitizeDoc(seed));
    const editor = new Editor({
      element: document.createElement('div'),
      extensions: sectionExtensions('x', () => undefined),
      content: seed,
    });
    editor.view.dispatch(editor.state.tr);
    expect(sanitizeDoc(editor.getJSON())).toEqual(seed);
    editor.destroy();
  });
});

describe('seedDocFromPartHtml: part-break markers', () => {
  const MARKED = `
<div class="bk-part-break"></div>
<div class="bk">
<div class="bk-h1"><span>4.</span><span>ทรัพย์สิน</span></div>
<div class="bk-h2"><span>4.1</span><span>ที่ดิน</span></div>
<p class="bk-p">รายละเอียดที่ดิน</p>
<div class="bk-part-break"></div>
<div class="bk-h2"><span>4.2</span><span>อาคารสิ่งปลูกสร้าง</span></div>
<p class="bk-p">อาคารที่ 1</p>
<div class="bk-part-break"></div><div class="bk-part-break"></div>
<p class="bk-p">อาคารที่ 2</p>
</div>
<div class="bk-part-break"></div>`;

  it('turns each marker into a page break: never at the start or the end, never doubled', async () => {
    const doc = await seedDocFromPartHtml(MARKED, 'ทรัพย์สิน');
    const kinds = doc.content!.map(n =>
      n.type === 'pageBreak' ? '|' : n.type === 'heading' ? `h${n.attrs?.level}` : n.type[0],
    );
    expect(kinds).toEqual(['h1', 'h2', 'p', '|', 'h2', 'p', '|', 'p']);
    expect(textOf(doc.content![6 + 1])).toBe('อาคารที่ 2');
    expect(doc).toEqual(sanitizeDoc(doc));
  });

  it('a part with no markers has no page break, and a part of only markers is just the title and a place to type', async () => {
    expect((await seedDocFromPartHtml(INTRO, 'x')).content!.some(n => n.type === 'pageBreak')).toBe(
      false,
    );
    const only = await seedDocFromPartHtml(
      '<div class="bk-part-break"></div><div class="bk-part-break"></div>',
      'T',
    );
    expect(only.content!.map(n => n.type)).toEqual(['heading', 'paragraph']);
  });
});

describe('seedDocFromPartHtml: the summary and the tables of a valuation', () => {
  // fictional data, in the structure of the summary part (.vk.bk-ext, values in divs, the .bk-val box)
  const SUMMARY = `<style>.b { font-weight:700 } .vk .l { font-weight:700 }</style>
<div class="bk"><div class="bk-title">สรุปผลการประเมิน</div>
<div class="vk bk-ext">
  <span class="l">ชื่อลูกค้า</span><span class="c">:</span><span class="v">ลูกค้าตัวอย่าง</span>
  <span class="l">รายละเอียดทรัพย์สิน</span><span class="c">:</span><span class="v"><div>ทรัพย์สินประกอบด้วย</div><div class="pb"><b>ที่ดิน</b> โฉนดเลขที่ 1</div><div class="pl">เนื้อที่ 100 ตารางวา</div></span>
</div>
<div class="bk-valbox"><div class="t">มูลค่าตลาด</div>
<table role="presentation" class="bk-val">
<tr><td class="k"><div class="b">• มูลค่าตลาด</div><div>(Market Value)</div></td><td class="c">:</td><td class="v"><div>1,000,000.- บาท</div><div class="b">(หนึ่งล้านบาทถ้วน)</div></td></tr>
<tr><td class="k"><div class="b">• มูลค่าบังคับขาย</div><div>(Forced Sale)</div></td><td class="c">:</td><td class="v"><div>700,000.- บาท</div><div class="b">(เจ็ดแสนบาทถ้วน)</div></td></tr>
</table></div></div>`;

  it('a value of several lines (divs) stays several paragraphs in its cell, not one run of text', async () => {
    const doc = await seedDocFromPartHtml(SUMMARY, 'x', { untitled: true });
    const t = doc.content!.find(n => n.type === 'table')!;
    const detail = t.content![1].content![1];
    expect(detail.content!.map(textOf)).toEqual([
      ': ทรัพย์สินประกอบด้วย',
      'ที่ดิน โฉนดเลขที่ 1',
      'เนื้อที่ 100 ตารางวา',
    ]);
    expect(t.content![0].content![1].content!.map(textOf)).toEqual([': ลูกค้าตัวอย่าง']);
  });

  it('a key / colon / value table loses its colon column: two columns, the colon in front of the value, the value’s lines kept', async () => {
    const doc = await seedDocFromPartHtml(SUMMARY, 'x', { untitled: true });
    const box = doc.content!.filter(n => n.type === 'table')[1];
    expect(box.attrs).toEqual({ borderless: true });
    expect(box.content!.map(r => r.content!.length)).toEqual([2, 2]); // key | value, no ":" column
    const row = box.content![0].content!;
    expect(row[0].content!.map(textOf)).toEqual(['• มูลค่าตลาด', '(Market Value)']);
    expect(row[1].content!.map(textOf)).toEqual([': 1,000,000.- บาท', '(หนึ่งล้านบาทถ้วน)']);
    expect(row[0].content![0].content![0].marks).toEqual([{ type: 'bold' }]); // the .b line
    expect(doc).toEqual(sanitizeDoc(doc, { untitled: true }));
  });

  it('puts the columns where the browser put them, a spanning cell over the columns it spans, the colon’s width given to the value', async () => {
    const real = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const l = Number(this.getAttribute('data-l'));
      const r = Number(this.getAttribute('data-r'));
      const w = r - l;
      return {
        left: l,
        right: r,
        width: w,
        top: 0,
        bottom: w ? 20 : 0,
        height: w ? 20 : 0,
        x: l,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    };
    try {
      const html = `<table class="grid">
        <thead><tr><th data-l="0" data-r="300" rowspan="2">ปัจจัย</th><th data-l="300" data-r="680" colspan="2">ตลาด 1</th></tr>
        <tr><th data-l="300" data-r="480">ค่า</th><th data-l="480" data-r="680">ระดับ</th></tr></thead>
        <tbody><tr><td data-l="0" data-r="300">ทำเล</td><td data-l="300" data-r="480">100</td><td data-l="480" data-r="680">เท่ากัน</td></tr></tbody></table>
        <table role="presentation" class="bk-val"><tr><td class="k" data-l="0" data-r="250">ก</td><td class="c" data-l="250" data-r="270">:</td><td class="v" data-l="270" data-r="680">ข</td></tr></table>`;
      const doc = await seedDocFromPartHtml(html, 'x', { untitled: true });
      const [grid, box] = doc.content!.filter(n => n.type === 'table');
      const widths = (t: DocNode, r: number) => t.content![r].content!.map(c => c.attrs?.colwidth);
      expect(widths(grid, 0)).toEqual([[300], [180, 200]]); // the label column; the spanning cell over two columns
      expect(widths(grid, 1)).toEqual([[180], [200]]);
      expect(widths(grid, 2)).toEqual([[300], [180], [200]]);
      expect(widths(box, 0)).toEqual([[250], [430]]); // key | value, the colon's 20px given to the value
      // no column of any of them is narrower than the editor's minimum
      const all = [grid, box].flatMap(t =>
        t.content!.flatMap(r =>
          r.content!.flatMap(c => (c.attrs?.colwidth as number[] | undefined) ?? []),
        ),
      );
      expect(Math.min(...all)).toBeGreaterThanOrEqual(40);
    } finally {
      Element.prototype.getBoundingClientRect = real;
    }
  });

  it('widens a column too narrow for its longest figure, taking the width from a column with room, the total unchanged', async () => {
    const real = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const l = Number(this.getAttribute('data-l'));
      const r = Number(this.getAttribute('data-r'));
      const w = r - l;
      return {
        left: l,
        right: r,
        width: w,
        top: 0,
        bottom: w ? 20 : 0,
        height: w ? 20 : 0,
        x: l,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    };
    try {
      const html = `<table class="grid"><tbody><tr><td data-l="0" data-r="400">รายการ</td><td data-l="400" data-r="470">8,000,000.00</td><td data-l="470" data-r="680">หมายเหตุ</td></tr></tbody></table>`;
      const doc = await seedDocFromPartHtml(html, 'x', { untitled: true });
      const w = doc
        .content!.find(n => n.type === 'table')!
        .content![0].content!.map(c => (c.attrs?.colwidth as number[])[0]);
      expect(w[1]).toBeGreaterThanOrEqual(12 * 7 + 13); // the figure fits on one line
      expect(w[0] + w[1] + w[2]).toBe(680);
      expect(w[0]).toBeLessThan(400); // the donors: the two columns with room
      expect(w[2]).toBeLessThan(210);
    } finally {
      Element.prototype.getBoundingClientRect = real;
    }
  });

  it('what lands in a cell is paragraphs only: a heading becomes bold text, a table a line per row', async () => {
    const html = `<table class="grid"><tr><td><h2>Head</h2><div>plain</div><table><tr><td>a</td><td>b</td></tr></table></td></tr></table>`;
    const doc = await seedDocFromPartHtml(html, 'x', { untitled: true });
    const cell = doc.content!.find(n => n.type === 'table')!.content![0].content![0];
    expect(cell.content!.map(n => n.type)).toEqual(['paragraph', 'paragraph', 'paragraph']);
    expect(cell.content!.map(textOf)).toEqual(['Head', 'plain', 'a b']);
    expect(cell.content![0].content![0].marks).toEqual([{ type: 'bold' }]);
    // and the outer table has the one row it has: the nested table's row is not added to it
    expect(doc.content!.find(n => n.type === 'table')!.content).toHaveLength(1);
  });

  describe('the standard summary form (a layout table around .head and .kv pairs)', () => {
    /** Rects from data-l / data-r / data-t, as the browser would place them. */
    const withRects = async <T>(run: () => Promise<T>) => {
      const real = Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect = function (this: Element) {
        const l = Number(this.getAttribute('data-l'));
        const r = Number(this.getAttribute('data-r'));
        const t = Number(this.getAttribute('data-t'));
        return {
          left: l,
          right: r,
          width: r - l,
          top: t,
          bottom: t + 20,
          height: r - l ? 20 : 0,
          x: l,
          y: t,
          toJSON: () => ({}),
        } as DOMRect;
      };
      try {
        return await run();
      } finally {
        Element.prototype.getBoundingClientRect = real;
      }
    };
    const kv = (k: string, v: string, t: number, l: number, m: number, r: number) =>
      `<div class="kv"><span class="k" data-l="${l}" data-r="${m}" data-t="${t}">${k}</span><span class="v" data-l="${m}" data-r="${r}" data-t="${t}">${v}</span></div>`;
    const FORM = `<table class="running"><thead><tr><td><div class="head"><div class="logo"></div>
      <div class="title" style="text-align:center">Summary report</div>
      <div class="meta"><div class="row"><span class="lbl">Report no.</span><span class="val">1001</span></div>
      <div class="row"><span class="lbl">Date</span><span class="val">1 Jan</span></div></div></div></td></tr></thead>
      <tbody><tr><td><div class="pad">
        <div class="cols2">${kv('Customer', 'Somchai', 0, 0, 100, 340)}${kv('Reporter', 'Mali', 0, 340, 450, 680)}</div>
        ${kv('Address', 'One long address line', 30, 0, 100, 680)}
      </div>
      <table class="totals"><tr><th class="tl" scope="row">Total</th><td class="tv">1,000.00</td></tr></table>
      <div class="signoff"><div class="cell"><div class="nm-name"></div><div>Presenter</div></div><div class="cell"><div class="nm-name"></div><div>Manager</div></div></div>
      </td></tr></tbody></table>`;

    it('goes through the layout table: header as a title and a line, pairs as one table, no table around it all', async () => {
      const doc = await withRects(() => seedDocFromPartHtml(FORM, 'x', { untitled: true }));
      const kinds = doc.content!.map(n => n.type);
      expect(kinds.slice(0, 3)).toEqual(['paragraph', 'paragraph', 'table']);
      expect(textOf(doc.content![0])).toBe('Summary report');
      expect(doc.content![0].attrs).toMatchObject({ textAlign: 'center' });
      // the number and the date: label : value, one right aligned line, no logo
      expect(textOf(doc.content![1]).replace(/\u00a0+/g, ' | ')).toBe(
        'Report no. : 1001 | Date : 1 Jan',
      );
      expect(doc.content![1].attrs).toMatchObject({ textAlign: 'right' });
      // no table wraps the rest: every table is at the top
      expect(JSON.stringify(doc).match(/"type":"table"/g)).toHaveLength(3);
      expect(doc).toEqual(sanitizeDoc(doc, { untitled: true }));
    });

    it('the form’s own title row is left out when the title line already says it, kept on an untitled page', async () => {
      const titled = await withRects(() => seedDocFromPartHtml(FORM, 'Summary report', {}));
      expect(titled.content![0].type).toBe('heading');
      expect(titled.content!.map(textOf).filter(t => t === 'Summary report')).toHaveLength(1);
      const untitled = await withRects(() =>
        seedDocFromPartHtml(FORM, 'Summary report', { untitled: true }),
      );
      expect(untitled.content!.map(textOf).filter(t => t === 'Summary report')).toHaveLength(1);
      expect(untitled.content![0].type).toBe('paragraph');
      // a different title line does not hide it
      const other = await withRects(() => seedDocFromPartHtml(FORM, 'Something else', {}));
      expect(other.content!.map(textOf)).toContain('Summary report');
    });

    it('lays the pairs out as the browser did: two pairs on a line are four cells, a pair of its own spans the rest', async () => {
      const doc = await withRects(() => seedDocFromPartHtml(FORM, 'x', { untitled: true }));
      const t = doc.content!.find(n => n.type === 'table')!;
      expect(t.attrs).toEqual({ borderless: true });
      const rows = t.content!.map(r => r.content!.map(c => [c.attrs?.colspan, c.attrs?.colwidth]));
      expect(rows[0]).toEqual([
        [1, [100]],
        [1, [240]],
        [1, [110]],
        [1, [230]],
      ]);
      // the long address: label in the first column, the value over the three that are left
      expect(rows[1]).toEqual([
        [1, [100]],
        [3, [240, 110, 230]],
      ]);
      expect(t.content![0].content!.map(c => textOf(c))).toEqual([
        'Customer',
        'Somchai',
        'Reporter',
        'Mali',
      ]);
    });

    it('a row label (th scope=row) is a plain cell, not a grey heading; the sign-off is one row of centred cells', async () => {
      const doc = await withRects(() => seedDocFromPartHtml(FORM, 'x', { untitled: true }));
      const totals = doc.content!.filter(n => n.type === 'table')[1];
      expect(totals.content![0].content!.map(c => c.type)).toEqual(['tableCell', 'tableCell']);
      const sign = doc.content!.filter(n => n.type === 'table')[2];
      expect(sign.content).toHaveLength(1);
      expect(sign.content![0].content!.map(c => textOf(c))).toEqual(['Presenter', 'Manager']);
      expect(sign.content![0].content![0].content!.at(-1)!.attrs).toMatchObject({
        textAlign: 'center',
      });
    });

    it('a tick box (.chk) is a checkbox, and a list with no bullets is lines of text', async () => {
      const html = `<p><span class="chk on"></span> A <span class="chk"></span> B</p><ol style="list-style-type:none"><li>one</li><li>two</li></ol>`;
      const doc = await seedDocFromPartHtml(html, 'x', { untitled: true });
      const first = doc.content![0].content!;
      expect(first.filter(n => n.type === 'checkbox').map(n => n.attrs?.checked)).toEqual([
        true,
        false,
      ]);
      expect(doc.content!.slice(1).map(n => [n.type, textOf(n)])).toEqual([
        ['paragraph', 'one'],
        ['paragraph', 'two'],
      ]);
    });
  });

  describe('a part with pieces the book prints on landscape pages', () => {
    const HTML = `<div class="bk"><div class="bk-p">Before</div>
      <div class="landscape-page bk" data-orientation="landscape">
        <table class="grid"><tr><th>Head</th></tr><tr><td>Cost</td></tr></table>
      </div>
      <div class="bk-p">After</div></div>`;

    it('turns the paper around the piece: landscape break, its table, portrait break; nothing else in the way', async () => {
      const doc = await seedDocFromPartHtml(HTML, 'x', { untitled: true });
      expect(doc.content!.map(n => [n.type, n.attrs?.orientation ?? null])).toEqual([
        ['paragraph', null],
        ['pageBreak', 'landscape'],
        ['table', null],
        ['pageBreak', 'portrait'],
        ['paragraph', null],
      ]);
      expect(textOf(doc.content![0])).toBe('Before');
      expect(textOf(doc.content![4])).toBe('After');
      expect(doc).toEqual(sanitizeDoc(doc, { untitled: true }));
    });

    it('no plain break is left next to the ones that turn the paper (a blank page for nothing), but a plain one elsewhere stays', async () => {
      const html = `<div class="bk"><div class="bk-p">A</div><div class="bk-part-break"></div>
        <div class="landscape-page bk" data-orientation="landscape" style="break-before:page"><p>Wide</p></div>
        <div class="bk-part-break"></div><div class="bk-p">B</div><div class="bk-part-break"></div><div class="bk-p">C</div></div>`;
      const doc = await seedDocFromPartHtml(html, 'x', { untitled: true });
      expect(
        doc.content!.map(n =>
          n.type === 'pageBreak' ? `break:${n.attrs?.orientation ?? 'plain'}` : textOf(n),
        ),
      ).toEqual(['A', 'break:landscape', 'Wide', 'break:portrait', 'B', 'break:plain', 'C']);
    });

    it('lays the piece out at the landscape width and the rest at the portrait one: two hidden frames, one as wide as each paper\u2019s text', async () => {
      const widths: string[] = [];
      const append = document.body.appendChild.bind(document.body);
      const spy = vi
        .spyOn(document.body, 'appendChild')
        .mockImplementation(<T extends Node>(n: T): T => {
          if (n instanceof HTMLIFrameElement) widths.push(n.style.width);
          return append(n);
        });
      try {
        await seedDocFromPartHtml(HTML, 'x', { untitled: true });
        expect(widths.sort()).toEqual(['1047px', '680px']);
        widths.length = 0;
        await seedDocFromPartHtml('<div class="bk"><div class="bk-p">Only</div></div>', 'x', {
          untitled: true,
        });
        expect(widths).toEqual(['680px']); // one frame when there is nothing landscape
      } finally {
        spy.mockRestore();
      }
    });

    it('a section-bar the book hides (display:none from its own css) does not reach the doc, in the portrait or the landscape layout; what is visible stays', async () => {
      const html = `<style>.vm .section-bar { display:none } .gone { visibility:hidden }</style>
        <div class="bk vm"><div class="section-bar">Group 1 (portrait)</div><div class="bk-p">Kept A</div><div class="bk-p gone">Hidden B</div>
        <div class="landscape-page bk vm" data-orientation="landscape">
          <div class="section-bar">Group 1 (landscape)</div><div class="bk-h2"><span>5.2</span><span>Kept heading</span></div>
          <table class="grid"><tr><td>Cell <span style="display:none">hidden in cell</span>kept</td></tr></table>
        </div></div>`;
      const doc = await seedDocFromPartHtml(html, 'x', { untitled: true });
      const text = JSON.stringify(doc);
      expect(text).not.toContain('Group 1');
      expect(text).not.toContain('Hidden B');
      expect(text).not.toContain('hidden in cell');
      expect(text).toContain('Kept A');
      expect(text).toContain('Kept heading');
      expect(text).toContain('Cell');
      expect(text).toContain('kept');
    });

    it('a part without such a piece has no break that turns the paper', async () => {
      const doc = await seedDocFromPartHtml(
        '<div class="bk"><div class="bk-p">Only</div></div>',
        'x',
        { untitled: true },
      );
      expect(JSON.stringify(doc)).not.toContain('orientation');
    });
  });

  describe('dense data tables (the book\u2019s tight tables) are compact', () => {
    const cell = (style: string, text = '1') => `<td style="${style}">${text}</td>`;
    const tableOf = async (td: string) =>
      (
        await seedDocFromPartHtml(`<table><tr>${td}</tr></table>`, 'x', { untitled: true })
      ).content!.find(n => n.type === 'table')!;

    it('little padding makes it compact; the editor\u2019s own 6px a side does not', async () => {
      expect((await tableOf(cell('padding:2px 3px;font-size:9.5pt'))).attrs).toEqual({
        compact: true,
      });
      expect(
        (await tableOf(cell('padding:2px 6px;font-size:9.5pt;line-height:1.75'))).attrs,
      ).toBeUndefined();
    });

    it('tight lines make it compact (line-height under 1.5 times the size), whatever the padding', async () => {
      expect((await tableOf(cell('padding:2px 8px;font-size:10pt;line-height:1.3'))).attrs).toEqual(
        { compact: true },
      );
      expect(
        (await tableOf(cell('padding:2px 8px;font-size:10pt;line-height:1.6'))).attrs,
      ).toBeUndefined();
    });

    it('a table with no style at all (nothing to go by) is not compact; neither is a label : value table', async () => {
      expect((await tableOf('<td>1</td>')).attrs).toBeUndefined();
      const doc = await seedDocFromPartHtml(
        '<table role="presentation" class="bk-val"><tr><td style="padding:1px">a</td></tr></table>',
        'x',
        { untitled: true },
      );
      expect(doc.content!.find(n => n.type === 'table')!.attrs).toEqual({ borderless: true });
    });

    it('keeps the book\u2019s real size, 6.5pt, and a compact table\u2019s own size needs no mark', async () => {
      const marks = (t: DocNode) =>
        t
          .content!.flatMap(r => r.content!)
          .flatMap(c => c.content!)
          .flatMap(p => p.content ?? [])
          .map(n => n.marks?.[0]?.attrs?.fontSize ?? null);
      expect(marks(await tableOf(cell('padding:2px 3px;font-size:6.5pt')))).toEqual(['6.5pt']);
      expect(marks(await tableOf(cell('padding:2px 3px;font-size:8pt')))).toEqual([null]); // the compact table's own 8pt
      expect(marks(await tableOf(cell('padding:2px 6px;font-size:9.5pt')))).toEqual([null]); // a normal table's own 9.5pt
      expect(marks(await tableOf(cell('padding:2px 6px;font-size:8pt')))).toEqual(['8pt']);
    });
  });
});
