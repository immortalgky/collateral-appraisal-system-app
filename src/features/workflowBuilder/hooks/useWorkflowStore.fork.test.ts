import { describe, it, expect, beforeEach } from 'vitest';
import { useWorkflowStore } from './useWorkflowStore';
import { getHandleIds } from '../utils/activityHandles';
import { toReactFlow } from '../adapters/toReactFlow';
import { validateGraph } from '../utils/validateGraph';
import type { ForkProperties, TaskProperties, WorkflowSchema } from '../types';

const store = () => useWorkflowStore.getState();

beforeEach(() => {
  store().reset();
  store().setReadOnly(false);
  store().addActivity('StartActivity', { x: 0, y: 0 });
  store().addActivity('ForkActivity', { x: 100, y: 0 });
  store().addActivity('TaskActivity', { x: 200, y: 0 });
  store().addActivity('TaskActivity', { x: 200, y: 100 });
});

const node = (id: string) => store().nodes.find(n => n.id === id)!;

describe('Fork branches are source handles and write branchId', () => {
  it('a fresh Fork has two object branches and one handle per branch', () => {
    const props = node('fork-1').data.properties as ForkProperties;
    expect(props.branches).toEqual([
      { id: 'branch-1', name: 'Branch 1' },
      { id: 'branch-2', name: 'Branch 2' },
    ]);
    expect(props.forkType).toBe('all');
    expect(props.maxConcurrency).toBeUndefined(); // 0 would be rejected by the engine
    expect(getHandleIds(node('fork-1').data)).toEqual(['branch-1', 'branch-2']);
  });

  it('connecting from a branch handle writes properties.branchId (and no condition)', () => {
    store().addTransition({
      source: 'fork-1',
      sourceHandle: 'branch-2',
      target: 'task-1',
      targetHandle: null,
    });
    const edge = store().edges.at(-1)!;
    expect(edge.sourceHandle).toBe('branch-2');
    expect(edge.data).toMatchObject({
      type: 'Normal',
      condition: null,
      properties: { branchId: 'branch-2' },
    });
    const saved = store().toSchema().transitions.at(-1)!;
    expect(saved.properties).toMatchObject({ branchId: 'branch-2', _uiSourceHandle: 'branch-2' });
  });

  it('a handle that is not a branch writes no branchId; other sources never get one', () => {
    store().addTransition({
      source: 'fork-1',
      sourceHandle: 'nope',
      target: 'task-1',
      targetHandle: null,
    });
    expect(store().edges.at(-1)!.data!.properties).toEqual({});
    store().addTransition({
      source: 'start-1',
      sourceHandle: null,
      target: 'fork-1',
      targetHandle: null,
    });
    expect(store().edges.at(-1)!.data!.properties).toEqual({});
  });

  it('reconnecting to another branch moves branchId; leaving the Fork drops it', () => {
    store().addTransition({
      source: 'fork-1',
      sourceHandle: 'branch-1',
      target: 'task-1',
      targetHandle: null,
    });
    const edge = store().edges.at(-1)!;
    store().reconnectTransition(edge, {
      source: 'fork-1',
      sourceHandle: 'branch-2',
      target: 'task-1',
      targetHandle: null,
    });
    const moved = store().edges.find(e => e.id === edge.id)!;
    expect(moved.data!.properties).toMatchObject({ branchId: 'branch-2' });

    // moving only the target end keeps the branch
    store().reconnectTransition(moved, {
      source: 'fork-1',
      sourceHandle: 'branch-2',
      target: 'task-2',
      targetHandle: null,
    });
    const retargeted = store().edges.find(e => e.id === edge.id)!;
    expect(retargeted.data!.properties).toMatchObject({ branchId: 'branch-2' });

    store().reconnectTransition(retargeted, {
      source: 'task-1',
      sourceHandle: null,
      target: 'task-2',
      targetHandle: null,
    });
    const away = store().edges.find(e => e.id === edge.id)!;
    expect((away.data!.properties as Record<string, unknown>).branchId).toBeUndefined();
  });

  it('a saved Fork edge finds its port again from branchId alone (hand-authored JSON)', () => {
    const schema = store().toSchema();
    const withEdge: WorkflowSchema = {
      ...schema,
      transitions: [
        {
          id: 't',
          from: 'fork-1',
          to: 'task-1',
          condition: null,
          type: 'Normal',
          properties: { branchId: 'branch-2' },
        },
      ],
    };
    expect(toReactFlow(withEdge).edges[0].sourceHandle).toBe('branch-2');
  });
});

