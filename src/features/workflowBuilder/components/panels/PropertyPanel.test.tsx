import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { PropertyPanel } from './PropertyPanel';

vi.mock('./AssignmentCrossLinks', () => ({ AssignmentCrossLinks: () => null }));
vi.mock('../../api', () => ({ useGetActivityTypes: () => ({ data: [] }) }));

const store = () => useWorkflowStore.getState();

beforeEach(() => {
  store().reset();
  store().setReadOnly(false);
  store().addActivity('TaskActivity', { x: 0, y: 0 }); // task-1
  store().addActivity('TaskActivity', { x: 0, y: 100 }); // task-2
  store().addActivity('EndActivity', { x: 300, y: 0 });
  // Same number of decisions, one key differs. task-2 still has an edge on 'z' (a key it no longer
  // has, which is task-1's): a stale form would read the key switch as the rename z -> y.
  store().updateActivityData('task-1', {
    properties: {
      decisionConditions: { a: "task_1_decisionTaken == 'A'", z: "task_1_decisionTaken == 'Z'" },
    } as never,
  });
  store().updateActivityData('task-2', {
    properties: {
      decisionConditions: { a: "task_2_decisionTaken == 'A'", y: "task_2_decisionTaken == 'Y'" },
    } as never,
  });
  store().addTransition({
    source: 'task-2',
    sourceHandle: 'y',
    target: 'end-1',
    targetHandle: null,
  });
  store().setEdges(
    store().edges.map(e => ({
      ...e,
      sourceHandle: 'z',
      data: { ...e.data, condition: "decision == 'z'" },
    })),
  );
  store().markClean();
  store().clearHistory();
});

describe('PropertyPanel', () => {
  it('selecting another Task or Routing node does not rewrite edges or dirty the document', () => {
    store().selectNode('task-1');
    render(<PropertyPanel />);
    act(() => store().selectNode('task-2'));
    act(() => store().selectNode('task-1'));
    act(() => store().selectNode('task-2'));
    expect(store().isDirty).toBe(false);
    expect(store().edges[0].sourceHandle).toBe('z');
    expect(store().edges[0].data!.condition).toBe("decision == 'z'");
  });

  it('does not dirty a read-only document either', () => {
    store().setReadOnly(true);
    store().selectNode('task-1');
    render(<PropertyPanel readOnly />);
    act(() => store().selectNode('task-2'));
    expect(store().isDirty).toBe(false);
  });
});

describe('PropertyPanel activity id', () => {
  it('shows the id and its decision variable as plain text with copy buttons, not as an input', () => {
    store().selectNode('task-1');
    const { container, getByText, getAllByRole } = render(<PropertyPanel />);
    expect(getByText('task-1')).toBeTruthy();
    expect(getByText('task_1_decisionTaken')).toBeTruthy();
    expect(container.querySelector('input[value="task-1"]')).toBeNull();
    expect(
      getAllByRole('button').filter(b => b.getAttribute('aria-label')?.startsWith('panelV2.copy')),
    ).toHaveLength(2);
  });
});

describe('PropertyPanel Delete for a Start', () => {
  it('the only Start has no Delete button; with a second Start both do', () => {
    store().addActivity('StartActivity', { x: 0, y: 300 }); // start-1
    store().selectNode('start-1');
    const view = render(<PropertyPanel />);
    expect(view.queryByText('panel.deleteActivity')).toBeNull();
    act(() => store().addActivity('StartActivity', { x: 0, y: 400 })); // start-2, selected
    expect(view.queryByText('panel.deleteActivity')).not.toBeNull();
    act(() => store().selectNode('start-1'));
    expect(view.queryByText('panel.deleteActivity')).not.toBeNull();
  });
});
