import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useWorkflowStore } from './useWorkflowStore';
import { useOutcomeRename } from './useOutcomeRename';

const store = () => useWorkflowStore.getState();
const edgeTo = (target: string) => store().edges.find(e => e.target === target)!;

/** Drives the hook like a form row: focus, type (setting what the form would hold), blur. */
function rowEditor(
  nodeId: string,
  initialKeys: string[],
  onRename?: (o: string, n: string) => void,
) {
  const keys = { current: [...initialKeys] };
  const { result } = renderHook(() => useOutcomeRename(nodeId, () => keys.current, onRename));
  return {
    keys,
    focus: (i: number) => act(() => result.current(i).onFocus()),
    type: (i: number, text: string) => {
      keys.current = keys.current.map((k, j) => (j === i ? text : k));
    },
    blur: (i: number) => act(() => result.current(i).onBlur()),
    edit: function (i: number, ...texts: string[]) {
      this.focus(i);
      texts.forEach(t => this.type(i, t));
      this.blur(i);
    },
  };
}

function seedTask(keys: Record<string, string>, wired: string[]) {
  store().reset();
  store().setReadOnly(false);
  store().addActivity('TaskActivity', { x: 0, y: 0 }); // task-1
  wired.forEach((_, i) => store().addActivity('EndActivity', { x: 300, y: i * 100 })); // end-1..
  store().updateActivityData('task-1', { properties: { decisionConditions: keys } as never });
  wired.forEach((h, i) =>
    store().addTransition({
      source: 'task-1',
      sourceHandle: h,
      target: `end-${i + 1}`,
      targetHandle: null,
    }),
  );
  store().markClean();
  store().clearHistory();
}

const clause = (key: string) => `decision == '${key}'`;

beforeEach(() => seedTask({ a: "x == 'A'", b: "x == 'B'" }, ['a']));

describe('rename on blur', () => {
  it('moves the handle and the clause once the input is left', () => {
    const row = rowEditor('task-1', ['a', 'b']);
    row.edit(0, 'x');
    expect(edgeTo('end-1').sourceHandle).toBe('x');
    expect(edgeTo('end-1').data!.condition).toBe(clause('x'));
  });

  it('nothing moves while typing', () => {
    const row = rowEditor('task-1', ['a', 'b']);
    row.focus(0);
    row.type(0, 'xy');
    expect(edgeTo('end-1').sourceHandle).toBe('a');
  });

  it('clear, then type, then blur: the edges follow the new name', () => {
    const row = rowEditor('task-1', ['a', 'b']);
    row.edit(0, '', 'n');
    expect(edgeTo('end-1').sourceHandle).toBe('n');
    expect(edgeTo('end-1').data!.condition).toBe(clause('n'));
  });

  it('left empty, or a name another row has: nothing moves (the lint shows it)', () => {
    const row = rowEditor('task-1', ['a', 'b']);
    row.edit(0, '');
    expect(edgeTo('end-1').sourceHandle).toBe('a');
    row.edit(0, 'b');
    expect(edgeTo('end-1').sourceHandle).toBe('a');
  });

  it('Enter renames like a blur, and the following blur does not rename twice', () => {
    const keys = { current: ['a', 'b'] };
    const { result } = renderHook(() => useOutcomeRename('task-1', () => keys.current));
    act(() => result.current(0).onFocus());
    keys.current = ['x', 'b'];
    const preventDefault = vi.fn();
    act(() => result.current(0).onKeyDown({ key: 'Enter', preventDefault } as never));
    expect(preventDefault).toHaveBeenCalled();
    expect(edgeTo('end-1').sourceHandle).toBe('x');
    act(() => result.current(0).onBlur());
    expect(edgeTo('end-1').sourceHandle).toBe('x');
  });

  it('a blur with no focus session does nothing', () => {
    const row = rowEditor('task-1', ['a', 'b']);
    row.type(0, 'x');
    row.blur(0);
    expect(edgeTo('end-1').sourceHandle).toBe('a');
  });
});