describe('validateGraph: Fork and Join', () => {
  const codes = (schema: WorkflowSchema) =>
    validateGraph(schema)
      .errors.map(e => e.code)
      // a task left in a branch with no way on is incidental here: the NEVER_JOINS / WITHOUT_JOIN lints have their own tests
      .filter(
        c =>
          /^(FORK|JOIN)_/.test(c) && !['FORK_BRANCH_NEVER_JOINS', 'FORK_WITHOUT_JOIN'].includes(c),
      );

  it('flags a branch without an outgoing transition, and an edge with no known branch', () => {
    store().addTransition({
      source: 'fork-1',
      sourceHandle: 'branch-1',
      target: 'task-1',
      targetHandle: null,
    });
    expect(codes(store().toSchema())).toEqual(['FORK_BRANCH_UNROUTED']);
    store().addTransition({
      source: 'fork-1',
      sourceHandle: null,
      target: 'task-2',
      targetHandle: null,
    });
    expect(codes(store().toSchema())).toContain('FORK_EDGE_BRANCH');
  });

  it('passes once every branch is routed; Join.forkId must name a Fork in the graph', () => {
    store().addTransition({
      source: 'fork-1',
      sourceHandle: 'branch-1',
      target: 'task-1',
      targetHandle: null,
    });
    store().addTransition({
      source: 'fork-1',
      sourceHandle: 'branch-2',
      target: 'task-2',
      targetHandle: null,
    });
    expect(codes(store().toSchema())).toEqual([]);

    store().addActivity('JoinActivity', { x: 300, y: 0 });
    expect(codes(store().toSchema())).toEqual(['JOIN_FORK_REQUIRED']);

    store().updateActivityData('join-1', {
      properties: { ...node('join-1').data.properties, forkId: 'task-1' } as never,
    });
    expect(codes(store().toSchema())).toEqual(['JOIN_FORK_MISSING']);

    store().updateActivityData('join-1', {
      properties: { ...node('join-1').data.properties, forkId: 'fork-1' } as never,
    });
    expect(codes(store().toSchema())).toEqual([]);
  });

  it('rejects the old vocabulary and a non-positive maxConcurrency', () => {
    store().updateActivityData('fork-1', {
      properties: {
        branches: [{ id: 'a', name: 'A' }],
        forkType: 'parallel',
        maxConcurrency: 0,
      } as never,
    });
    const c = codes(store().toSchema());
    expect(c).toContain('FORK_TYPE');
    expect(c).toContain('FORK_MAX_CONCURRENCY');
  });
});

describe('a freshly dropped Task has its ports immediately', () => {
  it('default action, decision and activityName', () => {
    const props = node('task-1').data.properties as TaskProperties;
    expect(props.activityName).toBe('Task1');
    expect(props.actions).toEqual([
      { value: 'P', label: 'Proceed', assignmentMode: 'system', movement: 'F' },
    ]);
    expect(props.decisionConditions).toEqual({ proceed: "task_1_decisionTaken == 'P'" });
    expect(getHandleIds(node('task-1').data)).toEqual(['proceed']);
  });
});

describe('validateGraph: only join type "all" is supported', () => {
  const joinCodes = () =>
    validateGraph(store().toSchema())
      .errors.filter(e => e.code === 'JOIN_VALUE')
      .map(e => e.i18n?.key);

  it.each(['any', 'first', 'majority', 'n_of_m'])('flags a stored joinType %s', joinType => {
    store().addActivity('JoinActivity', { x: 300, y: 0 });
    store().updateActivityData('join-1', {
      properties: { ...node('join-1').data.properties, forkId: 'fork-1', joinType } as never,
    });
    expect(joinCodes()).toEqual(['joinTypeOnlyAll']);
  });

  it('accepts all, and a Join with no joinType', () => {
    store().addActivity('JoinActivity', { x: 300, y: 0 });
    expect(joinCodes()).toEqual([]);
    store().updateActivityData('join-1', {
      properties: { forkId: 'fork-1' } as never,
    });
    expect(joinCodes()).toEqual([]);
  });
});

