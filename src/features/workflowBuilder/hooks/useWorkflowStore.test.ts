import { describe, it, expect, beforeEach } from 'vitest';
import { useWorkflowStore } from './useWorkflowStore';
import fixture from '../__fixtures__/appraisal-workflow.json';
import { normalizeSchema } from '../utils/normalizeSchema';

const schema = normalizeSchema(fixture.workflowSchema as Record<string, unknown>);
const store = () => useWorkflowStore.getState();

beforeEach(() => {
  store().reset();
  store().setReadOnly(false); // reset() leaves the page-owned flag alone
  store().loadFromSchema(schema);
});

describe('addTransition', () => {
  it('pre-fills the port clause from a labelled handle', () => {
    store().addTransition({
      source: 'appraisal-assignment',
      sourceHandle: 'reject',
      target: 'request-rejected',
      targetHandle: null,
    });
    const edge = store().edges.at(-1)!;
    expect(edge.sourceHandle).toBe('reject');
    expect(edge.data).toMatchObject({ type: 'Conditional', condition: "decision == 'reject'" });
  });

  it('makes a Normal edge from an unnamed handle', () => {
    store().addTransition({
      source: 'start',
      sourceHandle: null,
      target: 'appraisal-initiation-check',
      targetHandle: null,
    });
    expect(store().edges.at(-1)!.data).toMatchObject({ type: 'Normal', condition: null });
  });
});

describe('renameOutcome', () => {
  it('moves the handle and rewrites every outgoing condition', () => {
    const before = store().edges.filter(
      e => e.source === 'appraisal-assignment' && e.sourceHandle === 'proceed',
    );
    expect(before.length).toBeGreaterThan(1);
    store().renameOutcome('appraisal-assignment', 'proceed', 'go');
    const after = store().edges.filter(e => e.source === 'appraisal-assignment');
    expect(after.filter(e => e.sourceHandle === 'proceed')).toHaveLength(0);
    const moved = after.filter(e => e.sourceHandle === 'go');
    expect(moved).toHaveLength(before.length);
    for (const e of moved) {
      expect(e.data!.condition).toMatch(/^decision == 'go'/);
      expect(e.data!.condition).not.toContain("'proceed'");
    }
    // other nodes' conditions untouched
    const other = after.find(e => e.sourceHandle === 'reject')!;
    expect(other.data!.condition).toBe("decision == 'reject'");
  });
});

describe('undo / redo', () => {
  it('add → delete → undo restores the node with its edges', () => {
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    const id = store().nodes.at(-1)!.id;
    store().addTransition({ source: 'start', sourceHandle: null, target: id, targetHandle: null });
    store().addTransition({
      source: id,
      sourceHandle: null,
      target: 'request-rejected',
      targetHandle: null,
    });
    expect(store().edges.filter(e => e.source === id || e.target === id)).toHaveLength(2);

    store().removeActivity(id);
    expect(store().nodes.find(n => n.id === id)).toBeUndefined();
    expect(store().edges.filter(e => e.source === id || e.target === id)).toHaveLength(0);

    store().undo();
    expect(store().nodes.find(n => n.id === id)).toBeDefined();
    expect(store().edges.filter(e => e.source === id || e.target === id)).toHaveLength(2);

    store().redo();
    expect(store().nodes.find(n => n.id === id)).toBeUndefined();
    // the node is gone again: the document equals the loaded one, so it is clean
    expect(store().isDirty).toBe(false);
  });

  it('caps the stack at 50 and is a no-op in read-only mode', () => {
    // 60 real changes (identical content would not push — see the next test)
    for (let i = 0; i < 60; i++) {
      store().addActivity('TaskActivity', { x: i, y: 0 });
    }
    expect(store().past).toHaveLength(50);
    store().setReadOnly(true);
    const nodes = store().nodes;
    store().undo();
    expect(store().nodes).toBe(nodes);
  });

  it('selection-only and identical-content commits push nothing', () => {
    expect(store().past).toHaveLength(0);
    // React Flow select change
    store().onNodesChange([{ type: 'select', id: 'start', selected: true }]);
    store().onEdgesChange([{ type: 'select', id: store().edges[0].id, selected: true }]);
    // form commit that rewrites the same values
    const node = store().nodes.find(n => n.id === 'appraisal-assignment')!;
    store().updateActivityData(node.id, { name: node.data.name, properties: node.data.properties });
    expect(store().past).toHaveLength(0);
    // a real change pushes one step; an explicit push of the (now different) state adds
    // one more, and pushing again with nothing changed adds nothing
    store().updateActivityData(node.id, { name: 'Renamed' });
    expect(store().past).toHaveLength(1);
    store().pushHistory();
    store().pushHistory();
    expect(store().past).toHaveLength(2);
  });

  it('seeding a new workflow leaves no undo step', () => {
    store().reset();
    store().addActivity('StartActivity', { x: 0, y: 0 });
    store().clearHistory();
    expect(store().past).toHaveLength(0);
    expect(store().nodes).toHaveLength(1);
    expect(store().selectedNodeId).toBe(store().nodes[0].id);
    expect(store().nodes[0].selected).toBe(true);
  });

  it('loadFromSchema clears history', () => {
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    expect(store().past.length).toBeGreaterThan(0);
    store().loadFromSchema(schema);
    expect(store().past).toHaveLength(0);
    expect(store().future).toHaveLength(0);
  });
});

