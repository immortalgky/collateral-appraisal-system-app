import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useWorkflowStore } from './useWorkflowStore';
import fixture from '../__fixtures__/appraisal-workflow.json';
import { normalizeSchema } from '../utils/normalizeSchema';

const store = () => useWorkflowStore.getState();
const schema = normalizeSchema(fixture.workflowSchema as Record<string, unknown>);

afterEach(() => vi.useRealTimers());

beforeEach(() => {
  store().reset();
  store().setReadOnly(false);
  store().loadFromSchema(schema);
});

const rename = (name: string) => store().updateActivityData('start', { name });

describe('undo/redo are dirty only while the document differs from the saved one', () => {
  it('an edit then undo is clean again; redo is dirty', () => {
    rename('Changed');
    expect(store().isDirty).toBe(true);
    store().undo();
    expect(store().isDirty).toBe(false);
    store().redo();
    expect(store().isDirty).toBe(true);
    store().undo();
    expect(store().isDirty).toBe(false);
  });

  it('Auto layout then undo is clean', () => {
    store().reset();
    store().setReadOnly(false);
    ['StartActivity', 'TaskActivity', 'EndActivity'].forEach(
      t => store().addActivity(t, { x: 0, y: 0 }), // stacked: layout will move them
    );
    store().addTransition({
      source: 'start-1',
      sourceHandle: null,
      target: 'task-1',
      targetHandle: null,
    });
    store().addTransition({
      source: 'task-1',
      sourceHandle: 'proceed',
      target: 'end-1',
      targetHandle: null,
    });
    store().markClean();
    store().clearHistory();
    store().autoLayout();
    expect(store().isDirty).toBe(true);
    store().undo();
    expect(store().isDirty).toBe(false);
  });

  it('edit, save, edit, undo: back at the saved document, so clean', () => {
    rename('First');
    store().markClean({ savedAt: new Date(), updatedOn: 't1' }); // a save
    rename('Second');
    expect(store().isDirty).toBe(true);
    store().undo();
    expect(store().isDirty).toBe(false);
    store().undo(); // one step further back than the save: differs again
    expect(store().isDirty).toBe(true);
  });

  it('a save that raced an edit can point savedKey at the document it sent', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000_000);
    rename('Sent');
    const sent = JSON.stringify(store().toSchema());
    vi.setSystemTime(1_005_000); // typed on after the request left: its own undo step
    rename('Edited while saving');
    // what the page does when the document moved on: only the token and the saved document change
    useWorkflowStore.setState({ expectedUpdatedOn: 't2', savedKey: sent });
    expect(store().isDirty).toBe(true);
    store().undo();
    expect(store().isDirty).toBe(false);
  });

  it('nothing to undo changes nothing', () => {
    store().undo();
    expect(store().isDirty).toBe(false);
  });
});
