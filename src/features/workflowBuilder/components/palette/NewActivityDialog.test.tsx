import { describe, it, expect, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { NewActivityDialog } from './NewActivityDialog';

const store = () => useWorkflowStore.getState();
const pos = { x: 10, y: 20 };

beforeEach(() => {
  store().reset();
  store().setReadOnly(false);
  store().addActivity('StartActivity', { x: 0, y: 0 });
  store().markClean();
  store().clearHistory();
});

const open = (type = 'TaskActivity') => {
  const view = render(<NewActivityDialog />);
  act(() => store().requestActivity(type, pos));
  return view;
};
const nameInput = () => screen.getByLabelText('newActivity.name') as HTMLInputElement;
const idInput = () => screen.getByLabelText('newActivity.id') as HTMLInputElement;
const type = (input: HTMLInputElement, value: string) =>
  fireEvent.change(input, { target: { value } });
const createButton = () => screen.getByText('newActivity.create') as HTMLButtonElement;

describe('NewActivityDialog', () => {
  it('Start and End are added at once, without the dialog', () => {
    const { container } = render(<NewActivityDialog />);
    act(() => store().requestActivity('EndActivity', pos));
    expect(container.querySelector('dialog')).toBeNull();
    expect(store().nodes.map(n => n.id)).toEqual(['start-1', 'end-1']);
  });

  it('opens before the node exists, pre-filled with the next generated id', () => {
    open();
    expect(store().nodes).toHaveLength(1);
    expect(idInput().value).toBe('task-1');
    expect(createButton().disabled).toBe(true); // no name yet
  });

  it('the id follows the name as a slug and creates the node with that id', () => {
    open();
    type(nameInput(), 'Maker Review');
    expect(idInput().value).toBe('maker-review');
    expect(screen.getByText('maker_review_decisionTaken')).toBeTruthy();
    fireEvent.click(createButton());
    const node = store().nodes.find(n => n.id === 'maker-review')!;
    expect(node.data.name).toBe('Maker Review');
    expect(node.data.properties).toMatchObject({
      activityName: 'Maker Review',
      decisionConditions: { proceed: "maker_review_decisionTaken == 'P'" },
    });
    expect(store().pendingActivity).toBeNull();
  });

  it('a name with no usable slug (Thai) keeps the generated id', () => {
    open();
    type(nameInput(), 'ผู้ตรวจสอบ');
    expect(idInput().value).toBe('task-1');
    expect(createButton().disabled).toBe(false);
  });

  it('an id edited by hand stops following the name', () => {
    open();
    type(nameInput(), 'Maker');
    type(idInput(), 'my-id');
    type(nameInput(), 'Maker Review');
    expect(idInput().value).toBe('my-id');
  });

  it('blocks a bad format, a used id, a locked id and a duplicate name', () => {
    useWorkflowStore.setState({ lockedActivityNames: { gone: 'Old' } });
    store().addActivity('TaskActivity', { x: 0, y: 0 }, { id: 'maker', name: 'Maker' });
    open();
    type(nameInput(), 'Checker');
    type(idInput(), 'Bad Id');
    expect(createButton().disabled).toBe(true);
    expect(screen.getByText('newActivity.errors.idFormat')).toBeTruthy();
    type(idInput(), 'maker');
    expect(screen.getByText('newActivity.errors.idTaken')).toBeTruthy();
    type(idInput(), 'gone');
    expect(createButton().disabled).toBe(true);
    type(idInput(), 'checker');
    expect(createButton().disabled).toBe(false);
    type(nameInput(), 'maker');
    expect(screen.getByText('newActivity.errors.nameTaken')).toBeTruthy();
    expect(createButton().disabled).toBe(true);
  });

  it('Cancel and Escape create nothing', () => {
    open();
    type(nameInput(), 'Maker');
    fireEvent.click(screen.getByText('newActivity.cancel'));
    expect(store().nodes).toHaveLength(1);
    expect(store().pendingActivity).toBeNull();

    act(() => store().requestActivity('TaskActivity', pos));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(store().nodes).toHaveLength(1);
    expect(store().isDirty).toBe(false);
  });

  it('creating is one undo step', () => {
    open();
    type(nameInput(), 'Maker');
    fireEvent.click(createButton());
    expect(store().nodes).toHaveLength(2);
    act(() => store().undo());
    expect(store().nodes.map(n => n.id)).toEqual(['start-1']);
  });

  it('shows no decision variable for a type that has none', () => {
    open('IfElseActivity');
    expect(screen.queryByText(/_decision/)).toBeNull();
  });
});
