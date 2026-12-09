import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import collateral from '../../__fixtures__/live-collateral-v5.json';
import quotation from '../../__fixtures__/live-quotation-v1.json';
import feeAppointment from '../../__fixtures__/live-fee-appointment-v1.json';
import documentFollowup from '../../__fixtures__/live-document-followup-v1.json';
import { normalizeSchema } from '../../utils/normalizeSchema';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { TaskForm } from './TaskForm';
import { ApprovalForm } from './ApprovalForm';
import { FanOutTaskForm } from './FanOutTaskForm';

vi.mock('./AssignmentCrossLinks', () => ({ AssignmentCrossLinks: () => null }));

/**
 * The mapper tests prove the data round trip; these prove the DOM does not disturb it: the
 * real form is mounted over each live activity, one unrelated field is edited (which commits the
 * whole form), and every property must still be exactly what the definition had.
 */
const LIVE = [collateral, quotation, feeAppointment, documentFollowup];
const plain = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

const liveActivities = (type: string) =>
  LIVE.flatMap(json => {
    const schema = normalizeSchema(json as Record<string, unknown>);
    return schema.activities
      .filter(a => a.type === type)
      .map(a => ({ schema, a, label: `${schema.name}: ${a.id}` }));
  });

function openAndEdit(
  schema: ReturnType<typeof normalizeSchema>,
  id: string,
  render_: () => HTMLElement,
) {
  const store = useWorkflowStore.getState();
  store.reset();
  store.setReadOnly(false);
  store.loadFromSchema(schema);
  const container = render_();
  // an unrelated field: the description textarea (every form has it)
  fireEvent.change(container.querySelector('[name="description"]')!, {
    target: { value: 'edited' },
  });
  const node = useWorkflowStore.getState().nodes.find(n => n.id === id)!;
  // the edit really went through the form's commit
  expect(node.data.description).toBe('edited');
  return node;
}

describe('opening a live definition and editing one unrelated field', () => {
  beforeEach(() => useWorkflowStore.getState().reset());

  it.each(liveActivities('TaskActivity').map(x => [x.label, x] as const))(
    'Task %s keeps every property',
    (_label, { schema, a }) => {
      const node = openAndEdit(schema, a.id, () => render(<TaskForm nodeId={a.id} />).container);
      expect(plain(node.data.properties)).toEqual(plain(a.properties));
      expect(node.data.requiredRoles).toEqual(a.requiredRoles);
    },
  );

  it.each(liveActivities('ApprovalActivity').map(x => [x.label, x] as const))(
    'Approval %s keeps every property',
    (_label, { schema, a }) => {
      const node = openAndEdit(
        schema,
        a.id,
        () => render(<ApprovalForm nodeId={a.id} />).container,
      );
      expect(plain(node.data.properties)).toEqual(plain(a.properties));
    },
  );

  it.each(liveActivities('FanOutTaskActivity').map(x => [x.label, x] as const))(
    'Fan-out %s keeps every property',
    (_label, { schema, a }) => {
      const node = openAndEdit(
        schema,
        a.id,
        () => render(<FanOutTaskForm nodeId={a.id} />).container,
      );
      expect(plain(node.data.properties)).toEqual(plain(a.properties));
    },
  );
});

