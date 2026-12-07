import { describe, expect, it } from 'vitest';
import type { AppraisalLineageNode } from '../../api/appraisal';
import { layoutTree } from './layoutTree';
import { buildLineageModel, matchesQuery, pathTo, tableRows, valueIsPending } from './lineageModel';
import { visibleNodes, type LineageViewState } from './visibleNodes';

// One appraisal; `day` is its date in March 2026, used as both appraisal and created date.
const node = (
  id: string,
  parentId: string | null,
  day: number,
  extra: Partial<AppraisalLineageNode> = {},
): AppraisalLineageNode => {
  const date = `2026-03-${String(day).padStart(2, '0')}T00:00:00`;
  return {
    appraisalId: id,
    parentId,
    appraisalNumber: id.toUpperCase(),
    appraisalDate: date,
    createdAt: date,
    valueWithheld: false,
    isLegacyBook: false,
    ...extra,
  };
};

const legacyBook: AppraisalLineageNode = {
  appraisalId: null,
  appraisalDate: '2030-01-01T00:00:00',
  valueWithheld: false,
  isLegacyBook: true,
};

describe('buildLineageModel: latestKey (the node tagged latest)', () => {
  it('is the node with the latest appraisal date, a cancelled one included', () => {
    const model = buildLineageModel([
      node('a', null, 1),
      node('b', 'a', 9, { status: 'Cancelled' }),
      node('c', 'a', 5),
    ]);
    expect(model.latestKey).toBe('b');
  });

  it('uses the created date when there is no appraisal date', () => {
    const model = buildLineageModel([
      node('a', null, 1),
      node('b', 'a', 2, { appraisalDate: null, createdAt: '2026-04-01T00:00:00' }),
      node('c', 'a', 20),
    ]);
    expect(model.latestKey).toBe('b');
  });

  it('is never the Legacy Book', () => {
    const model = buildLineageModel([legacyBook, node('a', null, 1)]);
    expect(model.latestKey).toBe('a');
  });
});

