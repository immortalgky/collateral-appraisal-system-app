import { describe, it, expect } from 'vitest';
import fixture from '../__fixtures__/live-collateral-v5.json';
import { normalizeSchema } from './normalizeSchema';
import { toReactFlow } from '../adapters/toReactFlow';
import { useWorkflowStore } from '../hooks/useWorkflowStore';
import { estimateNodeSize, getLayoutedNodes, hasOverlappingNodes } from './autoLayout';

type Box = { id: string; x1: number; y1: number; x2: number; y2: number };

const overlaps = (nodes: ReturnType<typeof toReactFlow>['nodes']): string[] => {
  const boxes: Box[] = nodes.map(n => {
    const { width, height } = estimateNodeSize(n);
    return {
      id: n.id,
      x1: n.position.x,
      y1: n.position.y,
      x2: n.position.x + width,
      y2: n.position.y + height,
    };
  });
  const bad: string[] = [];
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2) bad.push(`${a.id} x ${b.id}`);
    }
  return bad;
};

describe('autoLayout on the live Collateral Appraisal Workflow (23 activities)', () => {
  const { nodes, edges } = toReactFlow(normalizeSchema(fixture as never));

  it('the stored positions overlap (what the draft opens with)', () => {
    expect(overlaps(nodes).length).toBeGreaterThan(10);
  });

  it('lays every card out without overlap and ranks the flow left to right', () => {
    const out = getLayoutedNodes(nodes, edges);
    expect(overlaps(out.nodes)).toEqual([]);
    const x = (id: string) => out.nodes.find(n => n.id === id)!.position.x;
    expect(x('start')).toBeLessThan(x('initial-routing'));
    expect(x('initial-routing')).toBeLessThan(x('workflow-completed'));
  });

  it('a card with many ports is estimated taller than a plain one', () => {
    const routing = nodes.find(n => n.id === 'initial-routing')!;
    const start = nodes.find(n => n.id === 'start')!;
    expect(estimateNodeSize(routing).height).toBeGreaterThan(estimateNodeSize(start).height);
  });

  it('hasOverlappingNodes: the stored positions overlap, a laid-out schema does not', () => {
    expect(hasOverlappingNodes(nodes)).toBe(true);
    expect(hasOverlappingNodes(getLayoutedNodes(nodes, edges).nodes)).toBe(false);
  });

  it('a layout taken from compact (zoomed-out) measurements still spaces full cards', () => {
    const tiny = nodes.map(n => ({ ...n, measured: { width: 60, height: 24 } }));
    expect(overlaps(getLayoutedNodes(tiny, edges).nodes)).toEqual([]);
  });
});

describe('Start pill', () => {
  it('a Start at (250, 50) and a Task at x=380 on the same row do not overlap', () => {
    const start = {
      id: 's',
      type: 'StartActivity',
      position: { x: 250, y: 50 },
      data: { type: 'StartActivity', properties: {} },
    };
    const task = {
      id: 't',
      type: 'TaskActivity',
      position: { x: 380, y: 50 },
      data: { type: 'TaskActivity', properties: { decisionConditions: {} } },
    };
    expect(hasOverlappingNodes([start, task] as never)).toBe(false);
  });
  it('uses the pill measurement when there is one', () => {
    const start = {
      id: 's',
      type: 'StartActivity',
      position: { x: 0, y: 0 },
      measured: { width: 90, height: 28 },
      data: { type: 'StartActivity', properties: {} },
    };
    const next = {
      id: 't',
      type: 'TaskActivity',
      position: { x: 95, y: 0 },
      data: { type: 'TaskActivity', properties: {} },
    };
    expect(hasOverlappingNodes([start, next] as never)).toBe(false);
  });
});

describe('full-size measurements', () => {
  const task = (id: string, y: number) => ({
    id,
    type: 'TaskActivity',
    position: { x: 0, y },
    measured: { width: 240, height: 71 },
    data: { type: 'TaskActivity', properties: { decisionConditions: { proceed: 'x' } } },
  });

  it('two 1-port Tasks measured at 240x71, 80px apart, do not overlap', () => {
    expect(hasOverlappingNodes([task('a', 0), task('b', 80)] as never)).toBe(false);
  });

  it('a compact (narrow) measurement still falls back to the estimate', () => {
    const compact = (id: string, y: number) => ({
      ...task(id, y),
      measured: { width: 120, height: 40 },
    });
    expect(hasOverlappingNodes([compact('a', 0), compact('b', 80)] as never)).toBe(true);
  });
});

describe('opening the live Collateral draft', () => {
  const schema = normalizeSchema(fixture as never);

  it('leaves the document clean and the positions as stored; Auto layout is a normal undoable edit', () => {
    const store = () => useWorkflowStore.getState();
    store().loadFromSchema(schema, null);
    const stored = store().nodes.map(n => `${n.id}:${n.position.x},${n.position.y}`);
    expect(hasOverlappingNodes(store().nodes)).toBe(true); // → the page suggests Auto layout
    expect(store().isDirty).toBe(false);

    store().autoLayout(); // the user's click
    expect(store().isDirty).toBe(true);
    expect(hasOverlappingNodes(store().nodes)).toBe(false);

    store().undo();
    expect(store().nodes.map(n => `${n.id}:${n.position.x},${n.position.y}`)).toEqual(stored);
  });
});