describe('fixed handles and other outcomes are never taken over', () => {
  it('Approval: typing through route_back on the way to route_back_2 never moves the route_back edge', () => {
    store().reset();
    store().setReadOnly(false);
    store().addActivity('ApprovalActivity', { x: 0, y: 0 }); // approval-1
    store().addActivity('EndActivity', { x: 300, y: 0 });
    store().addActivity('EndActivity', { x: 300, y: 100 });
    store().updateActivityData('approval-1', {
      properties: {
        memberSource: { type: 'inline', members: ['m'] },
        decisionConditions: { foo: "approval_1_decision == 'foo'" },
        voteOptions: ['approve', 'reject', 'route_back'],
      } as never,
    });
    store().addTransition({
      source: 'approval-1',
      sourceHandle: 'route_back',
      target: 'end-1',
      targetHandle: null,
    });
    store().addTransition({
      source: 'approval-1',
      sourceHandle: 'foo',
      target: 'end-2',
      targetHandle: null,
    });
    // rows: [approving vote, ...decision keys]
    const row = rowEditor('approval-1', ['approve', 'foo']);

    row.edit(1, 'route_back'); // a fixed handle: no rename
    expect(edgeTo('end-1').sourceHandle).toBe('route_back');
    expect(edgeTo('end-2').sourceHandle).toBe('foo');

    // a fresh editing session from the original keys: typed through route_back, finished elsewhere
    rowEditor('approval-1', ['approve', 'foo']).edit(1, 'route', 'route_back', 'route_back_2');
    expect(edgeTo('end-1').sourceHandle).toBe('route_back');
    expect(edgeTo('end-2').sourceHandle).toBe('route_back_2');
  });

  it('Switch: retyping an unwired case never adopts the wired default', () => {
    store().reset();
    store().setReadOnly(false);
    store().addActivity('SwitchActivity', { x: 0, y: 0 }); // switch-1
    store().addActivity('EndActivity', { x: 300, y: 0 });
    store().updateActivityData('switch-1', {
      properties: { expression: 'v', cases: ['A', 'B'] } as never,
    });
    store().addTransition({
      source: 'switch-1',
      sourceHandle: 'default',
      target: 'end-1',
      targetHandle: null,
    });
    store().markClean();
    const row = rowEditor('switch-1', ['A', 'B']);
    row.edit(1, 'C');
    expect(edgeTo('end-1').sourceHandle).toBe('default');
    expect(edgeTo('end-1').data!.condition).toBe("case == 'default'");
    row.edit(1, 'default'); // a fixed handle too
    expect(edgeTo('end-1').sourceHandle).toBe('default');
  });

  it('rows [route_back, reject]: row 2 typed to route_back_ext_admin moves only row 2', () => {
    seedTask({ route_back: "x == 'B'", reject: "x == 'R'" }, ['route_back', 'reject']);
    const row = rowEditor('task-1', ['route_back', 'reject']);
    row.edit(1, 'r', 'route_back', 'route_back_ext_admin');
    expect(edgeTo('end-1').sourceHandle).toBe('route_back');
    expect(edgeTo('end-2').sourceHandle).toBe('route_back_ext_admin');
    expect(edgeTo('end-2').data!.condition).toBe(clause('route_back_ext_admin'));
  });

  it('renameOutcome itself refuses a name that already carries this node’s edges', () => {
    seedTask({ a: "x == 'A'", b: "x == 'B'" }, ['a', 'b']);
    store().renameOutcome('task-1', 'b', 'a');
    expect(edgeTo('end-1').sourceHandle).toBe('a');
    expect(edgeTo('end-2').sourceHandle).toBe('b');
    expect(store().isDirty).toBe(false);
  });
});

