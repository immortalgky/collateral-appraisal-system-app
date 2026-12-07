import { describe, expect, it } from 'vitest';
import { type Unit, geometry, orientationsOf, planPages } from './pageLayout';

const g = geometry('Portrait');
const { H, period } = g;

const block = (top: number, height: number, extra: Partial<Unit> = {}): Unit => ({
  kind: 'block',
  top,
  bottom: top + height,
  targets: [{ from: Math.round(top), to: Math.round(top) + 5, padTop: 0 }],
  ...extra,
});
/** A paragraph of `count` lines of 24 px, whose line `k` starts at document position `pos + k * 10`. */
const para = (top: number, count: number, pos = Math.round(top)): Unit =>
  block(top, count * 24, {
    lines: { count, lineHeight: 24, padTop: 0, posAtLine: k => pos + k * 10 },
  });
const plan = (units: Unit[]) => planPages(units, { H, period });

describe('geometry', () => {
  it('is A4 with the book margins, and turns with the paper', () => {
    expect(g.w).toBeCloseTo(793.7, 0);
    expect(g.h).toBeCloseTo(1122.5, 0);
    expect(g.mx).toBeCloseTo(56.7, 0); // 15mm
    expect(g.my).toBeCloseTo(90.7, 0); // 24mm
    const l = geometry('Landscape');
    expect(l.w).toBeCloseTo(1122.5, 0);
    expect(l.h).toBeCloseTo(793.7, 0);
    expect(l.mx).toBeCloseTo(37.8, 0); // 10mm
    expect(l.H).toBeLessThan(g.H);
    expect(l.contentW).toBeGreaterThan(g.contentW);
  });
});

