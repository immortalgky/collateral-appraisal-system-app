import { beforeAll, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { render, screen } from '@/test/test-utils';
import PageSheet from './PageSheet';
import { geometry, type Layout } from './pageLayout';

// jsdom has no layout: the plan is given, and what the sheet makes of it is looked at.
const laid: { current: Layout } = { current: { sheets: [], widest: 'Portrait' } };
vi.mock('./pageLayout', async importActual => ({
  ...(await importActual<typeof import('./pageLayout')>()),
  layoutPages: () => laid.current,
}));

vi.mock('./ImageToolbar', () => ({ default: () => null }));

beforeAll(() => {
  // a stand-in editor: PageSheet only passes it on and listens to it
  Element.prototype.scrollIntoView = () => {};
});

const P = geometry('Portrait');
const L = geometry('Landscape');
const fakeEditor = {
  isDestroyed: false,
  view: { dom: document.createElement('div') },
  on: () => {},
  off: () => {},
} as never;

describe('PageSheet with portrait and landscape pages', () => {
  it('draws each page as paper of its own orientation, centred in a sheet as wide as the widest, with its own bands', () => {
    laid.current = {
      sheets: [
        { orientation: 'Portrait', start: 0 },
        { orientation: 'Landscape', start: P.period },
        { orientation: 'Portrait', start: P.period + L.period },
      ],
      widest: 'Landscape',
    };
    render(
      <PageSheet editor={fakeEditor} orientation="Portrait">
        <div>text</div>
      </PageSheet>,
    );
    const sheet = screen.getByTestId('page-sheet');
    expect(parseFloat(sheet.style.width)).toBeCloseTo(L.w, 0); // the wider paper sets the sheet
    expect(sheet).toHaveAttribute('data-pages', '3');
    const papers = screen.getAllByTestId('page-paper');
    expect(papers.map(p => p.getAttribute('data-orientation'))).toEqual([
      'Portrait',
      'Landscape',
      'Portrait',
    ]);
    expect(
      papers.map(p => [parseFloat(p.style.width), parseFloat(p.style.height)].map(Math.round)),
    ).toEqual([
      [Math.round(P.w), Math.round(P.h)],
      [Math.round(L.w), Math.round(L.h)],
      [Math.round(P.w), Math.round(P.h)],
    ]);
    // a portrait page sits in the middle of the landscape sheet; a landscape one fills it
    expect(parseFloat(papers[0].style.left)).toBeCloseTo((L.w - P.w) / 2, 0);
    expect(parseFloat(papers[1].style.left)).toBeCloseTo(0, 0);
    expect(papers.map(p => Math.round(parseFloat(p.style.top)))).toEqual([
      0,
      Math.round(P.period),
      Math.round(P.period + L.period),
    ]);
    // the numbers go on across the papers, and each page has the band of its own size
    const bands = screen.getAllByTestId('running-bands');
    expect(bands).toHaveLength(3);
    expect(bands.map(b => Math.round(parseFloat(b.style.width)))).toEqual([
      Math.round(P.w),
      Math.round(L.w),
      Math.round(P.w),
    ]);
    expect(bands.map(b => b.textContent)).toEqual(['- 1 -', '- 2 -', '- 3 -']);
    // the gap after the portrait page starts at its foot, the one after the landscape page at that one's
    const gaps = screen.getAllByTestId('page-gap');
    expect(gaps.map(g => g.textContent)).toEqual(['Page 2', 'Page 3']);
    expect(gaps.map(g => Math.round(parseFloat(g.style.top)))).toEqual([
      Math.round(P.h),
      Math.round(P.period + L.h),
    ]);
  });

  it('a section of one paper is as before: one paper, the sheet as wide as the page', () => {
    laid.current = { sheets: [{ orientation: 'Portrait', start: 0 }], widest: 'Portrait' };
    render(
      <PageSheet editor={fakeEditor} orientation="Portrait">
        <div>text</div>
      </PageSheet>,
    );
    expect(parseFloat(screen.getByTestId('page-sheet').style.width)).toBeCloseTo(P.w, 0);
    expect(screen.getAllByTestId('page-paper')).toHaveLength(1);
    expect(screen.queryByTestId('page-gap')).toBeNull();
  });
});