describe('store: renameOutcome', () => {
  it('is a no-op (not dirty, no undo step) when nothing carries the old name', () => {
    store().renameOutcome('task-1', 'ghost', 'other');
    expect(store().isDirty).toBe(false);
    expect(store().past).toHaveLength(0);
  });

  it('does nothing in read-only mode', () => {
    store().setReadOnly(true);
    store().renameOutcome('task-1', 'a', 'x');
    expect(edgeTo('end-1').sourceHandle).toBe('a');
    expect(store().isDirty).toBe(false);
  });
});

describe('undo after a blur rename', () => {
  afterEach(() => vi.useRealTimers());

  const keysOf = () =>
    Object.keys(
      (
        store().nodes.find(n => n.id === 'task-1')!.data.properties as {
          decisionConditions: object;
        }
      ).decisionConditions,
    );

  // what the form does while typing: it commits the activity data
  const commitKey = (to: string) =>
    store().updateActivityData('task-1', {
      properties: {
        decisionConditions: { [to]: "x == 'A'", b: "x == 'B'" },
      } as never,
    });

  it.each([
    ['right away', 0],
    ['after the typing window has passed', 5000],
  ])('restores both the key and the edge (%s)', (_label, pauseMs) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000_000);
    const row = rowEditor('task-1', ['a', 'b']);
    row.focus(0);
    commitKey('x');
    row.type(0, 'x');
    vi.setSystemTime(1_000_000 + pauseMs);
    row.blur(0);
    expect(edgeTo('end-1').sourceHandle).toBe('x');

    act(() => store().undo());
    expect(keysOf()).toEqual(['a', 'b']);
    expect(edgeTo('end-1').sourceHandle).toBe('a');
    expect(edgeTo('end-1').data!.condition).toBe(clause('a'));
  });
});

describe('undo after typing with pauses', () => {
  afterEach(() => vi.useRealTimers());

  it('type, pause past the window, type, blur: one undo restores the key and the edges', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000_000);
    const row = rowEditor('task-1', ['a', 'b']);
    const commit = (key: string) =>
      store().updateActivityData('task-1', {
        properties: { decisionConditions: { [key]: "x == 'A'", b: "x == 'B'" } } as never,
      });
    row.focus(0);
    row.type(0, 'x');
    commit('x');
    vi.setSystemTime(1_005_000); // longer than the coalescing window: the next keystroke is a new step
    row.type(0, 'xy');
    commit('xy');
    expect(store().past.length).toBeGreaterThan(1);
    row.blur(0);
    expect(edgeTo('end-1').sourceHandle).toBe('xy');

    act(() => store().undo()); // ONE undo
    const props = store().nodes.find(n => n.id === 'task-1')!.data.properties as {
      decisionConditions: object;
    };
    expect(Object.keys(props.decisionConditions)).toEqual(['a', 'b']);
    expect(edgeTo('end-1').sourceHandle).toBe('a');
    expect(edgeTo('end-1').data!.condition).toBe(clause('a'));
  });
});

describe('a refused rename leaves everything as typed', () => {
  it('Routing: the default decision is not moved when the new name already carries edges', () => {
    store().reset();
    store().setReadOnly(false);
    store().addActivity('RoutingActivity', { x: 0, y: 0 }); // routing-1
    store().addActivity('EndActivity', { x: 300, y: 0 });
    store().updateActivityData('routing-1', {
      properties: {
        routingConditions: { a: 'v == 1', b: 'v == 2' },
        defaultDecision: 'a',
      } as never,
    });
    store().addTransition({
      source: 'routing-1',
      sourceHandle: 'a',
      target: 'end-1',
      targetHandle: null,
    });
    // an edge still on 'zzz', a name no row has now (left behind by an earlier edit)
    store().setEdges(
      store().edges.map(e => ({
        ...e,
        sourceHandle: 'zzz',
        data: { ...e.data, condition: clause('zzz') },
      })),
    );
    store().addTransition({
      source: 'routing-1',
      sourceHandle: 'a',
      target: 'end-1',
      targetHandle: null,
    });
    store().markClean();
    store().clearHistory();

    const onRename = vi.fn();
    const row = rowEditor('routing-1', ['a', 'b'], onRename);
    expect(store().renameOutcome('routing-1', 'a', 'zzz')).toBe(false);
    row.edit(0, 'zzz');
    expect(onRename).not.toHaveBeenCalled();
    const routing = store().nodes.find(n => n.id === 'routing-1')!.data.properties as {
      defaultDecision: string;
    };
    expect(routing.defaultDecision).toBe('a');
    expect(store().edges.map(e => e.sourceHandle)).toEqual(['zzz', 'a']);
    expect(store().isDirty).toBe(false);
  });
});

