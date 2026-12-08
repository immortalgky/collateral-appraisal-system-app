import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { ApprovalForm } from './ApprovalForm';
import { TaskForm } from './TaskForm';
import { ForkForm } from './ForkForm';
import { JoinForm } from './JoinForm';
import { DynamicPropertyForm } from './DynamicPropertyForm';
import { WorkflowVariablesEditor } from './WorkflowVariablesEditor';
import { FanOutTaskForm } from './FanOutTaskForm';
import { validateGraph } from '../../utils/validateGraph';
import type { ApprovalProperties, ForkProperties, TaskProperties } from '../../types';

// The list endpoint carries no `properties` per type: the form must not read `.length` of it.
vi.mock('../../api', () => ({
  useGetActivityTypes: () => ({
    data: [
      {
        type: 'SomethingNew',
        name: 'Something',
        description: '',
        category: '',
        icon: '',
        color: '',
      },
    ],
  }),
}));

// it queries the assignment-config API, which is not what these tests are about
vi.mock('./AssignmentCrossLinks', () => ({ AssignmentCrossLinks: () => null }));

const store = () => useWorkflowStore.getState();
const props = <T,>(id: string) => store().nodes.find(n => n.id === id)!.data.properties as T;

beforeEach(() => {
  store().reset();
  store().setReadOnly(false);
});

const input = (container: HTMLElement, name: string) =>
  container.querySelector<HTMLInputElement>(`[name="${name}"]`)!;

describe('ApprovalForm', () => {
  it('editing another field keeps inline members, quorum and targetVote', () => {
    store().addActivity('ApprovalActivity', { x: 0, y: 0 });
    store().updateActivityData('approval-1', {
      properties: {
        memberSource: { type: 'inline', members: ['alice', 'bob'] },
        quorum: { type: 'Fixed', value: 2 },
        majority: { type: 'Unanimous', targetVote: 'agree' },
        voteOptions: ['agree', 'reject', 'route_back'],
        voteMovements: { route_back: 'B' },
        decisionConditions: {},
        timeoutDuration: 'PT72H',
      } satisfies ApprovalProperties,
    });
    const { container } = render(<ApprovalForm nodeId="approval-1" />);
    expect(input(container, 'membersText').value).toBe('alice, bob');

    fireEvent.change(input(container, 'activityName'), { target: { value: 'Review' } });
    fireEvent.change(input(container, 'quorumValue'), { target: { value: '3' } });

    const p = props<ApprovalProperties>('approval-1');
    expect(p.activityName).toBe('Review');
    expect(p.memberSource).toEqual({ type: 'inline', members: ['alice', 'bob'] });
    expect(p.quorum).toEqual({ type: 'Fixed', value: 3 }); // a number, not "3"
    expect(p.majority).toEqual({ type: 'Unanimous', targetVote: 'agree' });
  });

  it('typing members writes a string[] the engine can read', () => {
    store().addActivity('ApprovalActivity', { x: 0, y: 0 });
    const { container } = render(<ApprovalForm nodeId="approval-1" />);
    fireEvent.change(input(container, 'membersText'), { target: { value: 'carol, dave' } });
    expect(props<ApprovalProperties>('approval-1').memberSource).toEqual({
      type: 'inline',
      members: ['carol', 'dave'],
    });
  });
});

describe('TaskForm', () => {
  it('Required Roles survive editing another field', () => {
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    const { container } = render(<TaskForm nodeId="task-1" />);
    fireEvent.change(input(container, 'requiredRolesText'), { target: { value: 'RM, Checker' } });
    fireEvent.change(input(container, 'activityName'), { target: { value: 'Changed' } });
    const node = store().nodes.find(n => n.id === 'task-1')!;
    expect(node.data.requiredRoles).toEqual(['RM', 'Checker']);
    expect((node.data.properties as TaskProperties).activityName).toBe('Changed');
  });

  it('a system task hides the assignment inputs', () => {
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    const { container } = render(<TaskForm nodeId="task-1" />);
    fireEvent.change(container.querySelector('[name="taskType"]')!, {
      target: { value: 'system' },
    });
    expect(props<TaskProperties>('task-1').taskType).toBe('system');
    // assignment inputs are gone for a system task
    expect(container.querySelector('[name="assigneeGroup"]')).toBeNull();
  });
});

