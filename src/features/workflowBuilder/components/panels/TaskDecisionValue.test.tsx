import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { TaskForm } from './TaskForm';
import type { TaskProperties } from '../../types';

vi.mock('./AssignmentCrossLinks', () => ({ AssignmentCrossLinks: () => null }));

const store = () => useWorkflowStore.getState();
const stored = () =>
  (store().nodes.find(n => n.id === 'task-1')!.data.properties as TaskProperties)
    .decisionConditions;
const PICK = 'forms.fields.decisionClicked';

/** A Task `task-1` with actions P and R and one decision row holding `condition`. */
const open = (condition: string) => {
  store().reset();
  store().setReadOnly(false);
  store().addActivity('TaskActivity', { x: 0, y: 0 });
  store().updateActivityData('task-1', {
    properties: {
      ...(store().nodes[0].data.properties as TaskProperties),
      actions: [
        { value: 'P', label: 'Proceed', assignmentMode: 'system', movement: 'F' },
        { value: 'R', label: 'RouteBack', assignmentMode: 'system', movement: 'B' },
      ],
      decisionConditions: { proceed: condition },
    },
  });
  store().markClean();
  return render(<TaskForm nodeId="task-1" />);
};
const select = () => screen.getByLabelText(PICK) as HTMLSelectElement;
const rawInput = (c: HTMLElement) =>
  c.querySelector<HTMLInputElement>('[name="decisionConditions.0.value"]');
const checkbox = () =>
  screen.getByLabelText('forms.fields.decisionWriteMyself') as HTMLInputElement;

describe('Task decision picker', () => {
  beforeEach(() => store().reset());

  it('shows a matching expression as the picker, and loading changes nothing', () => {
    const { container } = open("task_1_decisionTaken == 'P'");
    expect(select().value).toBe('P');
    expect(rawInput(container)).toBeNull();
    expect(checkbox().checked).toBe(false);
    expect(store().isDirty).toBe(false);
    expect(stored().proceed).toBe("task_1_decisionTaken == 'P'");
  });

  it('lists the actions as "value · label"', () => {
    open("task_1_decisionTaken == 'P'");
    expect([...select().options].map(o => o.textContent)).toEqual([
      PICK,
      'P · Proceed',
      'R · RouteBack',
    ]);
  });

  it('picking writes exactly <id>_decisionTaken == single-quoted action', () => {
    open("task_1_decisionTaken == 'P'");
    fireEvent.change(select(), { target: { value: 'R' } });
    expect(stored().proceed).toBe("task_1_decisionTaken == 'R'");
  });

  it.each([
    ["maker_decisionTaken == 'P'", 'another id'],
    ['task_1_decisionTaken == "P"', 'double quotes'],
    ["task_1_decisionTaken == 'GONE'", 'an action that does not exist'],
    ["task_1_decisionTaken == 'P' && amount > 1", 'compound'],
  ])('%s (%s) stays raw text, ticked, untouched', condition => {
    const { container } = open(condition);
    expect(rawInput(container)!.value).toBe(condition);
    expect(checkbox().checked).toBe(true);
    expect(checkbox().disabled).toBe(true); // cannot be shown as a pick
    expect(stored().proceed).toBe(condition);
    expect(store().isDirty).toBe(false);
  });

  it('the checkbox switches a pickable row to raw text and back, keeping the expression', () => {
    const { container } = open("task_1_decisionTaken == 'P'");
    fireEvent.click(checkbox());
    expect(rawInput(container)!.value).toBe("task_1_decisionTaken == 'P'");
    fireEvent.click(checkbox());
    expect(select().value).toBe('P');
    expect(stored().proceed).toBe("task_1_decisionTaken == 'P'");
  });

  it('a raw row can go back to the picker once its text is cleared', () => {
    const { container } = open("maker_decisionTaken == 'P'");
    fireEvent.change(rawInput(container)!, { target: { value: '' } });
    expect(rawInput(container)).not.toBeNull(); // clearing to retype does not flip the row
    expect(checkbox().disabled).toBe(false);
    fireEvent.click(checkbox());
    expect(select().value).toBe('');
  });

  it('an action renamed away from the picked value drops the row to raw, keeping the stored text', () => {
    const { container } = open("task_1_decisionTaken == 'P'");
    expect(select().value).toBe('P');
    fireEvent.change(container.querySelector('[name="actions.0.value"]')!, {
      target: { value: 'PX' },
    });
    expect(rawInput(container)!.value).toBe("task_1_decisionTaken == 'P'");
    expect(stored().proceed).toBe("task_1_decisionTaken == 'P'");
  });

  it('a new row starts as an empty picker', () => {
    open("task_1_decisionTaken == 'P'");
    fireEvent.click(screen.getByText('forms.buttons.addDecision'));
    return new Promise<void>(resolve =>
      setTimeout(() => {
        expect(screen.getAllByLabelText(PICK)).toHaveLength(2);
        resolve();
      }, 10),
    );
  });
});

describe('Task decision picker and the dirty flag', () => {
  it('ticking "write it myself" on an unchanged row does not make the document dirty', () => {
    open("task_1_decisionTaken == 'P'");
    fireEvent.click(checkbox());
    expect(store().isDirty).toBe(false);
  });
});

describe('Task key/value lists', () => {
  it('two input mappings with the same key show why the second is not written', async () => {
    const { container } = open("task_1_decisionTaken == 'P'");
    fireEvent.click(screen.getByText('forms.buttons.addMapping'));
    fireEvent.click(screen.getByText('forms.buttons.addMapping'));
    await new Promise(r => setTimeout(r, 20));
    for (const i of [0, 1]) {
      fireEvent.change(container.querySelector(`[name="inputMappings.${i}.key"]`)!, {
        target: { value: 'same' },
      });
    }
    await new Promise(r => setTimeout(r, 50));
    expect(container.innerHTML).toContain('duplicateKey');
  });
});

describe('Duplicate keys are marked on whichever edit makes or fixes them', () => {
  const clashes = (c: HTMLElement) => c.innerHTML.split('duplicateKey').length - 1;
  const key = (c: HTMLElement, i: number) => c.querySelector(`[name="inputMappings.${i}.key"]`)!;

  it('editing row 0 into a duplicate shows the error; fixing it from row 1 clears it', async () => {
    const { container } = open("task_1_decisionTaken == 'P'");
    fireEvent.click(screen.getByText('forms.buttons.addMapping'));
    fireEvent.click(screen.getByText('forms.buttons.addMapping'));
    await new Promise(r => setTimeout(r, 20));
    fireEvent.change(key(container, 0), { target: { value: 'a' } });
    fireEvent.change(key(container, 1), { target: { value: 'b' } });
    expect(clashes(container)).toBe(0);
    fireEvent.change(key(container, 0), { target: { value: 'b' } }); // row 0 now clashes with row 1
    await new Promise(r => setTimeout(r, 20));
    expect(clashes(container)).toBe(1);
    fireEvent.change(key(container, 1), { target: { value: 'c' } }); // fixed from the other row
    await new Promise(r => setTimeout(r, 20));
    expect(clashes(container)).toBe(0);
  });
});
