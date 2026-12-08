import { describe, it, expect } from 'vitest';
import fixture from '../__fixtures__/appraisal-workflow.json';
import { normalizeSchema } from '../utils/normalizeSchema';
import { toReactFlow } from './toReactFlow';
import { toWorkflowSchema } from './toWorkflowSchema';
import { getHandleIds } from '../utils/activityHandles';

const schema = normalizeSchema(fixture.workflowSchema as Record<string, unknown>);

describe('toReactFlow (production appraisal-workflow.json)', () => {
  const { nodes, edges } = toReactFlow(schema);

  it('keeps every activity and transition', () => {
    expect(nodes).toHaveLength(23);
    expect(edges).toHaveLength(61);
  });

  it('never emits a sourceHandle the source node does not render', () => {
    const byId = new Map(schema.activities.map(a => [a.id, a]));
    const bad = edges
      .filter(e => e.sourceHandle !== undefined && e.sourceHandle !== null)
      .filter(e => !getHandleIds(byId.get(e.source)!).includes(e.sourceHandle!))
      .map(e => `${e.id}: ${e.sourceHandle}`);
    expect(bad).toEqual([]);
  });
});

describe('round-trip fixture → store shape → toWorkflowSchema', () => {
  it('deep-equals the input activities and transitions (modulo _ui* keys)', () => {
    const { nodes, edges } = toReactFlow(schema);
    const out = toWorkflowSchema(
      nodes,
      edges,
      {
        id: schema.id,
        name: schema.name,
        description: schema.description,
        category: schema.category,
      },
      schema.variables,
      schema.metadata,
    );

    expect(out.activities).toEqual(schema.activities);

    const strip = (t: (typeof out.transitions)[number]) => {
      const props = { ...t.properties };
      delete props._uiSourceHandle;
      delete props._uiWaypoints;
      return { ...t, properties: props };
    };
    expect(out.transitions.map(strip)).toEqual(schema.transitions);
    // Every transition type survives untouched (fixture is all Conditional, so also
    // check the normaliser directly for the other three).
    expect(new Set(out.transitions.map(t => t.type))).toEqual(new Set(['Conditional']));
    for (const type of ['Normal', 'Conditional', 'Exception', 'Timeout']) {
      const n = normalizeSchema({
        activities: [],
        transitions: [{ id: 'x', from: 'a', to: 'b', condition: null, properties: {}, type }],
      });
      expect(n.transitions[0].type).toBe(type);
    }
  });
});

describe('edgeToTransition _uiSourceHandle', () => {
  it('drops a stale handle when the edge now leaves an unlabelled port', async () => {
    const { edgeToTransition } = await import('./toWorkflowSchema');
    const t = edgeToTransition({
      id: 'e1',
      source: 'start',
      target: 'x',
      sourceHandle: null,
      data: {
        properties: { _uiSourceHandle: 'proceed', keep: 1 },
        condition: null,
        type: 'Normal',
      },
    });
    expect(t.properties).toEqual({ keep: 1 });
  });
  it('writes the handle when present', async () => {
    const { edgeToTransition } = await import('./toWorkflowSchema');
    const t = edgeToTransition({
      id: 'e1',
      source: 'a',
      target: 'b',
      sourceHandle: 'reject',
      data: { properties: {}, condition: "decision == 'reject'", type: 'Conditional' },
    });
    expect(t.properties._uiSourceHandle).toBe('reject');
  });
});