describe('undo fold goes back to the document at focus', () => {
  afterEach(() => vi.useRealTimers());

  const commit = (key: string) =>
    store().updateActivityData('task-1', {
      properties: { decisionConditions: { [key]: "x == 'A'", b: "x == 'B'" } } as never,
    });
  const keysOf = () =>
    Object.keys(
      (
        store().nodes.find(n => n.id === 'task-1')!.data.properties as {
          decisionConditions: object;
        }
      ).decisionConditions,
    );

  it('near the 50-step cap, several pauses, one undo', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000_000);
    const filler = {
      nodes: store().nodes,
      edges: store().edges,
      workflowMeta: store().workflowMeta,
    };
    useWorkflowStore.setState({ past: Array(48).fill(filler) });
    const row = rowEditor('task-1', ['a', 'b']);
    row.focus(0);
    let t = 1_000_000;
    for (const key of ['x', 'xy', 'xyz', 'xyzw']) {
      t += 5_000; // each keystroke starts a new step
      vi.setSystemTime(t);
      row.type(0, key);
      commit(key);
    }
    expect(store().past.length).toBe(50); // the cap has already dropped the oldest
    row.blur(0);
    expect(edgeTo('end-1').sourceHandle).toBe('xyzw');
    act(() => store().undo());
    expect(keysOf()).toEqual(['a', 'b']);
    expect(edgeTo('end-1').sourceHandle).toBe('a');
    expect(edgeTo('end-1').data!.condition).toBe(clause('a'));
  });

  it('a name edit right before the key typing is not folded into the rename step', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000_000);
    store().updateActivityData('task-1', { name: 'Renamed' }); // same history key as the key typing
    vi.setSystemTime(1_000_100);
    const row = rowEditor('task-1', ['a', 'b']);
    row.focus(0);
    vi.setSystemTime(1_000_200);
    row.type(0, 'x');
    commit('x'); // within 800ms of the name edit
    vi.setSystemTime(1_010_000);
    row.type(0, 'xy');
    commit('xy');
    row.blur(0);
    expect(edgeTo('end-1').sourceHandle).toBe('xy');
    act(() => store().undo());
    expect(keysOf()).toEqual(['a', 'b']);
    expect(edgeTo('end-1').sourceHandle).toBe('a');
    // the earlier name edit is a separate, still-undoable step
    expect(store().nodes.find(n => n.id === 'task-1')!.data.name).toBe('Renamed');
    act(() => store().undo());
    expect(store().nodes.find(n => n.id === 'task-1')!.data.name).not.toBe('Renamed');
  });
});

describe('quotes and backslashes in outcome keys', () => {
  it.each([["it's"], ['say "hi"'], ['a\\b']])(
    'a rename to %s is blocked on blur and in the store',
    key => {
      const row = rowEditor('task-1', ['a', 'b']);
      row.edit(0, key);
      expect(edgeTo('end-1').sourceHandle).toBe('a');
      expect(store().renameOutcome('task-1', 'a', key)).toBe(false);
      expect(store().isDirty).toBe(false);
    },
  );
});
