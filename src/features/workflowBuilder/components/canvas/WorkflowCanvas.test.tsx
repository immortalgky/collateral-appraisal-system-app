import { describe, it, expect, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { WorkflowCanvas } from './WorkflowCanvas';

const store = () => useWorkflowStore.getState();

let deleteElements: ReturnType<typeof useReactFlow>['deleteElements'];
function Grab() {
  deleteElements = useReactFlow().deleteElements;
  return null;
}

beforeEach(() => {
  store().reset();
  store().setReadOnly(false);
  store().addActivity('StartActivity', { x: 0, y: 0 });
  store().addActivity('TaskActivity', { x: 300, y: 0 });
  store().addTransition({
    source: 'start-1',
    sourceHandle: null,
    target: 'task-1',
    targetHandle: null,
  });
  store().markClean();
  store().clearHistory();
  render(
    <ReactFlowProvider>
      <div style={{ width: 800, height: 400 }}>
        <WorkflowCanvas />
        <Grab />
      </div>
    </ReactFlowProvider>,
  );
});

/** What the Delete key runs: React Flow decides what goes, then asks onBeforeDelete. */
describe('WorkflowCanvas delete', () => {
  it('deleting the Start leaves the node and the edges on it alone: not dirty, no history', async () => {
    await act(async () => {
      await deleteElements({ nodes: [{ id: 'start-1' }] });
    });
    expect(store().nodes.map(n => n.id)).toEqual(['start-1', 'task-1']);
    expect(store().edges).toHaveLength(1);
    expect(store().isDirty).toBe(false);
    expect(store().past).toHaveLength(0);
  });

  it('a second Start can be deleted: only the lone Start is protected', async () => {
    await act(async () => {
      store().addActivity('StartActivity', { x: 0, y: 200 }); // start-2
    });
    await act(async () => {
      await deleteElements({ nodes: [{ id: 'start-2' }] });
    });
    expect(store().nodes.map(n => n.id)).toEqual(['start-1', 'task-1']);
    // and with one Start left, it is protected again
    await act(async () => {
      await deleteElements({ nodes: [{ id: 'start-1' }] });
    });
    expect(store().nodes.map(n => n.id)).toEqual(['start-1', 'task-1']);
  });

  it('the store guard alone also keeps the Start edges when the delete lists them', () => {
    store().removeElements(
      ['start-1'],
      store().edges.map(e => e.id),
    );
    expect(store().nodes.map(n => n.id)).toEqual(['start-1', 'task-1']);
    expect(store().edges).toHaveLength(1);
  });

  it('a selected edge on its own can still be deleted', () => {
    store().removeElements(
      [],
      store().edges.map(e => e.id),
    );
    expect(store().edges).toHaveLength(0);
  });

  it('deleting a Task removes it with its edge, in one step', async () => {
    await act(async () => {
      await deleteElements({ nodes: [{ id: 'task-1' }] });
    });
    expect(store().nodes.map(n => n.id)).toEqual(['start-1']);
    expect(store().edges).toHaveLength(0);
    expect(store().past).toHaveLength(1);
  });
});