describe('assignment strategies are an ordered cascade', () => {
  const initial = (id: string) =>
    (
      useWorkflowStore.getState().nodes.find(n => n.id === id)!.data.properties as {
        initialAssignmentStrategies: string[];
      }
    ).initialAssignmentStrategies;
  it('adding appends, moving reorders and removing drops in place: the stored array follows the rows', () => {
    const id = 'appraisal-book-verification'; // ['variable_assignee', 'round_robin'] in the live definition
    const schema = normalizeSchema(collateral as Record<string, unknown>);
    const store = useWorkflowStore.getState();
    store.reset();
    store.setReadOnly(false);
    store.loadFromSchema(schema);
    const { container, getAllByLabelText } = render(<TaskForm nodeId={id} />);
    // the first list on the form is "first assignment"
    const add = container.querySelectorAll('select[aria-label="forms.buttons.addStrategy"]')[0];
    fireEvent.change(add, { target: { value: 'pool' } });
    expect(initial(id)).toEqual(['variable_assignee', 'round_robin', 'pool']);

    fireEvent.click(getAllByLabelText('forms.buttons.strategyUp')[2]); // pool up
    expect(initial(id)).toEqual(['variable_assignee', 'pool', 'round_robin']);
    fireEvent.click(getAllByLabelText('forms.buttons.strategyDown')[0]); // variable_assignee down
    expect(initial(id)).toEqual(['pool', 'variable_assignee', 'round_robin']);

    fireEvent.click(getAllByLabelText('forms.buttons.strategyRemove')[1]); // variable_assignee
    expect(initial(id)).toEqual(['pool', 'round_robin']);
    // the end rows cannot move past the ends
    expect((getAllByLabelText('forms.buttons.strategyUp')[0] as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((getAllByLabelText('forms.buttons.strategyDown')[1] as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});

describe('Fan-out stage rename in the real form', () => {
  it('renaming a stage keeps initialStage and the other stage’s move-to action pointing at it', () => {
    const schema = normalizeSchema(quotation as Record<string, unknown>);
    const id = schema.activities.find(a => a.type === 'FanOutTaskActivity')!.id;
    const store = useWorkflowStore.getState();
    store.reset();
    store.setReadOnly(false);
    store.loadFromSchema(schema);
    const { container } = render(<FanOutTaskForm nodeId={id} />);
    for (const name of ['au', 'author']) {
      fireEvent.change(container.querySelector('[name="stages.0.name"]')!, {
        target: { value: name },
      });
    }
    const p = useWorkflowStore.getState().nodes.find(n => n.id === id)!.data.properties as {
      initialStage: string;
      stages: { name: string; actions: { value: string; to?: string }[] }[];
    };
    expect(p.initialStage).toBe('author');
    expect(p.stages[0].name).toBe('author');
    expect(p.stages[1].actions.find(a => a.value === 'ReturnToMaker')!.to).toBe('author');
  });
});

describe('Fan-out: editing after removing an earlier stage', () => {
  it('untouched stages keep their own hidden keys in the real form', () => {
    const stage = (name: string) => ({ name, assigneeGroup: `G${name}`, customKey: `own-${name}` });
    const schema = normalizeSchema(quotation as Record<string, unknown>);
    const id = schema.activities.find(a => a.type === 'FanOutTaskActivity')!.id;
    const withStages = {
      ...schema,
      activities: schema.activities.map(a =>
        a.id === id
          ? {
              ...a,
              properties: { fanOutVariable: 'v', stages: [stage('A'), stage('B'), stage('C')] },
            }
          : a,
      ),
    };
    const store = useWorkflowStore.getState();
    store.reset();
    store.setReadOnly(false);
    store.loadFromSchema(withStages as never);
    const { container, getAllByLabelText } = render(<FanOutTaskForm nodeId={id} />);
    fireEvent.click(getAllByLabelText('forms.buttons.removeStage')[0]); // remove A
    fireEvent.change(container.querySelector('[name="stages.0.name"]')!, {
      target: { value: 'B2' },
    });
    const p = useWorkflowStore.getState().nodes.find(n => n.id === id)!.data.properties as {
      stages: { name: string; customKey: string }[];
    };
    expect(p.stages.map(s => [s.name, s.customKey])).toEqual([
      ['B2', 'own-B'],
      ['C', 'own-C'],
    ]);
  });
});

describe('Fan-out: a referenced stage cannot be removed', () => {
  it('is blocked, with the references named, until they are changed', () => {
    const schema = normalizeSchema(quotation as Record<string, unknown>);
    const id = schema.activities.find(a => a.type === 'FanOutTaskActivity')!.id;
    const store = useWorkflowStore.getState();
    store.reset();
    store.setReadOnly(false);
    store.loadFromSchema(schema);
    const { container, getAllByLabelText, queryAllByText } = render(<FanOutTaskForm nodeId={id} />);
    const removeMaker = () =>
      getAllByLabelText('forms.buttons.removeStage')[0] as HTMLButtonElement;
    // "maker" is the initial stage and checker's ReturnToMaker moves to it
    expect(removeMaker().disabled).toBe(true);
    fireEvent.click(removeMaker());
    expect(
      (
        useWorkflowStore.getState().nodes.find(n => n.id === id)!.data.properties as {
          stages: unknown[];
        }
      ).stages,
    ).toHaveLength(2);
    expect(queryAllByText('forms.hints.stageReferenced').length).toBeGreaterThan(0);

    // change the references (blank = first stage / no next stage): the stage can go
    fireEvent.change(container.querySelector('[name="initialStage"]')!, { target: { value: '' } });
    fireEvent.change(container.querySelector('[name="stages.1.actions.0.to"]')!, {
      target: { value: '' },
    });
    expect(removeMaker().disabled).toBe(false);
    fireEvent.click(removeMaker());
    const p = useWorkflowStore.getState().nodes.find(n => n.id === id)!.data.properties as {
      stages: { name: string }[];
    };
    expect(p.stages.map(s => s.name)).toEqual(['checker']);
  });
});

describe('Fan-out: a stage that only loops to itself can be removed', () => {
  it('its own actions do not count as references', () => {
    const schema = normalizeSchema(quotation as Record<string, unknown>);
    const id = schema.activities.find(a => a.type === 'FanOutTaskActivity')!.id;
    const withStages = {
      ...schema,
      activities: schema.activities.map(a =>
        a.id === id
          ? {
              ...a,
              properties: {
                fanOutVariable: 'v',
                stages: [
                  { name: 'A', assigneeGroup: 'GA', actions: [{ value: 'Again', to: 'A' }] },
                  { name: 'B', assigneeGroup: 'GB' },
                ],
              },
            }
          : a,
      ),
    };
    const store = useWorkflowStore.getState();
    store.reset();
    store.setReadOnly(false);
    store.loadFromSchema(withStages as never);
    const { getAllByLabelText } = render(<FanOutTaskForm nodeId={id} />);
    const removeA = getAllByLabelText('forms.buttons.removeStage')[0] as HTMLButtonElement;
    expect(removeA.disabled).toBe(false);
    fireEvent.click(removeA);
    const p = useWorkflowStore.getState().nodes.find(n => n.id === id)!.data.properties as {
      stages: { name: string }[];
    };
    expect(p.stages.map(s => s.name)).toEqual(['B']);
  });
});
