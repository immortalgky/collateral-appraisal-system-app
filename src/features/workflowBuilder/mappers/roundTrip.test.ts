import { describe, it, expect } from 'vitest';
import collateral from '../__fixtures__/live-collateral-v5.json';
import quotation from '../__fixtures__/live-quotation-v1.json';
import feeAppointment from '../__fixtures__/live-fee-appointment-v1.json';
import documentFollowup from '../__fixtures__/live-document-followup-v1.json';
import { normalizeSchema } from '../utils/normalizeSchema';
import { toReactFlow } from '../adapters/toReactFlow';
import { toWorkflowSchema } from '../adapters/toWorkflowSchema';
import { validateGraph } from '../utils/validateGraph';
import { taskToForm, formToTask } from './task';
import { approvalToForm, formToApproval } from './approval';
import { fanOutToForm, formToFanOut } from './fanOut';
import { forkToForm, formToFork } from './fork';
import { joinToForm, formToJoin } from './join';
import { approvalFormSchema, fanOutTaskFormSchema, taskFormSchema } from '../schemas';
import type { Activity } from '../types';

/**
 * The definitions running in the dev database, exported read-only (see __fixtures__). Opening
 * one in the builder and saving without edits must not change a key or a value, so every form
 * mapper has to map an untouched form back to exactly the properties it was built from.
 */
const LIVE = {
  'Collateral Appraisal v5': collateral,
  'Quotation v1': quotation,
  'Fee Appointment v1': feeAppointment,
  'Document Followup v1': documentFollowup,
};

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));

describe.each(Object.entries(LIVE))('live definition: %s', (_name, json) => {
  const schema = normalizeSchema(json as Record<string, unknown>);

  it('survives the canvas round trip (adapters) unchanged', () => {
    const { nodes, edges } = toReactFlow(schema);
    const out = toWorkflowSchema(
      nodes,
      edges,
      {
        id: schema.id,
        name: schema.name,
        description: schema.description,
        category: schema.category,
      },
      schema.variables,
      schema.metadata,
    );
    expect(plain(out.activities)).toEqual(plain(schema.activities));
    expect(out.variables).toEqual(schema.variables);
  });

  it('lints with no errors (publishing it must stay possible)', () => {
    expect(validateGraph(schema).errors).toEqual([]);
  });

  it('with its own activity names locked (as after publishing it) the lint stays clean', () => {
    const locked = Object.fromEntries(
      schema.activities.flatMap(a => {
        const name = (a.properties as { activityName?: string }).activityName;
        return name ? [[a.id, name]] : [];
      }),
    );
    expect(Object.keys(locked).length).toBeGreaterThan(0);
    expect(validateGraph(schema, locked).errors).toEqual([]);
  });

  const byType = (type: string): Activity[] => schema.activities.filter(a => a.type === type);

  it.each(byType('TaskActivity').map(a => [a.id, a] as const))(
    'Task %s: an untouched form writes back the same properties',
    (_id, a) => {
      const out = formToTask(taskToForm(a, a.properties as never), a.properties as never);
      expect(plain(out.properties)).toEqual(plain(a.properties));
      expect(out.name).toBe(a.name);
      expect(out.description).toBe(a.description);
      expect(out.requiredRoles).toEqual(a.requiredRoles);
      // a live task must not light up red in its own form
      expect(taskFormSchema.safeParse(taskToForm(a, a.properties as never)).success).toBe(true);
    },
  );

  it.each(byType('ApprovalActivity').map(a => [a.id, a] as const))(
    'Approval %s: an untouched form writes back the same properties',
    (_id, a) => {
      const out = formToApproval(approvalToForm(a, a.properties as never), a.properties as never);
      expect(plain(out.properties)).toEqual(plain(a.properties));
      expect(approvalFormSchema.safeParse(approvalToForm(a, a.properties as never)).success).toBe(
        true,
      );
    },
  );

  it.each(byType('FanOutTaskActivity').map(a => [a.id, a] as const))(
    'Fan-out %s: an untouched form writes back the same properties',
    (_id, a) => {
      const out = formToFanOut(fanOutToForm(a, a.properties as never), a.properties as never);
      expect(plain(out.properties)).toEqual(plain(a.properties));
      expect(fanOutTaskFormSchema.safeParse(fanOutToForm(a, a.properties as never)).success).toBe(
        true,
      );
    },
  );
});

describe('mappers keep what they do not edit', () => {
  it('Task keeps unknown keys and assignmentRules siblings', () => {
    const props = {
      activityName: 'X',
      assigneeGroup: 'G',
      initialAssignmentStrategies: ['pool'],
      revisitAssignmentStrategies: ['pool'],
      timeoutDuration: 'PT1H',
      decisionConditions: {},
      customAssignmentService: 'svc',
      assignmentRules: { teamConstrained: true, somethingElse: 1 },
    };
    const form = taskToForm(undefined, props as never);
    form.assigneeGroup = 'G2';
    const out = formToTask(form, props as never).properties;
    expect(out).toMatchObject({
      assigneeGroup: 'G2',
      customAssignmentService: 'svc',
      assignmentRules: { teamConstrained: true, somethingElse: 1 },
    });
  });

  it('legacy Fork/Join vocabulary is shown as the engine vocabulary', () => {
    const fork = forkToForm(undefined, { branches: ['a', 'b'], forkType: 'parallel' } as never);
    expect(fork.branches.map(b => [b.id, b.name])).toEqual([
      ['a', 'a'],
      ['b', 'b'],
    ]);
    expect(fork.forkType).toBe('all');
    const join = joinToForm(undefined, {
      forkId: 'f',
      joinType: 'n_of_m',
      mergeStrategy: 'merge',
      timeoutAction: 'continue',
    } as never);
    expect([join.joinType, join.mergeStrategy, join.timeoutAction]).toEqual([
      'majority',
      'combine',
      'proceed',
    ]);
    // and what is written back is objects, never strings
    const out = formToFork(fork, { branches: ['a', 'b'] } as never).properties;
    expect(out.branches).toEqual([
      { id: 'a', name: 'a' },
      { id: 'b', name: 'b' },
    ]);
    // untouched, a legacy value is written back as it was (an edit elsewhere must not rewrite it)
    const legacy = {
      forkId: 'f',
      mergeStrategy: 'merge',
      joinType: 'n_of_m',
      timeoutAction: 'continue',
    };
    expect(formToJoin(join, legacy as never).properties).toMatchObject({
      joinType: 'n_of_m',
      mergeStrategy: 'merge',
      timeoutAction: 'continue',
    });
    // choosing another value replaces it with the engine's vocabulary
    const picked = {
      ...join,
      joinType: 'all' as const,
      mergeStrategy: 'override' as const,
      timeoutAction: 'fail' as const,
    };
    expect(formToJoin(picked, legacy as never).properties).toMatchObject({
      joinType: 'all',
      mergeStrategy: 'override',
      timeoutAction: 'fail',
    });
  });
});
