import { describe, expect, it } from 'vitest';
import type { AppraisalLineageNode } from '../../api/appraisal';
import { layoutTimeline } from './layoutTimeline';
import { buildLineageModel, timelineDateOf } from './lineageModel';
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

describe('buildLineageModel: latestKey (the starred Latest in Lineage)', () => {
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

  it('folds every child of a node no path runs through into one chip', () => {
    expect(cards(view({}))).toEqual(['r']);
    expect(chips(view({}))).toEqual(['r+6']);
  });

  it('shows the path child and the newest siblings, three in all, the rest in a chip', () => {
    const v = view({ selectedKey: 'k2' });
    expect(cards(v).sort()).toEqual(['k2', 'k5', 'k6', 'r']);
    expect(chips(v).sort()).toEqual(['k2+1', 'r+3']);
  });

  it('opens the branch of the viewed node through the focus path', () => {
    const v = view({ selectedKey: 'k1', viewingKey: 'g' });
    expect(cards(v)).toEqual(expect.arrayContaining(['k1', 'k2', 'g']));
    // k1 and k2 are both on a path, so only one other (the newest) joins them.
    expect(chips(v)).toEqual(['r+3']);
  });

  it('shows every child of a parent whose chip was opened', () => {
    const v = view({ openedKeys: new Set(['r']) });
    expect(cards(v).sort()).toEqual(['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'r']);
    expect(chips(v)).toEqual(['k2+1']);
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

describe('timeline by approval date', () => {
  const approved = (day: number) => ({
    completedAt: `2026-05-${String(day).padStart(2, '0')}T00:00:00`,
  });

  it('dates a node by its approval, the Legacy Book by its own date', () => {
    expect(timelineDateOf(node('a', null, 1, approved(3)), 'approval')).toBe('2026-05-03T00:00:00');
    expect(timelineDateOf(node('a', null, 1, approved(3)), 'appraisal')).toBe(
      '2026-03-01T00:00:00',
    );
    expect(timelineDateOf(node('b', null, 1), 'approval')).toBeNull();
    expect(timelineDateOf(legacyBook, 'approval')).toBe('2030-01-01T00:00:00');
  });

  it('puts appraisals not approved in a last column and keeps the star by appraisal date', () => {
    // `c` is appraised last but not approved yet.
    const model = buildLineageModel([
      node('a', null, 1, approved(2)),
      node('b', 'a', 5, approved(20)),
      node('c', 'b', 9),
    ]);
    const visible = visibleNodes(model, {
      selectedKey: 'c',
      viewingKey: null,
      openedKeys: new Set(),
      fullTree: true,
    });
    const layout = layoutTimeline(visible, 'approval');

    expect(layout.columns.map(c => (c.noDate ? 'none' : c.month))).toEqual(['2026-05', 'none']);
    const xOf = (key: string) => layout.positions.get(key)!.x;
    expect(xOf('a')).toBeLessThan(xOf('b'));
    expect(xOf('b')).toBeLessThan(xOf('c'));
    expect(model.latestKey).toBe('c');

    const byAppraisal = layoutTimeline(visible, 'appraisal');
    expect(byAppraisal.columns.map(c => c.month)).toEqual(['2026-03']);
    expect(byAppraisal.columns.some(c => c.noDate)).toBe(false);
  });

  it('keeps a +N chip in a dated column when one shown sibling is not approved', () => {
    const model = buildLineageModel([
      node('r', null, 1, approved(2)),
      ...[1, 2, 3, 4, 5].map(i => node(`k${i}`, 'r', 1 + i, i === 5 ? {} : approved(10 + i))),
    ]);
    const visible = visibleNodes(model, {
      selectedKey: 'k1',
      viewingKey: null,
      openedKeys: new Set(),
      fullTree: false,
    });
    const layout = layoutTimeline(visible, 'approval');
    const noDate = layout.columns.find(c => c.noDate)!;
    expect(layout.positions.get('k5')!.x).toBeGreaterThanOrEqual(noDate.x);
    expect(layout.positions.get('more:r')!.x).toBeLessThan(noDate.x);
  });
});