describe('validateGraph: outcome keys may not contain quotes or backslashes', () => {
  const keyErrors = () =>
    validateGraph(store().toSchema())
      .errors.filter(e => e.code === 'OUTCOME_KEY_CHARS')
      .map(e => e.i18n?.params?.key);

  it('flags a Task decision, a Switch case and an Approval decision/targetVote', () => {
    store().updateActivityData('task-1', {
      properties: { decisionConditions: { "it's": 'x', ok: 'y' } } as never,
    });
    store().addActivity('SwitchActivity', { x: 400, y: 0 });
    store().updateActivityData('switch-1', {
      properties: { expression: 'v', cases: ['say "hi"', 'fine'] } as never,
    });
    store().addActivity('ApprovalActivity', { x: 500, y: 0 });
    store().updateActivityData('approval-1', {
      properties: {
        memberSource: { type: 'inline', members: ['m'] },
        decisionConditions: { 'a"b': 'x' },
        majority: { type: 'Simple', targetVote: 'ap\\prove' },
      } as never,
    });
    expect(keyErrors().sort()).toEqual(['a"b', 'ap\\prove', "it's", 'say "hi"'].sort());
  });

  it('plain keys are fine', () => {
    expect(keyErrors()).toEqual([]);
  });
});

describe('validateGraph: published activity names are locked', () => {
  const lintLocked = (locked: Record<string, string>) =>
    validateGraph(store().toSchema(), locked).errors.filter(e => e.code === 'ACTIVITY_NAME_LOCKED');

  it('fires when a locked activity’s name differs, or the name was removed', () => {
    store().updateActivityData('task-1', {
      properties: { ...node('task-1').data.properties, activityName: 'Renamed' } as never,
    });
    const [err] = lintLocked({ 'task-1': 'Original' });
    expect(err).toMatchObject({
      activityId: 'task-1',
      i18n: { key: 'activityNameLocked', params: { current: 'Renamed', locked: 'Original' } },
    });
    store().updateActivityData('task-1', {
      properties: { ...node('task-1').data.properties, activityName: undefined } as never,
    });
    expect(lintLocked({ 'task-1': 'Original' })).toHaveLength(1); // falls back to the id: also a change
  });

  it('is quiet when the name is unchanged, for a new activity, and with no published version', () => {
    store().updateActivityData('task-1', {
      properties: { ...node('task-1').data.properties, activityName: 'Original' } as never,
    });
    expect(lintLocked({ 'task-1': 'Original' })).toEqual([]);
    expect(lintLocked({ 'some-other-activity': 'X' })).toEqual([]); // task-1 is new to the map
    expect(lintLocked({})).toEqual([]);
  });
});

describe('a published activity id is never handed out again', () => {
  it('addActivity skips ids of the locked map even when that activity was deleted', () => {
    store().removeActivity('task-2');
    useWorkflowStore.setState({ lockedActivityNames: { 'task-2': 'Old', 'task-3': 'Old3' } });
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    const ids = store().nodes.map(n => n.id);
    expect(ids).not.toContain('task-2');
    expect(ids).not.toContain('task-3');
    expect(ids.filter(id => id.startsWith('task-'))).toContain('task-4');
    useWorkflowStore.setState({ lockedActivityNames: {} });
  });
});

describe('a new Task’s default activityName never takes a locked name', () => {
  it('skips the id whose default name is locked', () => {
    store().reset();
    store().setReadOnly(false);
    useWorkflowStore.setState({ lockedActivityNames: { 'legacy-step': 'Task1' } });
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    expect(store().nodes[0].id).toBe('task-2'); // task-1 would be called "Task1", which a published step owns
    expect((store().nodes[0].data.properties as TaskProperties).activityName).toBe('Task2');
    useWorkflowStore.setState({ lockedActivityNames: {} });
  });
});