describe('planPages', () => {
  it('is one page, with nothing moved, while everything fits', () => {
    const out = plan([block(0, 30), para(40, 10), para(300, 10)]);
    expect(out).toEqual({
      pads: [],
      splits: [],
      pages: 1,
      sheets: [{ orientation: 'Portrait', start: 0 }],
    });
  });

  it('moves a block that does not fit to the next page, by the distance to its top', () => {
    const out = plan([block(0, 900), block(910, 100)]);
    expect(out.pages).toBe(2);
    expect(out.pads).toHaveLength(1);
    // the second block now starts where page 2's printable area starts
    expect(910 + (out.pads[0].padTop - 0)).toBeCloseTo(period, 5);
  });

  it('cuts a paragraph at a line, never leaving fewer than 2 lines on either side', () => {
    // 5 lines left on page 1 (941 - 821 = 120): a 12-line paragraph puts 5 there
    const out = plan([block(0, 821), para(821, 12)]);
    expect(out.splits).toHaveLength(1);
    expect(out.splits[0].pos).toBe(821 + 5 * 10); // before line 5
    expect(out.pages).toBe(2);
    // the spacer carries line 5 exactly to the top of page 2
    expect(821 + 5 * 24 + out.splits[0].px).toBeCloseTo(period, 5);
    // a widow: 6 lines with 5 fitting would leave 1, so 4 stay and 2 go
    const widow = plan([block(0, 821), para(821, 6)]);
    expect(widow.splits[0].pos).toBe(821 + 4 * 10);
    // an orphan: only 1 line fits, so the whole paragraph moves
    const orphan = plan([block(0, 917), para(917, 6)]);
    expect(orphan.splits).toEqual([]);
    expect(orphan.pads).toHaveLength(1);
    expect(orphan.pages).toBe(2);
  });

  it('cuts a paragraph longer than a page more than once', () => {
    const lines = Math.floor(H / 24) * 2 + 5;
    const out = plan([para(0, lines)]);
    expect(out.splits.length).toBe(2);
    expect(out.pages).toBe(3);
  });

  it('keeps a heading with what follows it', () => {
    // the heading fits at the foot of page 1 but its first lines would not
    const heading = block(890, 26, { keepNext: true });
    const next = para(922, 10, 5000);
    const out = plan([block(0, 880), heading, { ...next, minStart: 48 }]);
    expect(out.pads.map(p => p.from)).toEqual([890]); // the heading moves, the paragraph follows it
    expect(out.pages).toBe(2);
    // with room for the heading and two lines it stays
    const stays = plan([
      block(0, 700),
      block(710, 26, { keepNext: true }),
      { ...para(742, 10), minStart: 48 },
    ]);
    expect(stays.pads).toEqual([]);
  });

  it('a page break forces the next block onto a new page, even when it would fit', () => {
    const out = plan([
      block(0, 100),
      { kind: 'break', top: 110, bottom: 111, targets: [] },
      block(120, 100),
    ]);
    expect(out.pages).toBe(2);
    expect(out.pads).toHaveLength(1);
    expect(120 + out.pads[0].padTop).toBeCloseTo(period, 5);
    // two in a row are one break
    const twice = plan([
      block(0, 100),
      { kind: 'break', top: 110, bottom: 111, targets: [] },
      { kind: 'break', top: 112, bottom: 113, targets: [] },
      block(120, 100),
    ]);
    expect(twice.pages).toBe(2);
  });

  it('moves a table row or list item by a spacer, not by padding', () => {
    const row = (top: number): Unit =>
      block(top, 30, { targets: [], spacer: { pos: Math.round(top), tag: 'tr', cols: 3 } });
    const out = plan([block(0, 880), row(880), row(910), row(940)]);
    expect(out.pads).toEqual([]);
    expect(out.splits).toHaveLength(1); // the third row crosses the foot: it and the ones after follow
    expect(out.splits[0]).toMatchObject({ tag: 'tr', cols: 3, pos: 940 });
    expect(940 + out.splits[0].px).toBeCloseTo(period, 5);
    expect(out.pages).toBe(2);
  });

  it('counts the pages a block taller than a page runs over', () => {
    const out = plan([block(0, H * 2.5)]);
    expect(out.pages).toBe(3);
    // and what follows starts after it
    const after = plan([block(0, H * 2.5), block(H * 2.5 + 10, 50)]);
    expect(after.pages).toBe(3); // it ends in the third page's area, and so does the next block
  });

  it('later blocks are measured against the shifts before them', () => {
    // block 2 is pushed 310 px onto page 2; block 3 (760 px) fits page 2 by its natural place (ends
    // at 1810) but not by the shifted one (ends at 2120, past page 2's foot at 2092)
    const out = plan([block(0, 830), block(840, 200), block(1050, 760)]);
    expect(out.pads).toHaveLength(2);
    expect(out.pages).toBe(3);
    // 700 px does fit once shifted (ends at 2060)
    expect(plan([block(0, 830), block(840, 200), block(1050, 700)]).pages).toBe(2);
  });

  it('a forced break does not start a second page when the block is already at the top of one', () => {
    // the first block runs exactly to the foot of page 1 (an overflow that carried the flow to page 2)
    const out = plan([
      block(0, period),
      { kind: 'break', top: period, bottom: period + 1, targets: [] },
      block(period, 100),
    ]);
    expect(out.pads).toEqual([]); // nothing is pushed: no blank page
    expect(out.pages).toBe(2);
    // away from a page top, the break still pushes the next block to a new page
    const away = plan([
      block(0, 100),
      { kind: 'break', top: 110, bottom: 111, targets: [] },
      block(120, 100),
    ]);
    expect(away.pads).toHaveLength(1);
    expect(away.pages).toBe(2);
  });
});

