import { describe, it, expect } from 'vitest';
import { approvalFormSchema, routingFormSchema, taskFormSchema } from './index';
import { taskToForm, formToTask } from '../mappers/task';
import { approvalToForm } from '../mappers/approval';
import { createDefaultApprovalProperties, createDefaultTaskProperties } from '../types';

const issuePaths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  (r.error?.issues ?? []).map(i => i.path.join('.'));

describe('ISO duration', () => {
  const task = (timeoutDuration: string) =>
    taskFormSchema.safeParse({
      ...taskToForm(
        { name: 'n', description: '', requiredRoles: [] },
        createDefaultTaskProperties('t'),
      ),
      assigneeGroup: 'G',
      timeoutDuration,
    });

  it.each(['PT72H', 'P2DT4H', 'P1D', 'PT30M', 'PT1H30M'])('accepts %s', d => {
    expect(task(d).success).toBe(true);
  });

  it.each(['P', 'PT', 'P1DT', '72', '72h', 'PT H'])('rejects %s', d => {
    expect(issuePaths(task(d))).toContain('timeoutDuration');
  });
});

describe('duplicate outcome keys', () => {
  const dup = [
    { key: 'a', value: "x == '1'" },
    { key: 'a', value: "x == '2'" },
  ];

  it('Task decisionConditions: the second row gets the error', () => {
    const form = {
      ...taskToForm(
        { name: 'n', description: '', requiredRoles: [] },
        createDefaultTaskProperties('t'),
      ),
      assigneeGroup: 'G',
      decisionConditions: dup,
    };
    expect(issuePaths(taskFormSchema.safeParse(form))).toEqual(['decisionConditions.1.key']);
  });

  it('Routing routingConditions', () => {
    const r = routingFormSchema.safeParse({
      name: 'n',
      description: '',
      routingConditions: dup,
      defaultDecision: '',
    });
    expect(issuePaths(r)).toEqual(['routingConditions.1.key']);
  });

  it('Approval decisionConditions', () => {
    const form = {
      ...approvalToForm({ name: 'n', description: '' }, createDefaultApprovalProperties()),
      membersText: 'alice',
      decisionConditions: dup,
    };
    expect(issuePaths(approvalFormSchema.safeParse(form))).toContain('decisionConditions.1.key');
  });

  it('nothing new is written while keys collide: the stored record stays', () => {
    const props = { ...createDefaultTaskProperties('t'), decisionConditions: { a: 'old' } };
    const form = {
      ...taskToForm({ name: 'n', description: '', requiredRoles: [] }, props),
      decisionConditions: dup,
    };
    expect(formToTask(form, props).properties.decisionConditions).toEqual({ a: 'old' });
  });
});

describe('duplicate keys in the other key/value lists', () => {
  const dup = [
    { key: 'a', value: '1' },
    { key: 'a', value: '2' },
  ];
  it('Task input and output mappings', () => {
    const base = {
      ...taskToForm(
        { name: 'n', description: '', requiredRoles: [] },
        createDefaultTaskProperties('t'),
      ),
      assigneeGroup: 'G',
    };
    expect(
      issuePaths(taskFormSchema.safeParse({ ...base, inputMappings: dup, outputMappings: dup })),
    ).toEqual(['inputMappings.1.key', 'outputMappings.1.key']);
  });

  it('Approval voteMovements', () => {
    const form = {
      ...approvalToForm({ name: 'n', description: '' }, createDefaultApprovalProperties()),
      membersText: 'alice',
      voteMovements: dup,
    };
    expect(issuePaths(approvalFormSchema.safeParse(form))).toEqual(['voteMovements.1.key']);
  });
});
