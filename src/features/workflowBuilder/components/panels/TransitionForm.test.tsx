import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { TransitionForm } from './TransitionForm';

const store = () => useWorkflowStore.getState();
const variableInput = () =>
  screen.getByPlaceholderText(
    'forms.placeholders.conditionBuilderVariableHint',
  ) as HTMLInputElement;

const setCondition = (edgeId: string, condition: string) =>
  store().setEdges(
    store().edges.map(e =>
      e.id === edgeId ? { ...e, data: { ...e.data, type: 'Conditional', condition } } : e,
    ),
  );

beforeEach(() => {
  store().reset();
  store().addActivity('TaskActivity', { x: 0, y: 0 });
  store().addActivity('TaskActivity', { x: 0, y: 100 });
  store().addActivity('EndActivity', { x: 300, y: 0 });
  store().addTransition({
    source: 'task-1',
    sourceHandle: null,
    target: 'end-1',
    targetHandle: null,
  });
  store().addTransition({
    source: 'task-2',
    sourceHandle: null,
    target: 'end-1',
    targetHandle: null,
  });
  const [a, b] = store().edges;
  setCondition(a.id, "alpha == 'a'");
  setCondition(b.id, "beta == 'b'");
  store().markClean();
  store().clearHistory();
});

describe('TransitionForm condition builder', () => {
  it('shows the new edge condition after switching from edge A to edge B', () => {
    const [a, b] = store().edges;
    const { rerender } = render(<TransitionForm edgeId={a.id} />);
    expect(variableInput().value).toBe('alpha');
    rerender(<TransitionForm edgeId={b.id} />);
    expect(variableInput().value).toBe('beta');
  });

  it('shows the pre-edit condition after an undo', () => {
    const [a] = store().edges;
    render(<TransitionForm edgeId={a.id} />);
    fireEvent.change(variableInput(), { target: { value: 'gamma' } });
    expect(store().edges[0].data!.condition).toBe("gamma == 'a'");
    act(() => store().undo());
    expect(store().edges[0].data!.condition).toBe("alpha == 'a'");
    expect(variableInput().value).toBe('alpha');
  });

  it('opens an unparseable single clause as raw text, untouched', () => {
    const [a] = store().edges;
    setCondition(a.id, '!isUrgent');
    render(<TransitionForm edgeId={a.id} />);
    expect(
      screen.queryByPlaceholderText('forms.placeholders.conditionBuilderVariableHint'),
    ).toBeNull();
    expect((document.querySelector('textarea') as HTMLTextAreaElement).value).toBe('!isUrgent');
    expect(store().edges[0].data!.condition).toBe('!isUrgent');
  });

  it('always allows switching from the builder to raw, even when the clause cannot be re-read', () => {
    const [a] = store().edges;
    render(<TransitionForm edgeId={a.id} />);
    fireEvent.change(variableInput(), { target: { value: 'a b' } }); // not re-readable
    const toggle = screen.getByText('forms.buttons.rawMode') as HTMLButtonElement;
    expect(toggle.disabled).toBe(false);
    fireEvent.click(toggle);
    expect(document.querySelector('textarea')).not.toBeNull();
  });

  it('typing a compound or a plain clause in raw text does not change the mode', () => {
    const [a] = store().edges;
    setCondition(a.id, '!isUrgent');
    render(<TransitionForm edgeId={a.id} />);
    const area = () => document.querySelector('textarea') as HTMLTextAreaElement;
    fireEvent.change(area(), { target: { value: 'R&&D' } });
    expect(area()).not.toBeNull();
    fireEvent.change(area(), { target: { value: "a == 'x'" } }); // now builder-readable
    expect(area()).not.toBeNull();
  });

  it('the text checkbox is off for an empty value and follows the heuristic once typed', () => {
    const [a] = store().edges;
    setCondition(a.id, '');
    render(<TransitionForm edgeId={a.id} />);
    const box = screen.getByRole('checkbox') as HTMLInputElement;
    expect(box.checked).toBe(false);
    const valueInput = screen.getByPlaceholderText('forms.placeholders.conditionBuilderValueHint');
    fireEvent.change(variableInput(), { target: { value: 'status' } });
    fireEvent.change(valueInput, { target: { value: 'open' } });
    expect(box.checked).toBe(true);
  });
});
