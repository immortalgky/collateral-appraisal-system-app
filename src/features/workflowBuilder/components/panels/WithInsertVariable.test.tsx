import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { SwitchForm } from './SwitchForm';
import { WithInsertVariable } from './WithInsertVariable';
import { useVariableHints } from './VariableHints';
import { renderHook } from '@testing-library/react';

const store = () => useWorkflowStore.getState();
const INSERT = 'forms.variables.insert ▾';

beforeEach(() => {
  store().reset();
  store().setReadOnly(false);
  store().addActivity('TaskActivity', { x: 0, y: 0 }, { id: 'task-1', name: 'Maker' });
  store().updateMeta({ variables: { amount: 0 } });
});

describe('useVariableHints', () => {
  it('says whose variable each name is', () => {
    const { result } = renderHook(() => useVariableHints());
    const by = Object.fromEntries(result.current.map(h => [h.name, h.source]));
    expect(by.amount).toBe('forms.variables.sourceVariable');
    expect(by.task_1_decisionTaken).toBe('forms.variables.sourceTask');
    expect(by.decision).toBe('forms.variables.sourceEngine');
  });
});

describe('WithInsertVariable', () => {
  const setup = (value: string) => {
    const onChange = vi.fn();
    render(
      <WithInsertVariable>
        <input aria-label="expr" defaultValue={value} onChange={onChange} />
      </WithInsertVariable>,
    );
    const input = screen.getByLabelText('expr') as HTMLInputElement;
    return { input, onChange };
  };
  const insertAmount = () => {
    fireEvent.click(screen.getByText(INSERT));
    fireEvent.click(screen.getByText('amount'));
  };

  it('inserts at the caret, keeps the rest and puts the caret after it', () => {
    const { input, onChange } = setup('a >  1');
    input.focus();
    input.setSelectionRange(4, 4);
    fireEvent.blur(input); // the menu button takes the focus
    insertAmount();
    expect(input.value).toBe('a > amount 1');
    expect(input.selectionStart).toBe(10);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('replaces a selection', () => {
    const { input } = setup('a == x');
    input.focus();
    input.setSelectionRange(5, 6);
    fireEvent.blur(input);
    insertAmount();
    expect(input.value).toBe('a == amount');
  });

  it('appends when the input never had focus', () => {
    const { input } = setup('a == ');
    insertAmount();
    expect(input.value).toBe('a == amount');
  });

  it('lists each name with its source, and Escape closes it', () => {
    setup('');
    fireEvent.click(screen.getByText(INSERT));
    expect(screen.getByText('task_1_decisionTaken')).toBeTruthy();
    expect(screen.getAllByText('forms.variables.sourceTask').length).toBe(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText('amount')).toBeNull();
  });

  it('inside a real form it commits like a keystroke: dirty, and one undo step', () => {
    store().addActivity('SwitchActivity', { x: 0, y: 100 });
    store().updateActivityData('switch-1', {
      properties: { expression: 'facility', cases: [] } as never,
    });
    store().markClean();
    store().clearHistory();
    const { container } = render(<SwitchForm nodeId="switch-1" />);
    const input = container.querySelector<HTMLInputElement>('[name="expression"]')!;
    input.focus();
    input.setSelectionRange(0, 0);
    fireEvent.blur(input);
    insertAmount();
    const expr = () =>
      (store().nodes.find(n => n.id === 'switch-1')!.data.properties as { expression: string })
        .expression;
    expect(expr()).toBe('amountfacility');
    expect(store().isDirty).toBe(true);
    store().undo();
    expect(expr()).toBe('facility');
  });
});
