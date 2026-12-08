import { describe, it, expect, beforeEach } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { validateGraph } from '../../utils/validateGraph';
import { WorkflowVariablesEditor } from './WorkflowVariablesEditor';

const store = () => useWorkflowStore.getState();
const stored = () => store().workflowMeta.variables;
const names = () => screen.getAllByLabelText('variables.name') as HTMLInputElement[];
const rename = (i: number, value: string) => fireEvent.change(names()[i], { target: { value } });

beforeEach(() => {
  store().reset();
  store().setReadOnly(false);
  store().updateMeta({ variables: { a: 'x', b: 'y', n: 5 } });
  store().markClean();
  store().clearHistory();
});

describe('WorkflowVariablesEditor', () => {
  it('a valid edit writes exactly the rows, in order', () => {
    render(<WorkflowVariablesEditor />);
    fireEvent.click(screen.getByText('variables.add'));
    rename(3, 'toString'); // an Object method is an ordinary name
    fireEvent.change(screen.getAllByLabelText('variables.value')[3], { target: { value: 'v' } });
    expect(Object.keys(stored())).toEqual(['a', 'b', 'n', 'toString']);
    expect(stored().toString).toBe('v');
    expect(store().isDirty).toBe(true);
  });

  it.each([
    ['an earlier row', 1, 'a'], // b -> a
    ['a later row', 0, 'b'], // a -> b
  ])('renaming a row onto %s keeps both rows, writes nothing and says why', (_n, row, to) => {
    render(<WorkflowVariablesEditor />);
    rename(row, to);
    expect(stored()).toEqual({ a: 'x', b: 'y', n: 5 }); // the document never lost b (or a)
    expect(names().map(i => i.value)).toEqual(row === 1 ? ['a', 'a', 'n'] : ['b', 'b', 'n']);
    expect(screen.getByText('variables.errors.duplicate')).toBeTruthy();
    expect(store().isDirty).toBe(true); // the edit is unsaved work even though it cannot be written
  });

  it('backspacing a name to empty and typing it again loses nothing', () => {
    render(<WorkflowVariablesEditor />);
    rename(0, '');
    expect(stored()).toEqual({ a: 'x', b: 'y', n: 5 });
    expect(screen.getByText('variables.errors.name')).toBeTruthy();
    rename(0, 'a');
    expect(stored()).toEqual({ a: 'x', b: 'y', n: 5 });
    expect(screen.queryByText('variables.errors.name')).toBeNull();
  });

  it('rows that are not valid yet survive leaving and coming back', () => {
    const first = render(<WorkflowVariablesEditor />);
    rename(1, 'a');
    first.unmount();
    render(<WorkflowVariablesEditor />);
    expect(names().map(i => i.value)).toEqual(['a', 'a', 'n']);
    expect(screen.getByText('variables.errors.duplicate')).toBeTruthy();
    // fixing it writes the rows, renamed
    rename(1, 'c');
    expect(Object.keys(stored())).toEqual(['a', 'c', 'n']);
  });

  it('__proto__ is not a variable name', () => {
    render(<WorkflowVariablesEditor />);
    rename(0, '__proto__');
    expect(screen.getByText('variables.errors.name')).toBeTruthy();
    expect(Object.keys(stored())).toEqual(['a', 'b', 'n']);
  });

  it('an unreadable value is not written, and the problem is a blocking lint error', () => {
    render(<WorkflowVariablesEditor />);
    fireEvent.change(screen.getAllByLabelText('variables.value')[2], { target: { value: '5x' } });
    expect(stored().n).toBe(5);
    const lint = validateGraph(store().toSchema(), {}, store().variableRows);
    expect(lint.errors.map(e => e.code)).toContain('VARIABLES_INVALID');
    // and gone once the row is fixed
    fireEvent.change(screen.getAllByLabelText('variables.value')[2], { target: { value: '6' } });
    expect(stored().n).toBe(6);
    expect(
      validateGraph(store().toSchema(), {}, store().variableRows).errors.map(e => e.code),
    ).not.toContain('VARIABLES_INVALID');
  });

  it('undo goes back to the document and drops the draft rows', () => {
    render(<WorkflowVariablesEditor />);
    rename(2, 'm'); // a valid rename: one undo step
    store().undo();
    expect(store().variableRows).toBeNull();
    expect(Object.keys(stored())).toEqual(['a', 'b', 'n']);
  });
});