describe('validateGraph: a present activityName must be non-empty text', () => {
  const invalid = (activityName: unknown) => {
    store().updateActivityData('task-1', {
      properties: { ...node('task-1').data.properties, activityName } as never,
    });
    return validateGraph(store().toSchema())
      .errors.filter(e => e.code === 'ACTIVITY_NAME_INVALID')
      .map(e => e.i18n?.key);
  };

  it.each([[''], ['   '], [null], [5], [true], [{}]])('flags %j', value => {
    expect(invalid(value)).toEqual(['activityNameInvalid']);
  });

  it('accepts text and a missing key (the id is used)', () => {
    expect(invalid('Real')).toEqual([]);
    expect(invalid(undefined)).toEqual([]);
  });
});

describe('a new activity’s own id never equals a locked name', () => {
  it('skips an id that is itself a locked effective name', () => {
    store().reset();
    store().setReadOnly(false);
    // a published Approval with no activityName: its effective name is its id
    useWorkflowStore.setState({ lockedActivityNames: { 'old-step': 'approval-1' } });
    store().addActivity('ApprovalActivity', { x: 0, y: 0 });
    expect(store().nodes[0].id).toBe('approval-2');
    useWorkflowStore.setState({ lockedActivityNames: {} });
  });
});

describe('validateGraph: one name error per activity', () => {
  it('an invalid name is not also reported as locked', () => {
    store().updateActivityData('task-1', {
      properties: { ...node('task-1').data.properties, activityName: '  ' } as never,
    });
    const codes = validateGraph(store().toSchema(), { 'task-1': 'Original' })
      .errors.filter(e => e.activityId === 'task-1')
      .map(e => e.code)
      .filter(c => c.startsWith('ACTIVITY_NAME'));
    expect(codes).toEqual(['ACTIVITY_NAME_INVALID']);
  });
});

describe('validateGraph: effective activity names are unique', () => {
  const dupes = () =>
    validateGraph(store().toSchema())
      .errors.filter(e => e.code === 'ACTIVITY_NAME_DUPLICATE')
      .map(e => [e.activityId, e.i18n?.params?.effective, e.i18n?.params?.other]);
  const setName = (id: string, activityName: string | undefined) =>
    store().updateActivityData(id, {
      properties: { ...node(id).data.properties, activityName } as never,
    });

  it('flags the second activity of a group sharing an activityName', () => {
    setName('task-1', 'Review');
    setName('task-2', 'Review');
    expect(dupes()).toEqual([['task-2', 'Review', 'task-1']]);
  });

  it('an activityName equal to another activity’s id is a duplicate too', () => {
    setName('task-1', 'task-2'); // task-2 has its own (default) name, so only the id clash counts
    setName('task-2', undefined); // effective name = its id, task-2
    expect(dupes()).toEqual([['task-2', 'task-2', 'task-1']]);
  });

  it('distinct names, and two unnamed activities (their ids differ), are fine', () => {
    setName('task-1', 'One');
    setName('task-2', undefined);
    expect(dupes()).toEqual([]);
  });
});

describe('validateGraph: duplicate names compare like SQL Server', () => {
  const dupes = () =>
    validateGraph(store().toSchema()).errors.filter(e => e.code === 'ACTIVITY_NAME_DUPLICATE');
  const setName = (id: string, activityName: unknown) =>
    store().updateActivityData(id, {
      properties: { ...node(id).data.properties, activityName } as never,
    });

  it('ignores case and trailing spaces', () => {
    setName('task-1', 'Review');
    setName('task-2', 'review ');
    expect(dupes().map(e => e.activityId)).toEqual(['task-2']);
  });

  it('an activity whose name is already invalid is skipped', () => {
    setName('task-1', '  ');
    setName('task-2', '  ');
    expect(dupes()).toEqual([]);
  });
});