describe('addActivity ids', () => {
  it('uses slug ids unique within the schema instead of uuids', () => {
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    store().addActivity('CompanySelectionActivity', { x: 0, y: 0 });
    const ids = store().nodes.map(n => n.id);
    expect(ids).toEqual(expect.arrayContaining(['task-1', 'task-2', 'company-selection-1']));
  });
});

describe('autoLayout dirty flag', () => {
  it('does not dirty a document whose layout did not change', () => {
    store().autoLayout();
    store().markClean();
    store().autoLayout();
    expect(store().isDirty).toBe(false);
  });
});

describe('draft concurrency state', () => {
  it('keeps the token from load and from a successful save', () => {
    store().loadFromSchema(schema, '2026-10-07T09:00:00');
    expect(store().expectedUpdatedOn).toBe('2026-10-07T09:00:00');
    store().markClean({ savedAt: new Date(), updatedOn: '2026-10-07T09:05:00' });
    expect(store().expectedUpdatedOn).toBe('2026-10-07T09:05:00');
    store().markClean();
    expect(store().expectedUpdatedOn).toBe('2026-10-07T09:05:00');
  });

  it('holds the conflict until the draft is reloaded', () => {
    store().loadFromSchema(schema, '2026-10-07T09:00:00');
    store().setDraftConflict({
      errorMessage: null,
      currentUpdatedOn: '2026-10-07T10:00:00',
      updatedBy: 'bkk.staff2',
    });
    expect(store().draftConflict?.updatedBy).toBe('bkk.staff2');
    // Keep editing: edits still land, the conflict stays
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    expect(store().draftConflict).not.toBeNull();
    // Reload: new document, new token, conflict gone, history cleared
    store().loadFromSchema(schema, '2026-10-07T10:00:00');
    expect(store().draftConflict).toBeNull();
    expect(store().expectedUpdatedOn).toBe('2026-10-07T10:00:00');
    expect(store().past).toEqual([]);
  });
});

describe('removeElements (keyboard delete)', () => {
  it('drops the node and its edges in one undo step', () => {
    const before = store().past.length;
    const incident = store().edges.filter(
      e => e.source === 'appraisal-assignment' || e.target === 'appraisal-assignment',
    );
    expect(incident.length).toBeGreaterThan(0);
    // React Flow lists the selected node and (some of) its edges; the rest must go too
    store().removeElements(['appraisal-assignment'], [incident[0].id]);
    expect(store().nodes.some(n => n.id === 'appraisal-assignment')).toBe(false);
    expect(
      store().edges.some(
        e => e.source === 'appraisal-assignment' || e.target === 'appraisal-assignment',
      ),
    ).toBe(false);
    expect(store().past.length).toBe(before + 1);
    store().undo();
    expect(store().nodes.some(n => n.id === 'appraisal-assignment')).toBe(true);
    expect(
      store().edges.filter(
        e => e.source === 'appraisal-assignment' || e.target === 'appraisal-assignment',
      ).length,
    ).toBe(incident.length);
  });
});

describe('revision', () => {
  it('bumps on undo/redo/load/reconnect but not on a form commit', () => {
    const r0 = store().revision;
    store().updateActivityData('appraisal-assignment', { description: 'x' });
    expect(store().revision).toBe(r0);
    store().undo();
    expect(store().revision).toBe(r0 + 1);
    store().redo();
    expect(store().revision).toBe(r0 + 2);
    const edge = store().edges.find(e => e.source === 'start')!;
    store().reconnectTransition(edge, {
      source: 'start',
      sourceHandle: null,
      target: 'request-rejected',
      targetHandle: null,
    });
    expect(store().revision).toBe(r0 + 3);
    store().loadFromSchema(schema);
    expect(store().revision).toBe(r0 + 4);
  });
});

describe('renameOutcome on Routing', () => {
  it('moves defaultDecision to the new key', () => {
    store().addActivity('RoutingActivity', { x: 0, y: 0 });
    const id = store().nodes.at(-1)!.id;
    store().updateActivityData(id, {
      properties: { routingConditions: { a: 'x == 1', b: 'x == 2' }, defaultDecision: 'b' },
    });
    store().renameOutcome(id, 'b', 'fallback');
    const props = store().nodes.find(n => n.id === id)!.data.properties as {
      defaultDecision: string;
    };
    expect(props.defaultDecision).toBe('fallback');
  });
});

describe('markClean', () => {
  it('stamps savedAt only for a real save', () => {
    store().markClean();
    expect(store().savedAt).toBeNull();
    const at = new Date('2026-10-07T12:00:00');
    store().markClean({ savedAt: at, updatedOn: 't' });
    expect(store().savedAt).toBe(at);
  });
});

