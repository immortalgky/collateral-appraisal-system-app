import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { geometry } from './pageLayout';
import { clearPartPages, layoutPartPages } from './partPages';

// jsdom lays nothing out: every element says where it is through data attributes, and the page
// planner reads those. `data-h` is the block's height, `data-gap` the space above it.
const G = geometry('Portrait');
const CONTENT = G.h - 2 * G.my; // the body below has the book's default margins
let realRect: typeof Element.prototype.getBoundingClientRect;

const stubLayout = () => {
  realRect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const el = this as HTMLElement;
    if (el.tagName === 'BODY') return new DOMRect(0, 0, 794, 0);
    // a landscape wrapper holds no height of its own: it spans its content (its margin and padding
    // are not read back here: the test checks what the planner wrote)
    if (el.hasAttribute('data-orientation')) {
      const kids = Array.from(el.querySelectorAll<HTMLElement>('[data-h]'));
      if (kids.length === 0) return new DOMRect(0, 0, 700, 0);
      const first = kids[0].getBoundingClientRect();
      const last = kids[kids.length - 1].getBoundingClientRect();
      const top = first.top - Number(kids[0].dataset.gap ?? 0);
      return new DOMRect(0, top, 700, last.bottom - top);
    }
    // stacked from the body's content top: the sum of every earlier box (in document order)
    let y = G.my;
    const all = Array.from(el.ownerDocument.body.querySelectorAll<HTMLElement>('[data-h]'));
    for (const other of all) {
      y += Number(other.dataset.gap ?? 0);
      if (other === el) return new DOMRect(0, y, 700, Number(el.dataset.h));
      // a table's rows sit inside it; a spacer row the planner inserted takes room too
      y += Number(other.dataset.h);
    }
    return new DOMRect(0, y, 700, 0);
  };
};

const docOf = (html: string) => {
  const doc = new DOMParser().parseFromString(`<html><body>${html}</body></html>`, 'text/html');
  return doc;
};

beforeEach(stubLayout);
afterEach(() => {
  Element.prototype.getBoundingClientRect = realRect;
});