describe('ForkForm', () => {
  it('adds a branch with a stable id; renaming it keeps the id', () => {
    store().addActivity('ForkActivity', { x: 0, y: 0 });
    const { container } = render(<ForkForm nodeId="fork-1" />);
    fireEvent.click(screen.getByText('forms.buttons.addBranch'));
    return new Promise<void>(resolve =>
      setTimeout(() => {
        const branches = props<ForkProperties>('fork-1').branches;
        expect(branches.map(b => b.id)).toEqual(['branch-1', 'branch-2', 'branch-3']);
        fireEvent.change(input(container, 'branches.2.name'), { target: { value: 'Legal' } });
        expect(props<ForkProperties>('fork-1').branches[2]).toMatchObject({
          id: 'branch-3',
          name: 'Legal',
        });
        fireEvent.change(input(container, 'maxConcurrency'), { target: { value: '2' } });
        expect(props<ForkProperties>('fork-1').maxConcurrency).toBe(2);
        resolve();
      }, 10),
    );
  });
});

describe('DynamicPropertyForm', () => {
  it('does not crash when the catalog type has no properties list', () => {
    store().addActivity('SomethingNew', { x: 0, y: 0 });
    const id = store().nodes[0].id;
    expect(() => render(<DynamicPropertyForm nodeId={id} />)).not.toThrow();
  });
});

describe('WorkflowVariablesEditor', () => {
  it('adds a typed variable to the schema and removes it again', () => {
    const { container } = render(<WorkflowVariablesEditor />);
    fireEvent.click(screen.getByText('variables.add'));
    fireEvent.change(container.querySelector('[aria-label="variables.name"]')!, {
      target: { value: 'limit' },
    });
    fireEvent.change(container.querySelector('select[aria-label="variables.type"]')!, {
      target: { value: 'number' },
    });
    fireEvent.change(container.querySelector('[aria-label="variables.value"]')!, {
      target: { value: '250' },
    });
    expect(store().workflowMeta.variables).toEqual({ limit: 250 });
    // an unreadable number is not written; the last good value stays in the document
    fireEvent.change(container.querySelector('[aria-label="variables.value"]')!, {
      target: { value: 'abc' },
    });
    expect(store().workflowMeta.variables).toEqual({ limit: 250 });
    fireEvent.click(container.querySelector('[aria-label="variables.remove"]')!);
    expect(store().workflowMeta.variables).toEqual({});
  });
});

describe('ApprovalForm outcome renames', () => {
  it('changing the approving vote or a decision key moves the edges with it', () => {
    store().addActivity('ApprovalActivity', { x: 0, y: 0 });
    store().addActivity('EndActivity', { x: 300, y: 0 });
    store().updateActivityData('approval-1', {
      properties: {
        memberSource: { type: 'inline', members: ['a'] },
        decisionConditions: { escalate: "approval_1_decision == 'escalate'" },
        voteOptions: ['approve', 'reject', 'route_back'],
        timeoutDuration: 'PT72H',
      } satisfies ApprovalProperties,
    });
    store().addTransition({
      source: 'approval-1',
      sourceHandle: 'approve',
      target: 'end-1',
      targetHandle: null,
    });
    store().addTransition({
      source: 'approval-1',
      sourceHandle: 'escalate',
      target: 'end-1',
      targetHandle: null,
    });
    const { container } = render(<ApprovalForm nodeId="approval-1" />);

    const edit = (name: string, value: string) => {
      const el = input(container, name);
      fireEvent.focus(el);
      fireEvent.change(el, { target: { value } });
      // nothing moves while typing, only when the input is left
      fireEvent.blur(el);
    };
    fireEvent.focus(input(container, 'targetVote'));
    fireEvent.change(input(container, 'targetVote'), { target: { value: 'agree' } });
    expect(store().edges[0].sourceHandle).toBe('approve');
    fireEvent.blur(input(container, 'targetVote'));
    edit('decisionConditions.0.key', 'up');

    const handles = store().edges.map(e => [e.sourceHandle, e.data!.condition]);
    expect(handles).toEqual([
      ['agree', "decision == 'agree'"],
      ['up', "decision == 'up'"],
    ]);
  });
});