describe('review fixes', () => {
  const s = () => useWorkflowStore.getState();
  const fresh = () => {
    s().reset();
    s().setReadOnly(false);
    s().addActivity('StartActivity', { x: 0, y: 0 });
    s().addActivity('TaskActivity', { x: 0, y: 100 });
    s().markClean();
    s().clearHistory();
  };

  it('a commit that changes nothing leaves the document clean', () => {
    fresh();
    const node = s().nodes.find(n => n.id === 'task-1')!;
    s().updateActivityData('task-1', { properties: { ...node.data.properties } });
    expect(s().isDirty).toBe(false);
    expect(s().past).toHaveLength(0);
  });

  it('a read-only document takes no new activity and drops a pending one', () => {
    fresh();
    s().requestActivity('TaskActivity', { x: 0, y: 0 });
    expect(s().pendingActivity).not.toBeNull();
    s().setReadOnly(true);
    expect(s().pendingActivity).toBeNull();
    s().requestActivity('TaskActivity', { x: 0, y: 0 });
    s().addActivity('TaskActivity', { x: 0, y: 0 });
    expect(s().pendingActivity).toBeNull();
    expect(s().nodes).toHaveLength(2);
  });

  it('loading another document drops a pending activity', () => {
    fresh();
    s().requestActivity('TaskActivity', { x: 0, y: 0 });
    s().loadFromSchema(s().toSchema());
    expect(s().pendingActivity).toBeNull();
  });

  it('undo shows the issues of now, not the rings the snapshot was taken with', () => {
    fresh();
    const issue = { code: 'X', message: 'x', activityId: 'task-1' };
    s().applyIssues([issue]);
    s().setProblems({ errors: [issue], warnings: [] });
    s().updateActivityData('task-1', { name: 'Renamed' }); // snapshot carries the ring
    // the lint has since run on the edited document and found it clean
    s().setProblems({ errors: [], warnings: [] });
    s().applyIssues([]);
    s().undo();
    expect(s().nodes.find(n => n.id === 'task-1')!.data._issues).toBeUndefined();
  });

  it('delete cannot remove the Start node', () => {
    fresh();
    s().removeElements(['start-1', 'task-1'], []);
    expect(s().nodes.map(n => n.id)).toEqual(['start-1']);
  });
});

describe('Start guard', () => {
  it('a Start known only by its type (no flag) is protected too', () => {
    const s = () => useWorkflowStore.getState();
    s().reset();
    s().setReadOnly(false);
    s().addActivity('StartActivity', { x: 0, y: 0 });
    s().addActivity('TaskActivity', { x: 0, y: 100 });
    s().loadFromSchema({
      ...s().toSchema(),
      activities: s()
        .toSchema()
        .activities.map(a => ({ ...a, isStartActivity: false })),
    });
    s().removeElements(['start-1'], []);
    expect(s().nodes.map(n => n.id)).toEqual(['start-1', 'task-1']);
  });
});

describe('only the lone Start is protected', () => {
  const s = () => useWorkflowStore.getState();
  beforeEach(() => {
    s().reset();
    s().setReadOnly(false);
    s().addActivity('StartActivity', { x: 0, y: 0 });
    s().addActivity('StartActivity', { x: 0, y: 100 });
    s().addActivity('TaskActivity', { x: 0, y: 200 });
  });

  it('with two Starts either can be removed, by either action', () => {
    s().removeActivity('start-2');
    expect(s().nodes.map(n => n.id)).toEqual(['start-1', 'task-1']);
    s().addActivity('StartActivity', { x: 0, y: 300 }); // a free id again: start-2
    s().removeElements(['start-2'], []);
    expect(s().nodes.map(n => n.id)).toEqual(['start-1', 'task-1']);
  });

  it('with one Start left it stays, whichever way it is removed', () => {
    s().removeActivity('start-2');
    s().removeActivity('start-1');
    s().removeElements(['start-1'], []);
    expect(s().nodes.map(n => n.id)).toEqual(['start-1', 'task-1']);
  });
});

describe('round 4', () => {
  const s = () => useWorkflowStore.getState();
  const bad = [{ name: 'n', type: 'number' as const, text: '5x' }];

  it('markClean leaves the document dirty while variable rows are not valid', () => {
    s().reset();
    s().setReadOnly(false);
    s().setVariableRows(bad);
    s().markClean();
    expect(s().isDirty).toBe(true);
    s().setVariableRows([{ name: 'n', type: 'number', text: '5' }]);
    s().markClean();
    expect(s().isDirty).toBe(false);
  });

  it('one Delete cannot take every Start: the first stays', () => {
    s().reset();
    s().setReadOnly(false);
    s().addActivity('StartActivity', { x: 0, y: 0 });
    s().addActivity('StartActivity', { x: 0, y: 100 });
    s().removeElements(['start-1', 'start-2'], []);
    expect(s().nodes.map(n => n.id)).toEqual(['start-1']);
  });
});