describe('visibleNodes: folding, chips and full tree', () => {
  // Root `r` with six children `k1`…`k6`, oldest to newest; `k2` has a child `g`.
  const model = buildLineageModel([
    node('r', null, 1),
    ...[1, 2, 3, 4, 5, 6].map(i => node(`k${i}`, 'r', 1 + i)),
    node('g', 'k2', 10),
  ]);
  const view = (patch: Partial<LineageViewState>): LineageViewState => ({
    selectedKey: 'r',
    viewingKey: null,
    openedKeys: new Set(),
    fullTree: false,
    ...patch,
  });
  const cards = (v: LineageViewState) =>
    visibleNodes(model, v)
      .items.filter(i => i.kind === 'appraisal')
      .map(i => i.key);
  const chips = (v: LineageViewState) =>
    visibleNodes(model, v).items.flatMap(i =>
      i.kind === 'more' ? [`${i.parentKey}+${i.hiddenCount}`] : [],
    );

  it('shows the three newest children of a node and folds the rest into one chip', () => {
    expect(cards(view({})).sort()).toEqual(['k4', 'k5', 'k6', 'r']);
    expect(chips(view({}))).toEqual(['r+3']);
  });

  it('draws a chain off the path in full', () => {
    const chain = buildLineageModel([
      node('r', null, 1),
      node('p', 'r', 9),
      node('i1', 'r', 2),
      node('i2', 'i1', 3),
      node('i3', 'i2', 4),
    ]);
    const shown = visibleNodes(chain, view({ selectedKey: 'p' })).items.map(i => i.key);
    expect(shown.sort()).toEqual(['i1', 'i2', 'i3', 'p', 'r']);
  });

  it('shows the path child and the newest siblings, three in all, the rest in a chip', () => {
    const v = view({ selectedKey: 'k2' });
    expect(cards(v).sort()).toEqual(['g', 'k2', 'k5', 'k6', 'r']);
    expect(chips(v)).toEqual(['r+3']);
  });

  it('opens the branch of the viewed node through the focus path', () => {
    const v = view({ selectedKey: 'k1', viewingKey: 'g' });
    expect(cards(v)).toEqual(expect.arrayContaining(['k1', 'k2', 'g']));
    // k1 and k2 are both on a path, so only one other (the newest) joins them.
    expect(chips(v)).toEqual(['r+3']);
  });

  it('shows every child of a parent whose chip was opened', () => {
    const v = view({ openedKeys: new Set(['r']) });
    expect(cards(v).sort()).toEqual(['g', 'k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'r']);
    expect(chips(v)).toEqual([]);
  });

  it('keeps the siblings newest by appraisal date, not by when they were created', () => {
    // `late` was created first but appraised last: it is the Latest in Lineage and must stay shown.
    const dated = buildLineageModel([
      node('r', null, 1),
      node('s', 'r', 2),
      node('late', 'r', 20, { createdAt: '2026-03-03T00:00:00' }),
      ...[4, 5, 6].map(i => node(`k${i}`, 'r', i)),
    ]);
    expect(dated.latestKey).toBe('late');
    const shown = visibleNodes(dated, view({ selectedKey: 's' }))
      .items.filter(i => i.kind === 'appraisal')
      .map(i => i.key);
    expect(shown.sort()).toEqual(['k6', 'late', 'r', 's']);
  });

  it('shows every node and no chip in the full tree', () => {
    const v = view({ fullTree: true });
    expect(cards(v)).toHaveLength(8);
    expect(chips(v)).toEqual([]);
  });
});

describe('layoutTree: left to right, the main path one straight row', () => {
  // The shape of the approved mock: a Legacy Book, then r > a > b > c (selected) with c's cancelled sibling x;
  // b has two more children and one folded behind a chip; a has a second branch of its own (i1 > i2 > i3).
  const model = buildLineageModel([
    { ...legacyBook, appraisalDate: '2016-09-07T00:00:00' },
    node('r', null, 1),
    node('a', 'r', 2),
    node('b', 'a', 3),
    node('c', 'b', 9),
    node('x', 'b', 8, { status: 'Cancelled' }),
    node('k1', 'a', 7),
    node('k2', 'a', 6),
    node('k3', 'a', 5),
    node('i1', 'r', 4),
    node('i2', 'i1', 5),
    node('i3', 'i2', 6),
  ]);
  const visible = visibleNodes(model, {
    selectedKey: 'c',
    viewingKey: null,
    openedKeys: new Set(),
    fullTree: false,
  });
  const ROOT = 14;
  const positions = layoutTree(visible, ROOT);
  const card = positions.get('r')!;
  const step = card.height + (22 / 14) * ROOT; // one row
  const rowOf = (k: string) => Math.round((positions.get(k)!.y - card.y) / step);

  it('puts every node of the main path on row 0, one column per generation', () => {
    const path = ['legacy-book', 'r', 'a', 'b', 'c'];
    const rows = path.map(k => positions.get(k)!.y);
    expect(new Set(rows).size).toBe(1);
    const xs = path.map(k => positions.get(k)!.x);
    expect([...xs].sort((p, q) => p - q)).toEqual(xs);
    expect(new Set(xs).size).toBe(path.length);
  });

  it('draws a chip for what is folded and keeps it clear of the shown siblings', () => {
    expect(visible.items.some(i => i.kind === 'more')).toBe(true);
    expect(positions.size).toBe(visible.items.length);
  });

  it('never lets two items overlap', () => {
    const rects = [...positions.values()];
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const p = rects[i];
        const q = rects[j];
        const apart =
          p.x + p.width <= q.x ||
          q.x + q.width <= p.x ||
          p.y + p.height <= q.y ||
          q.y + q.height <= p.y;
        expect(apart).toBe(true);
      }
    }
  });

  it('puts a later branch below the whole branch before it, so two trunks never share a gap', () => {
    // i1 hangs off r, like a, and has a chip of its own: it starts under everything of a's branch.
    const aBranch = ['a', 'b', 'c', 'x', 'k1', 'k2', 'k3'].filter(k => positions.has(k));
    expect(rowOf('i1')).toBeGreaterThan(Math.max(...aBranch.map(rowOf)));
  });

  it('puts the first child of a node on its row', () => {
    expect(positions.get('i2')!.y).toBe(positions.get('i1')!.y);
    expect(positions.get('i3')!.y).toBe(positions.get('i1')!.y);
  });

  it('centres a chip on its card row', () => {
    const chip = positions.get('more:a')!;
    const rows = (chip.y + chip.height / 2 - (card.y + card.height / 2)) / step;
    expect(rows).toBeCloseTo(Math.round(rows), 6);
  });

  it('sizes everything from the root font size, so a bigger root gives a bigger box', () => {
    const big = layoutTree(visible, 15);
    expect(big.get('r')!.height).toBeCloseTo((card.height * 15) / ROOT, 6);
    expect(big.get('c')!.x).toBeCloseTo((positions.get('c')!.x * 15) / ROOT, 6);
  });
});

describe('model helpers for the path bar, the table and the search', () => {
  const model = buildLineageModel([
    node('r', null, 1),
    node('a', 'r', 5),
    node('b', 'r', 3),
    node('c', 'a', 9, { appraisalDate: null, createdAt: null }),
  ]);

  it('pathTo runs from the Lineage Root down to the node', () => {
    expect(pathTo(model, 'c').map(n => n.appraisalId)).toEqual(['r', 'a', 'c']);
  });

  it('lists the table in lineage order, siblings oldest first, indented by depth', () => {
    expect(tableRows(model, 'lineage').map(r => `${r.key}:${r.depth}`)).toEqual([
      'r:0',
      'b:1',
      'a:1',
      'c:2',
    ]);
  });

  it('lists the table newest first by appraisal date, undated last, naming each parent', () => {
    const rows = tableRows(model, 'date');
    expect(rows.map(r => r.key)).toEqual(['a', 'b', 'r', 'c']);
    expect(rows[0].parent?.appraisalId).toBe('r');
  });

  it('matches the search on the appraisal number, ignoring case and surrounding spaces', () => {
    const a = model.byKey.get('a')!;
    expect(matchesQuery(a, ' A ')).toBe(true);
    expect(matchesQuery(a, 'zz')).toBe(false);
    expect(matchesQuery(a, '')).toBe(true);
  });
});

describe('valueIsPending: a cancelled appraisal has no approval to wait for', () => {
  it('is true only for a withheld value on a live appraisal', () => {
    expect(valueIsPending(node('a', null, 1, { valueWithheld: true, status: 'InProgress' }))).toBe(
      true,
    );
    expect(valueIsPending(node('a', null, 1, { valueWithheld: true, status: 'Cancelled' }))).toBe(
      false,
    );
    expect(valueIsPending(node('a', null, 1, { valueWithheld: false, status: 'InProgress' }))).toBe(
      false,
    );
  });
});