describe('layoutPartPages', () => {
  it('one page: nothing is pushed when the part fits', () => {
    const doc = docOf('<p data-h="200">a</p><p data-h="200" data-gap="10">b</p>');
    expect(layoutPartPages(doc).pages).toBe(1);
    expect(doc.querySelector('[data-rb-margin]')).toBeNull();
  });

  it('puts the gap before the block that does not fit: it starts page 2 with a margin that moves it there', () => {
    // two blocks of 600: the second does not fit on the 941px of content of page 1
    const doc = docOf(
      '<div data-h="600">one</div><div data-h="600" data-gap="20" id="two">two</div>',
    );
    const { pages } = layoutPartPages(doc);
    expect(pages).toBe(2);
    const two = doc.getElementById('two')!;
    expect(two.hasAttribute('data-rb-margin')).toBe(true);
    // pushed from its natural top (600 + 20) to the top of page 2 (one period down): the 20px it
    // already had above it, and the push, replace it
    expect(parseFloat(two.style.marginTop)).toBeCloseTo(20 + G.period - 620, 1);
    // and the first block was left alone
    expect(doc.querySelector('div')!.hasAttribute('data-rb-margin')).toBe(false);
  });

  it('keeps a heading with the block after it: both go to the next page, not the heading alone', () => {
    // the heading would just fit at the bottom of page 1, but its paragraph would not
    const doc = docOf(
      `<div data-h="${CONTENT - 120}">filler</div>` +
        '<h2 data-h="40" data-gap="10" id="h">Heading</h2>' +
        '<div data-h="300" data-gap="8" id="body">Body</div>',
    );
    expect(layoutPartPages(doc).pages).toBe(2);
    expect(doc.getElementById('h')!.hasAttribute('data-rb-margin')).toBe(true);
    expect(doc.getElementById('body')!.hasAttribute('data-rb-margin')).toBe(false); // it follows its heading
  });

  it('knows the book’s own heading classes (bk-h2) as headings too', () => {
    const doc = docOf(
      `<div data-h="${CONTENT - 120}">filler</div>` +
        '<div class="bk-h2" data-h="40" data-gap="10" id="h">Heading</div>' +
        '<div data-h="300" data-gap="8">Body</div>',
    );
    layoutPartPages(doc);
    expect(doc.getElementById('h')!.hasAttribute('data-rb-margin')).toBe(true);
  });

  it('splits a table between its rows: a spacer row goes in before the first row that does not fit', () => {
    const rows = Array.from(
      { length: 6 },
      (_, i) => `<tr data-h="200" id="r${i}"><td>${i}</td><td>x</td></tr>`,
    ).join('');
    const doc = docOf(`<table><tbody>${rows}</tbody></table>`);
    const { pages } = layoutPartPages(doc);
    expect(pages).toBe(2);
    const spacers = doc.querySelectorAll('tr.rb-split');
    expect(spacers).toHaveLength(1);
    // four rows (800) fit on page 1; the fifth is the first on page 2
    expect(spacers[0].nextElementSibling?.id).toBe('r4');
    // the spacer spans the table, so no cell is drawn narrower
    expect((spacers[0].firstElementChild as HTMLTableCellElement).colSpan).toBe(2);
  });

  it('is undone by clearPartPages: the natural layout comes back for the next plan', () => {
    const doc = docOf(
      '<div data-h="600">one</div><div data-h="600" data-gap="20" id="two" style="margin-top:7px">two</div>' +
        '<table><tbody><tr data-h="900"><td>x</td></tr><tr data-h="900"><td>y</td></tr></tbody></table>',
    );
    layoutPartPages(doc);
    expect(doc.querySelector('.rb-split, [data-rb-margin]')).not.toBeNull();
    clearPartPages(doc);
    expect(doc.querySelector('.rb-split, [data-rb-margin], [data-rb-prev]')).toBeNull();
    expect(doc.getElementById('two')!.style.marginTop).toBe('7px');
  });

  it('adds only inline styles: no script and no element but spacer rows', () => {
    const doc = docOf('<div data-h="600">one</div><div data-h="600" data-gap="20">two</div>');
    layoutPartPages(doc);
    expect(doc.querySelectorAll('script')).toHaveLength(0);
  });

  describe('forced page breaks', () => {
    it('a bk-part-break marker starts a new page, though the page has room', () => {
      const doc = docOf(
        '<div data-h="100">one</div><div class="bk-part-break"></div><div data-h="100" data-gap="10" id="two">two</div>',
      );
      expect(layoutPartPages(doc).pages).toBe(2);
      const two = doc.getElementById('two')!;
      // from its natural top (100 + 10) to the top of page 2, the 10px it had above it included
      expect(parseFloat(two.style.marginTop)).toBeCloseTo(10 + G.period - 110, 1);
    });

    it('break-before: page (and the old page-break-before: always) starts a new page', () => {
      const doc = docOf(
        '<div data-h="100">one</div><div data-h="100" data-gap="10" id="two" style="break-before:page">two</div>' +
          '<div data-h="100" data-gap="10" id="three" style="page-break-before:always">three</div>',
      );
      expect(layoutPartPages(doc).pages).toBe(3);
      expect(doc.getElementById('two')!.hasAttribute('data-rb-margin')).toBe(true);
      expect(doc.getElementById('three')!.hasAttribute('data-rb-margin')).toBe(true);
    });

    it('break-after: page starts the next block on a new page', () => {
      const doc = docOf(
        '<div data-h="100" style="break-after:page">one</div><div data-h="100" data-gap="10" id="two">two</div>',
      );
      expect(layoutPartPages(doc).pages).toBe(2);
      expect(doc.getElementById('two')!.hasAttribute('data-rb-margin')).toBe(true);
    });

    it('makes no blank page when the page is already empty: at the start, or after another break', () => {
      const atStart = docOf(
        '<div class="bk-part-break"></div><div data-h="100" id="one">one</div>',
      );
      expect(layoutPartPages(atStart).pages).toBe(1);
      expect(atStart.getElementById('one')!.hasAttribute('data-rb-margin')).toBe(false);
      const twice = docOf(
        '<div data-h="100">one</div><div class="bk-part-break"></div><div class="bk-part-break"></div>' +
          '<div data-h="100" data-gap="10" style="break-before:page">two</div>',
      );
      expect(layoutPartPages(twice).pages).toBe(2); // not 3
    });

    it('reaches a break inside a wrapper, and one after a table', () => {
      const doc = docOf(
        '<div><div data-h="100">one</div><div class="bk-part-break"></div><div data-h="100" data-gap="10" id="in">in</div></div>' +
          '<table style="break-after:page"><tbody><tr data-h="50"><td>r</td></tr></tbody></table><div data-h="100" data-gap="10" id="after">after</div>',
      );
      expect(layoutPartPages(doc).pages).toBe(3);
      expect(doc.getElementById('in')!.hasAttribute('data-rb-margin')).toBe(true);
      expect(doc.getElementById('after')!.hasAttribute('data-rb-margin')).toBe(true);
    });
  });

  describe('headings that stay with what follows (the short form, and kv sub-headings)', () => {
    const near = (heading: string) =>
      `<div data-h="${CONTENT - 120}">filler</div>` +
      heading +
      '<div data-h="300" data-gap="8" id="body">Body</div>';

    it.each([
      [
        'the short form’s .bar, inside its .sf wrapper',
        '<div class="sf"><div class="bar" data-h="30" data-gap="10" id="h">Use</div></div>',
      ],
      ['a .section-bar', '<div class="section-bar" data-h="30" data-gap="10" id="h">Bar</div>'],
      [
        'a kv sub-heading (.vk-sub)',
        '<div class="vk-sub" data-h="30" data-gap="10" id="h">Sub</div>',
      ],
      [
        'a kv item heading (.vk-item)',
        '<div class="vk-item" data-h="30" data-gap="10" id="h">Item</div>',
      ],
      ['a .bk-band', '<div class="bk-band" data-h="30" data-gap="10" id="h">Band</div>'],
      [
        'anything that says break-after: avoid',
        '<div style="break-after:avoid" data-h="30" data-gap="10" id="h">Any</div>',
      ],
      [
        'the older page-break-after: avoid',
        '<div style="page-break-after:avoid" data-h="30" data-gap="10" id="h">Any</div>',
      ],
    ])('%s moves to the next page with its content, not left at the bottom', (_name, heading) => {
      const doc = docOf(near(heading));
      expect(layoutPartPages(doc).pages).toBe(2);
      expect(doc.getElementById('h')!.hasAttribute('data-rb-margin')).toBe(true);
      expect(doc.getElementById('body')!.hasAttribute('data-rb-margin')).toBe(false);
    });

    it('a plain block of the same size at the same place stays: only headings are kept with their next', () => {
      const doc = docOf(near('<div data-h="30" data-gap="10" id="h">Text</div>'));
      layoutPartPages(doc);
      expect(doc.getElementById('h')!.hasAttribute('data-rb-margin')).toBe(false);
    });
  });

  describe('landscape pieces', () => {
    const GL = geometry('Landscape');
    const mixed = () =>
      docOf(
        '<div data-h="300">portrait</div>' +
          '<div class="landscape-page" data-orientation="landscape">' +
          '<div data-h="600">wide one</div><div data-h="600" id="wide2">wide two</div>' +
          '</div>' +
          '<div data-h="200" id="after">portrait again</div>',
      );

    it('splits a mixed part into portrait, landscape and portrait pages', () => {
      const doc = mixed();
      const layout = layoutPartPages(doc);
      expect(layout.sheets.map(s => s.orientation)).toEqual([
        'Portrait',
        'Landscape',
        'Landscape',
        'Portrait',
      ]);
      // each run starts a sheet of its own, the gaps are the same
      expect(layout.sheets.map(s => s.top)).toEqual([
        0,
        G.period,
        G.period + GL.period,
        G.period + 2 * GL.period,
      ]);
      expect(layout.pages).toBe(4);
      // the document is as wide as the landscape sheet; the last sheet ends it
      expect(layout.width).toBeCloseTo(GL.w, 1);
      expect(layout.height).toBeCloseTo(G.period + 2 * GL.period + G.h, 1);
    });

    it('lays the piece out at the landscape content width and starts it on its own sheet', () => {
      const doc = mixed();
      layoutPartPages(doc);
      const wrap = doc.querySelector<HTMLElement>('[data-orientation]')!;
      expect(parseFloat(wrap.style.width)).toBeCloseTo(GL.contentW, 1);
      // natural top is 90.7 + 300; the content of the first landscape sheet starts at period + its margin
      expect(parseFloat(wrap.style.marginTop)).toBeCloseTo(G.period + GL.my - (G.my + 300), 1);
      expect(wrap.style.display).toBe('flow-root');
      // the portrait pages sit in the middle of the wider document
      expect(parseFloat(doc.body.style.paddingLeft)).toBeCloseTo((GL.w - G.w) / 2 + G.mx, 1);
    });

    it('the block after the piece starts a new portrait page, and the second landscape block the second landscape sheet', () => {
      const doc = mixed();
      const { sheets } = layoutPartPages(doc);
      const wrap = doc.querySelector<HTMLElement>('[data-orientation]')!;
      const wide2 = doc.getElementById('wide2')!;
      // the second block (600) does not fit under the first on a landscape page
      expect(wide2.hasAttribute('data-rb-margin')).toBe(true);
      // the piece is padded to the end of its sheets: the next block starts the next portrait page.
      // (The stub does not move boxes, so the piece's bottom is read where it naturally is.)
      expect(parseFloat(wrap.style.paddingBottom)).toBeCloseTo(
        sheets[3].top + G.my - (G.my + 1500),
        1,
      );
    });

    it('portrait pages in a mixed part keep the portrait content width', () => {
      const doc = mixed();
      doc.body.setAttribute('style', 'width:210mm;max-width:100%;box-sizing:border-box');
      layoutPartPages(doc);
      const { body } = doc;
      // the body is the whole (landscape-wide) document, and what its padding leaves is the portrait content
      expect(body.style.maxWidth).toBe('none');
      const content =
        parseFloat(body.style.width) -
        parseFloat(body.style.paddingLeft) -
        parseFloat(body.style.paddingRight);
      expect(content).toBeCloseTo(G.contentW, 1);
    });

    it('keeps the piece itself, in place and with all its classes (the book\u2019s css for its context still matches)', () => {
      const doc = docOf(
        '<div class="landscape-page bk vm" data-orientation="landscape"><div class="section-bar" data-h="20">Group 1</div><div data-h="100">a</div></div>',
      );
      const wrap = doc.querySelector('[data-orientation]')!;
      layoutPartPages(doc);
      expect(doc.querySelector('[data-orientation]')).toBe(wrap);
      expect(wrap.parentElement).toBe(doc.body);
      expect(wrap.classList.contains('landscape-page')).toBe(true);
      expect(wrap.classList.contains('bk')).toBe(true);
      expect(wrap.classList.contains('vm')).toBe(true);
    });

    it('a part that is all landscape: no portrait sheet, the first one starts at the top', () => {
      const doc = docOf(
        '<div class="landscape-page" data-orientation="landscape"><div data-h="400">a</div></div>',
      );
      const layout = layoutPartPages(doc);
      expect(layout.sheets).toEqual([{ orientation: 'Landscape', top: 0 }]);
      expect(layout.height).toBeCloseTo(GL.h, 1);
    });

    it('a part with no landscape piece is laid out as before: portrait width, no widening', () => {
      const doc = docOf('<p data-h="200">a</p>');
      const layout = layoutPartPages(doc);
      expect(layout.width).toBeCloseTo(G.w, 1);
      expect(doc.body.hasAttribute('data-rb-wide')).toBe(false);
      expect(layout.sheets).toEqual([{ orientation: 'Portrait', top: 0 }]);
    });

    it('is undone by clearPartPages, and planning again gives the same pages', () => {
      const doc = mixed();
      const first = layoutPartPages(doc).sheets;
      clearPartPages(doc);
      const wrap = doc.querySelector<HTMLElement>('[data-orientation]')!;
      expect(wrap.getAttribute('style') ?? '').toBe('');
      expect(layoutPartPages(doc).sheets).toEqual(first);
    });
  });
});