describe('JoinForm join type', () => {
  const optionsOf = (container: HTMLElement) =>
    [...container.querySelectorAll('[name="joinType"] option')].map(
      o => (o as HTMLOptionElement).value,
    );

  it('offers only "all"', () => {
    store().addActivity('JoinActivity', { x: 0, y: 0 });
    const { container } = render(<JoinForm nodeId="join-1" />);
    expect(optionsOf(container)).toEqual(['all']);
  });

  it('still shows a stored legacy value instead of silently rewriting it', () => {
    store().addActivity('JoinActivity', { x: 0, y: 0 });
    store().updateActivityData('join-1', {
      properties: { forkId: 'f', joinType: 'majority' } as never,
    });
    const { container } = render(<JoinForm nodeId="join-1" />);
    expect(optionsOf(container)).toEqual(['all', 'majority']);
    expect(input(container, 'joinType').value).toBe('majority');
  });
});

describe('ApprovalForm: an emptied approving vote is the default one', () => {
  function setup() {
    store().addActivity('ApprovalActivity', { x: 0, y: 0 });
    store().addActivity('EndActivity', { x: 300, y: 0 });
    store().updateActivityData('approval-1', {
      properties: {
        memberSource: { type: 'inline', members: ['a'] },
        decisionConditions: {},
        voteOptions: ['approve', 'reject', 'route_back'],
        timeoutDuration: 'PT72H',
      } satisfies ApprovalProperties,
    });
    store().addTransition({
      source: 'approval-1',
      sourceHandle: 'approve',
      target: 'end-1',
      targetHandle: null,
    });
    return render(<ApprovalForm nodeId="approval-1" />).container;
  }
  const visit = (el: HTMLInputElement, value: string) => {
    fireEvent.focus(el);
    fireEvent.change(el, { target: { value } });
    fireEvent.blur(el);
  };

  it('leaving it empty renames nothing', () => {
    const container = setup();
    visit(input(container, 'targetVote'), '');
    expect(store().edges[0].sourceHandle).toBe('approve');
    expect(store().edges[0].data!.condition).toBe("decision == 'approve'");
  });

  it('emptied, left, then typed on a later visit: the edge still follows approve -> agree', () => {
    const container = setup();
    visit(input(container, 'targetVote'), '');
    visit(input(container, 'targetVote'), 'agree');
    expect(store().edges[0].sourceHandle).toBe('agree');
    expect(store().edges[0].data!.condition).toBe("decision == 'agree'");
  });
});

describe('a published activity name is locked', () => {
  const lock = (names: Record<string, string>) =>
    useWorkflowStore.setState({ lockedActivityNames: names });
  const nameInput = (c: HTMLElement) => c.querySelector<HTMLInputElement>('[name="activityName"]')!;
  const setName = (id: string, activityName: string) =>
    store().updateActivityData(id, {
      properties: {
        ...(store().nodes.find(n => n.id === id)!.data.properties as object),
        activityName,
      } as never,
    });
  const forms = [
    ['task-1', (id: string) => <TaskForm nodeId={id} />],
    ['approval-1', (id: string) => <ApprovalForm nodeId={id} />],
    ['fan-out-task-1', (id: string) => <FanOutTaskForm nodeId={id} />],
  ] as const;
  beforeEach(() => {
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    store().addActivity('ApprovalActivity', { x: 0, y: 100 });
    store().addActivity('FanOutTaskActivity', { x: 0, y: 200 });
  });

  it('read-only (with the hint) while it equals the locked name, editable when unlocked', () => {
    for (const [id, form] of forms) {
      lock({});
      const free = render(form(id));
      expect(nameInput(free.container).readOnly, `${id} unlocked`).toBe(false);
      free.unmount();

      setName(id, 'Fixed');
      lock({ [id]: 'Fixed' });
      const locked = render(form(id));
      expect(nameInput(locked.container).readOnly, `${id} locked`).toBe(true);
      expect(locked.getAllByText('forms.hints.activityNameLocked')).toHaveLength(1);
      expect(input(locked.container, 'name').readOnly).toBe(false); // display name stays editable
      locked.unmount();
    }
    lock({});
  });

  it('an unnamed activity is locked at its id (the engine falls back to it)', () => {
    store().updateActivityData('task-1', {
      properties: {
        ...(store().nodes[0].data.properties as object),
        activityName: undefined,
      } as never,
    });
    lock({ 'task-1': 'task-1' });
    const { container } = render(<TaskForm nodeId="task-1" />);
    expect(nameInput(container).readOnly).toBe(true);
    lock({});
  });

  it('a draft that already differs stays editable, says what it must be, and can be restored', () => {
    for (const [id, form] of forms) {
      setName(id, 'Changed');
      lock({ [id]: 'Fixed' });
      const { container, getByText, getAllByText, unmount } = render(form(id));
      expect(nameInput(container).readOnly, id).toBe(false);
      expect(getAllByText('forms.hints.activityNameMustBe').length, id).toBeGreaterThan(0);
      fireEvent.click(getByText('forms.buttons.restoreActivityName'));
      expect(
        (store().nodes.find(n => n.id === id)!.data.properties as { activityName: string })
          .activityName,
        id,
      ).toBe('Fixed');
      unmount();
      // and it is locked again now
      const again = render(form(id));
      expect(nameInput(again.container).readOnly, id).toBe(true);
      again.unmount();
    }
    lock({});
  });

  it('a locked input keeps its value through an unrelated edit', () => {
    setName('task-1', 'Fixed');
    lock({ 'task-1': 'Fixed' });
    const { container } = render(<TaskForm nodeId="task-1" />);
    fireEvent.change(input(container, 'description'), { target: { value: 'x' } });
    expect(
      (store().nodes.find(n => n.id === 'task-1')!.data.properties as TaskProperties).activityName,
    ).toBe('Fixed');
    lock({});
  });
});

