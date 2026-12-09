import { describe, it, expect, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { Position, ReactFlowProvider, type EdgeProps } from '@xyflow/react';
import { useWorkflowStore } from '../../../hooks/useWorkflowStore';
import { DraggableEdge } from './DraggableEdge';

const store = () => useWorkflowStore.getState();

function mount() {
  store().reset();
  store().setReadOnly(false);
  store().addActivity('TaskActivity', { x: 0, y: 0 });
  store().addActivity('EndActivity', { x: 400, y: 0 });
  store().addTransition({
    source: 'task-1',
    sourceHandle: 'proceed',
    target: 'end-1',
    targetHandle: null,
  });
  const edge = store().edges[0];
  const withWaypoint = {
    ...edge,
    data: { ...edge.data, properties: { _uiWaypoints: [{ x: 200, y: 100 }] } },
  };
  store().setEdges([withWaypoint]);
  store().markClean();
  store().clearHistory();
  // React Flow does not lay out in happy-dom, so the edge is rendered on its own
  const props = {
    id: edge.id,
    source: 'task-1',
    target: 'end-1',
    sourceX: 0,
    sourceY: 0,
    targetX: 400,
    targetY: 0,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    data: withWaypoint.data,
  } as unknown as EdgeProps;
  return render(
    <ReactFlowProvider>
      <svg>
        <DraggableEdge {...props} />
      </svg>
    </ReactFlowProvider>,
  );
}

beforeEach(() => document.body.replaceChildren());

describe('DraggableEdge waypoint', () => {
  it('a click without moving changes nothing: not dirty, no undo step', () => {
    const { container } = mount();
    const dot = container.querySelector('circle')!;
    fireEvent.mouseDown(dot, { clientX: 200, clientY: 100 });
    fireEvent.mouseUp(document);
    expect(store().isDirty).toBe(false);
    expect(store().past).toHaveLength(0);
  });

  it('a real drag takes one undo step and moves the waypoint', () => {
    const { container } = mount();
    const dot = container.querySelector('circle')!;
    fireEvent.mouseDown(dot, { clientX: 200, clientY: 100 });
    fireEvent.mouseMove(document, { clientX: 230, clientY: 130 });
    fireEvent.mouseMove(document, { clientX: 260, clientY: 160 });
    fireEvent.mouseUp(document);
    expect(store().isDirty).toBe(true);
    expect(store().past).toHaveLength(1);
    const wps = store().edges[0].data!.properties as { _uiWaypoints: { x: number; y: number }[] };
    expect(wps._uiWaypoints[0]).not.toEqual({ x: 200, y: 100 });
    store().undo();
    expect((store().edges[0].data!.properties as typeof wps)._uiWaypoints[0]).toEqual({
      x: 200,
      y: 100,
    });
  });
});