describe('validateGraph: what may run inside a Fork branch', () => {
  const inBranch = (type: string) => {
    store().reset();
    store().setReadOnly(false);
    store().addActivity('StartActivity', { x: 0, y: 0 });
    store().addActivity('ForkActivity', { x: 100, y: 0 }); // fork-1: branch-1, branch-2
    store().addActivity(type, { x: 200, y: 0 }); // the branch's activity
    store().addActivity('TaskActivity', { x: 200, y: 100 });
    store().addActivity('JoinActivity', { x: 300, y: 0 });
    store().addActivity('EndActivity', { x: 400, y: 0 });
    const id = store().nodes[2].id;
    store().updateActivityData('join-1', {
      properties: { ...node('join-1').data.properties, forkId: 'fork-1' } as never,
    });
    const link = (source: string, target: string, sourceHandle: string | null = null) =>
      store().addTransition({ source, sourceHandle, target, targetHandle: null });
    link('start-1', 'fork-1');
    link('fork-1', id, 'branch-1');
    link('fork-1', 'task-1', 'branch-2');
    link(id, 'join-1');
    link('task-1', 'join-1');
    link('join-1', 'end-1');
    return {
      id,
      errors: validateGraph(store().toSchema()).errors.filter(
        e => e.code === 'FORK_BRANCH_ACTIVITY',
      ),
    };
  };

  it.each([
    'ApprovalActivity',
    'FanOutTaskActivity',
    'MeetingActivity',
    'CompanySelectionActivity',
    'InternalFollowupSelectionActivity',
  ])('flags a %s between the Fork and its Join', type => {
    const { id, errors } = inBranch(type);
    expect(errors.map(e => e.activityId)).toEqual([id]);
    expect(errors[0].i18n).toMatchObject({
      key: 'forkBranchActivity',
      params: { type, fork: 'Fork' },
    });
  });

  it.each(['TaskActivity', 'RoutingActivity', 'IfElseActivity', 'AwaitSignalActivity'])(
    'allows a %s',
    type => {
      expect(inBranch(type).errors).toEqual([]);
    },
  );

  it('does not look past the Join: an Approval after it is fine', () => {
    store().reset();
    store().setReadOnly(false);
    [
      'StartActivity',
      'ForkActivity',
      'TaskActivity',
      'TaskActivity',
      'JoinActivity',
      'ApprovalActivity',
      'EndActivity',
    ].forEach((t, i) => store().addActivity(t, { x: i * 100, y: 0 }));
    store().updateActivityData('join-1', {
      properties: { ...node('join-1').data.properties, forkId: 'fork-1' } as never,
    });
    const link = (source: string, target: string, sourceHandle: string | null = null) =>
      store().addTransition({ source, sourceHandle, target, targetHandle: null });
    link('start-1', 'fork-1');
    link('fork-1', 'task-1', 'branch-1');
    link('fork-1', 'task-2', 'branch-2');
    link('task-1', 'join-1');
    link('task-2', 'join-1');
    link('join-1', 'approval-1');
    link('approval-1', 'end-1');
    const codes = validateGraph(store().toSchema()).errors.map(e => e.code);
    expect(codes).not.toContain('FORK_BRANCH_ACTIVITY');
  });
});

describe('validateGraph: the fork-branch walk', () => {
  const link = (source: string, target: string, sourceHandle: string | null = null) =>
    store().addTransition({ source, sourceHandle, target, targetHandle: null });
  const start = (...types: string[]) => {
    store().reset();
    store().setReadOnly(false);
    types.forEach((t, i) => store().addActivity(t, { x: i * 100, y: 0 }));
  };
  const flagged = () =>
    validateGraph(store().toSchema())
      .errors.filter(e => e.code === 'FORK_BRANCH_ACTIVITY')
      .map(e => e.activityId);

  it('a branch transition of any type (here Exception) still seeds the walk', () => {
    start('StartActivity', 'ForkActivity', 'ApprovalActivity', 'EndActivity');
    link('start-1', 'fork-1');
    link('fork-1', 'approval-1', 'branch-1');
    const edge = store().edges.find(e => e.target === 'approval-1')!;
    store().updateTransition(edge.id, { condition: null, type: 'Exception' });
    link('approval-1', 'end-1');
    expect(flagged()).toEqual(['approval-1']);
  });

  it('a nested Fork is flagged, once, and so is what hangs off it, once', () => {
    start('StartActivity', 'ForkActivity', 'ForkActivity', 'ApprovalActivity', 'EndActivity');
    link('start-1', 'fork-1');
    link('fork-1', 'fork-2', 'branch-1');
    link('fork-1', 'approval-1', 'branch-2'); // reached from the outer fork ...
    link('fork-2', 'approval-1', 'branch-1'); // ... and from the inner one
    link('approval-1', 'end-1');
    expect(flagged().sort()).toEqual(['approval-1', 'fork-2']);
  });

  it('stops at any Join, not only the matching one', () => {
    start('StartActivity', 'ForkActivity', 'JoinActivity', 'ApprovalActivity', 'EndActivity');
    link('start-1', 'fork-1');
    link('fork-1', 'join-1', 'branch-1'); // join-1 has no forkId at all
    link('join-1', 'approval-1');
    link('approval-1', 'end-1');
    expect(flagged()).toEqual([]);
  });
});