describe('activityName is never written empty', () => {
  const nameOf = (id: string) =>
    (store().nodes.find(n => n.id === id)!.data.properties as { activityName?: string })
      .activityName;

  it('clearing the input leaves the key out (the engine uses the id) and shows the id as placeholder', () => {
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    const { container } = render(<TaskForm nodeId="task-1" />);
    const el = container.querySelector<HTMLInputElement>('[name="activityName"]')!;
    expect(el.placeholder).toBe('task-1');
    fireEvent.change(el, { target: { value: '' } });
    expect(nameOf('task-1')).toBeUndefined();
    fireEvent.change(el, { target: { value: '   ' } });
    expect(nameOf('task-1')).toBeUndefined();
    fireEvent.change(el, { target: { value: 'Named' } });
    expect(nameOf('task-1')).toBe('Named');
    // padded text is tidied when the field is left, in the input and in the store
    fireEvent.change(el, { target: { value: '  Padded  ' } });
    fireEvent.blur(el);
    expect(el.value).toBe('Padded');
    expect(nameOf('task-1')).toBe('Padded');
  });

  it('restoring a lock whose name is the id removes the key', () => {
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    useWorkflowStore.setState({ lockedActivityNames: { 'task-1': 'task-1' } }); // published without a name
    const { getByText } = render(<TaskForm nodeId="task-1" />); // the draft says "Task1"
    fireEvent.click(getByText('forms.buttons.restoreActivityName'));
    expect(nameOf('task-1')).toBeUndefined();
    useWorkflowStore.setState({ lockedActivityNames: {} });
  });
});

describe('a locked name with trailing space is kept exactly', () => {
  it('editing another field does not trim it, and the lint stays clean', () => {
    store().addActivity('TaskActivity', { x: 0, y: 0 });
    store().updateActivityData('task-1', {
      properties: {
        ...(store().nodes[0].data.properties as object),
        activityName: 'Review ',
      } as never,
    });
    useWorkflowStore.setState({ lockedActivityNames: { 'task-1': 'Review ' } });
    const { container } = render(<TaskForm nodeId="task-1" />);
    fireEvent.change(input(container, 'description'), { target: { value: 'edited' } });
    const el = container.querySelector<HTMLInputElement>('[name="activityName"]')!;
    fireEvent.focus(el);
    fireEvent.blur(el); // leaving the (read-only) field must not trim either
    expect((store().nodes[0].data.properties as { activityName: string }).activityName).toBe(
      'Review ',
    );
    const errors = validateGraph(store().toSchema(), { 'task-1': 'Review ' }).errors;
    expect(errors.filter(e => e.code.startsWith('ACTIVITY_NAME'))).toEqual([]);
    useWorkflowStore.setState({ lockedActivityNames: {} });
  });
});