describe('planPages with orientation breaks', () => {
  const L = geometry('Landscape');
  const mixed = (units: Unit[], start: 'Portrait' | 'Landscape' = 'Portrait') =>
    planPages(units, {
      H,
      period,
      landscape: { H: L.H, period: L.period },
      start,
    });
  const brk = (top: number, orientation?: 'landscape' | 'portrait' | null): Unit => ({
    kind: 'break',
    top,
    bottom: top,
    targets: [],
    orientation,
  });

  it('a landscape break starts a landscape sheet; the next page begins after a portrait one', () => {
    const out = mixed([block(0, 100), brk(110, 'landscape'), block(120, 100)]);
    expect(out.sheets.map(s => s.orientation)).toEqual(['Portrait', 'Landscape']);
    // the landscape page's content starts one portrait period down, and the block is carried there
    expect(out.sheets[1].start).toBeCloseTo(period, 5);
    expect(120 + out.pads[0].padTop).toBeCloseTo(period, 5);
  });

  it('after a landscape page the next sheet starts one LANDSCAPE period further, and fills a landscape page', () => {
    // 3 blocks of 300 on landscape pages (H ~ 612): two fit, the third goes to the next sheet
    const out = mixed([
      block(0, 50),
      brk(60, 'landscape'),
      block(70, 300),
      block(380, 300),
      block(690, 300),
    ]);
    expect(out.sheets.map(s => s.orientation)).toEqual(['Portrait', 'Landscape', 'Landscape']);
    expect(out.sheets[2].start).toBeCloseTo(period + L.period, 5);
    // the third block lands at the top of the third sheet
    const pad = out.pads.at(-1)!;
    const shiftBefore = out.pads.slice(0, -1).reduce((a, p) => a + (p.padTop - 0), 0);
    expect(690 + shiftBefore + pad.padTop).toBeCloseTo(period + L.period, 5);
    expect(out.pages).toBe(3);
  });

  it('back to portrait: a portrait break after landscape content starts a portrait sheet at the right place', () => {
    const out = mixed([
      block(0, 50),
      brk(60, 'landscape'),
      block(70, 300),
      brk(380, 'portrait'),
      block(390, 100),
    ]);
    expect(out.sheets.map(s => s.orientation)).toEqual(['Portrait', 'Landscape', 'Portrait']);
    expect(out.sheets[2].start).toBeCloseTo(period + L.period, 5);
  });

  it('a break that names the paper already in force is just a plain page break; breaks in a row are the last one', () => {
    const same = mixed([block(0, 50), brk(60, 'portrait'), block(70, 50)]);
    expect(same.sheets.map(s => s.orientation)).toEqual(['Portrait', 'Portrait']);
    const row = mixed([
      block(0, 50),
      brk(60, 'landscape'),
      brk(60),
      brk(60, 'portrait'),
      block(70, 50),
    ]);
    expect(row.sheets.map(s => s.orientation)).toEqual(['Portrait', 'Portrait']);
  });

  it('a break with nothing after it makes no page; one before the first block just turns the first sheet', () => {
    const end = mixed([block(0, 50), brk(60, 'landscape')]);
    expect(end.pages).toBe(1);
    const lead = mixed([brk(0, 'landscape'), block(0, 100)]);
    expect(lead.sheets.map(s => s.orientation)).toEqual(['Landscape']);
  });

  it('a section that starts landscape is landscape until a break says portrait', () => {
    const out = mixed([block(0, 100), brk(110, 'portrait'), block(120, 100)], 'Landscape');
    expect(out.sheets.map(s => s.orientation)).toEqual(['Landscape', 'Portrait']);
    expect(out.sheets[1].start).toBeCloseTo(L.period, 5);
  });
});

describe('orientationsOf', () => {
  const doc = (...names: (string | [string, string | null])[]) =>
    ({
      forEach: (cb: (n: unknown) => void) =>
        names.forEach(n =>
          cb(
            typeof n === 'string'
              ? { type: { name: n }, attrs: {} }
              : { type: { name: n[0] }, attrs: { orientation: n[1] } },
          ),
        ),
    }) as never;
  it('turns from the block after a named break; a break sits at the foot of the paper it ends', () => {
    expect(
      orientationsOf(
        doc(
          'paragraph',
          ['pageBreak', 'landscape'],
          'table',
          ['pageBreak', 'portrait'],
          'paragraph',
        ),
        'Portrait',
      ),
    ).toEqual(['Portrait', 'Portrait', 'Landscape', 'Landscape', 'Portrait']);
  });
  it('a plain break changes nothing, and one at the end turns nothing', () => {
    expect(
      orientationsOf(
        doc('paragraph', 'pageBreak', 'paragraph', ['pageBreak', 'landscape']),
        'Portrait',
      ),
    ).toEqual(['Portrait', 'Portrait', 'Portrait', 'Portrait']);
  });
});