describe('addActivity avoids a default name that is already taken', () => {
  const fresh = () => {
    store().reset();
    store().setReadOnly(false);
    useWorkflowStore.setState({ lockedActivityNames: {} });
  };

  it('a node renamed to "Task2" means the next Task is task-3', () => {
    fresh();
    store().addActivity('TaskActivity', { x: 0, y: 0 }); // task-1
    store().updateActivityData('task-1', {
      properties: {
        ...(store().nodes[0].data.properties as object),
        activityName: 'Task2',
      } as never,
    });
    store().addActivity('TaskActivity', { x: 0, y: 100 });
    expect(store().nodes.map(n => n.id)).toEqual(['task-1', 'task-3']);
  });

  it('compares ignoring case and trailing spaces', () => {
    fresh();
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    store().updateActivityData('task-1', {
      properties: {
        ...(store().nodes[0].data.properties as object),
        activityName: 'task2  ',
      } as never,
    });
    store().addActivity('TaskActivity', { x: 0, y: 100 });
    expect(store().nodes[1].id).toBe('task-3');
  });
});

describe('validateGraph: duplicate names trim only ASCII spaces', () => {
  it('a name ending in a tab is not the same as one without', () => {
    store().updateActivityData('task-1', {
      properties: { ...node('task-1').data.properties, activityName: 'Review' } as never,
    });
    store().updateActivityData('task-2', {
      properties: { ...node('task-2').data.properties, activityName: 'Review\t' } as never,
    });
    expect(
      validateGraph(store().toSchema()).errors.filter(e => e.code === 'ACTIVITY_NAME_DUPLICATE'),
    ).toEqual([]);
  });
});

describe('validateGraph: the fork walk ignores what ran before the Fork, and checks the Join', () => {
  const link = (source: string, target: string, sourceHandle: string | null = null) =>
    store().addTransition({ source, sourceHandle, target, targetHandle: null });
  const build = (...types: string[]) => {
    store().reset();
    store().setReadOnly(false);
    types.forEach((t, i) => store().addActivity(t, { x: i * 100, y: 0 }));
  };
  const forkCodes = () =>
    validateGraph(store().toSchema()).errors.filter(e => /^FORK_/.test(e.code));
  const setFork = (join: string, fork: string) =>
    store().updateActivityData(join, {
      properties: { ...node(join).data.properties, forkId: fork } as never,
    });

  it('a route-back from a branch to an Approval before the Fork flags nothing', () => {
    // Start -> Approval A -> Fork -> [T (route-back to A), U] -> Join -> End
    build(
      'StartActivity',
      'ApprovalActivity',
      'ForkActivity',
      'TaskActivity',
      'TaskActivity',
      'JoinActivity',
      'EndActivity',
    );
    setFork('join-1', 'fork-1');
    link('start-1', 'approval-1');
    link('approval-1', 'fork-1', 'approve');
    link('fork-1', 'task-1', 'branch-1');
    link('fork-1', 'task-2', 'branch-2');
    link('task-1', 'approval-1', 'proceed'); // the route-back
    link('task-1', 'join-1', 'proceed');
    link('task-2', 'join-1', 'proceed');
    link('join-1', 'end-1');
    expect(forkCodes()).toEqual([]);
  });

  it('a branch of the first Fork that links to the second Fork’s Join is a mismatch', () => {
    build(
      'StartActivity',
      'ForkActivity',
      'TaskActivity',
      'TaskActivity',
      'JoinActivity',
      'ForkActivity',
      'TaskActivity',
      'TaskActivity',
      'JoinActivity',
      'EndActivity',
    );
    setFork('join-1', 'fork-1');
    setFork('join-2', 'fork-2');
    link('start-1', 'fork-1');
    link('fork-1', 'task-1', 'branch-1');
    link('fork-1', 'task-2', 'branch-2');
    link('task-1', 'join-2', 'proceed'); // wrong Join
    link('task-2', 'join-1', 'proceed');
    link('join-1', 'fork-2');
    link('fork-2', 'task-3', 'branch-1');
    link('fork-2', 'task-4', 'branch-2');
    link('task-3', 'join-2', 'proceed');
    link('task-4', 'join-2', 'proceed');
    link('join-2', 'end-1');
    const errors = forkCodes();
    expect(errors.map(e => [e.code, e.activityId])).toEqual([['FORK_JOIN_MISMATCH', 'join-2']]);
    expect(errors[0].i18n).toMatchObject({
      key: 'forkJoinMismatch',
      params: { forkId: 'fork-2', fork: 'Fork' },
    });
  });

  it('two sequential forks, each ending at its own Join, are fine', () => {
    build(
      'StartActivity',
      'ForkActivity',
      'TaskActivity',
      'TaskActivity',
      'JoinActivity',
      'ForkActivity',
      'TaskActivity',
      'TaskActivity',
      'JoinActivity',
      'EndActivity',
    );
    setFork('join-1', 'fork-1');
    setFork('join-2', 'fork-2');
    link('start-1', 'fork-1');
    link('fork-1', 'task-1', 'branch-1');
    link('fork-1', 'task-2', 'branch-2');
    link('task-1', 'join-1', 'proceed');
    link('task-2', 'join-1', 'proceed');
    link('join-1', 'fork-2');
    link('fork-2', 'task-3', 'branch-1');
    link('fork-2', 'task-4', 'branch-2');
    link('task-3', 'join-2', 'proceed');
    link('task-4', 'join-2', 'proceed');
    link('join-2', 'end-1');
    expect(forkCodes()).toEqual([]);
  });
});

describe('addActivity: locked names compare like SQL Server', () => {
  it('a locked "task1" keeps a new Task from being called "Task1"', () => {
    store().reset();
    store().setReadOnly(false);
    useWorkflowStore.setState({ lockedActivityNames: { 'legacy-step': 'task1' } });
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    expect(store().nodes[0].id).toBe('task-2');
    useWorkflowStore.setState({ lockedActivityNames: {} });
  });

  it('and an id that is a locked name in other case or with trailing spaces is skipped', () => {
    store().reset();
    store().setReadOnly(false);
    useWorkflowStore.setState({ lockedActivityNames: { 'legacy-step': 'APPROVAL-1  ' } });
    store().addActivity('ApprovalActivity', { x: 0, y: 0 });
    expect(store().nodes[0].id).toBe('approval-2');
    useWorkflowStore.setState({ lockedActivityNames: {} });
  });
});

describe('last nits', () => {
  it('a Join with a blank forkId is JOIN_FORK_REQUIRED only, not also a mismatch', () => {
    store().reset();
    store().setReadOnly(false);
    [
      'StartActivity',
      'ForkActivity',
      'TaskActivity',
      'TaskActivity',
      'JoinActivity',
      'EndActivity',
    ].forEach((t, i) => store().addActivity(t, { x: i * 100, y: 0 }));
    const link = (source: string, target: string, sourceHandle: string | null = null) =>
      store().addTransition({ source, sourceHandle, target, targetHandle: null });
    link('start-1', 'fork-1');
    link('fork-1', 'task-1', 'branch-1');
    link('fork-1', 'task-2', 'branch-2');
    link('task-1', 'join-1', 'proceed');
    link('task-2', 'join-1', 'proceed');
    link('join-1', 'end-1');
    const codes = validateGraph(store().toSchema()).errors.map(e => e.code);
    expect(codes).toContain('JOIN_FORK_REQUIRED');
    expect(codes).not.toContain('FORK_JOIN_MISMATCH');
  });

  it('a new id never differs from an existing node id only by case', () => {
    store().reset();
    store().setReadOnly(false);
    store().addActivity('TaskActivity', { x: 0, y: 0 }); // task-1
    useWorkflowStore.setState({
      nodes: store().nodes.map(n => ({ ...n, id: 'TASK-1', data: { ...n.data, id: 'TASK-1' } })),
    });
    store().addActivity('TaskActivity', { x: 0, y: 100 });
    expect(store().nodes.map(n => n.id)).toEqual(['TASK-1', 'task-2']);
  });
});
