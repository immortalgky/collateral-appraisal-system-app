import { describe, it, expect } from 'vitest';
import fixture from '../__fixtures__/appraisal-workflow.json';
import collateral from '../__fixtures__/live-collateral-v5.json';
import quotation from '../__fixtures__/live-quotation-v1.json';
import feeAppointment from '../__fixtures__/live-fee-appointment-v1.json';
import documentFollowup from '../__fixtures__/live-document-followup-v1.json';
import { normalizeSchema } from './normalizeSchema';
import { groupIssues, validateGraph } from './validateGraph';
import type { Activity, Transition } from '../types';

const act = (id: string, type: string, properties: Activity['properties'] = {}): Activity => ({
  id,
  name: id,
  type,
  description: '',
  properties,
  position: { x: 0, y: 0 },
  requiredRoles: [],
  isStartActivity: type === 'StartActivity',
  isEndActivity: type === 'EndActivity',
});

const tr = (
  from: string,
  to: string,
  condition: string | null = null,
  extra: Partial<Transition> = {},
): Transition => ({
  id: `${from}->${to}${condition ? `:${condition}` : ''}`,
  from,
  to,
  condition,
  properties: {},
  type: condition ? 'Conditional' : 'Normal',
  ...extra,
});

const codes = (issues: { code: string }[]) => issues.map(i => i.code).sort();

describe('validateGraph', () => {
  it('passes a minimal valid graph', () => {
    const r = validateGraph({
      activities: [act('s', 'StartActivity'), act('e', 'EndActivity')],
      transitions: [tr('s', 'e')],
    });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('flags start count, missing end, no outgoing, unreachable', () => {
    const r = validateGraph({
      activities: [
        act('s1', 'StartActivity'),
        act('s2', 'StartActivity'),
        act('t', 'TaskActivity'),
        act('x', 'TaskActivity'),
      ],
      transitions: [tr('s1', 't')],
    });
    expect(codes(r.errors)).toEqual([
      'NO_END',
      'NO_OUTGOING',
      'NO_OUTGOING',
      'NO_OUTGOING',
      'START_COUNT',
    ]);
  });

  it('flags unreachable nodes only when there is one Start', () => {
    const r = validateGraph({
      activities: [
        act('s', 'StartActivity'),
        act('e', 'EndActivity'),
        act('orphan', 'EndActivity'),
      ],
      transitions: [tr('s', 'e')],
    });
    expect(r.errors).toEqual([
      expect.objectContaining({ code: 'UNREACHABLE', activityId: 'orphan' }),
    ]);
  });

  it('requires a condition on Conditional edges and a known handle', () => {
    const r = validateGraph({
      activities: [act('s', 'StartActivity'), act('e', 'EndActivity')],
      transitions: [
        { ...tr('s', 'e'), type: 'Conditional', condition: '  ' },
        { ...tr('s', 'e'), id: 'bad', properties: { _uiSourceHandle: 'nope' } },
      ],
    });
    expect(codes(r.errors)).toEqual(['CONDITION_REQUIRED', 'UNKNOWN_HANDLE']);
    expect(r.errors[1].transitionId).toBe('bad');
  });

  it('requires every outcome to be routed unless a Normal fallback exists', () => {
    const task = act('t', 'TaskActivity', { decisionConditions: { approve: 'x', reject: 'y' } });
    const base = [act('s', 'StartActivity'), task, act('e', 'EndActivity')];

    const missing = validateGraph({
      activities: base,
      transitions: [tr('s', 't'), tr('t', 'e', "decision == 'approve'")],
    });
    expect(missing.errors).toEqual([
      expect.objectContaining({
        code: 'OUTCOME_UNROUTED',
        activityId: 't',
        message: expect.stringContaining("'reject'"),
      }),
    ]);

    const compound = validateGraph({
      activities: base,
      transitions: [
        tr('s', 't'),
        tr('t', 'e', "decision == 'approve'"),
        tr('t', 'e', "decision == 'reject' && foo == 1"),
      ],
    });
    expect(compound.errors).toEqual([]);

    const fallback = validateGraph({
      activities: base,
      transitions: [tr('s', 't'), tr('t', 'e')],
    });
    expect(fallback.errors).toEqual([]);
  });

  it('warns on duplicate conditions from one node', () => {
    const r = validateGraph({
      activities: [act('s', 'StartActivity'), act('e', 'EndActivity')],
      transitions: [tr('s', 'e', 'a == 1'), { ...tr('s', 'e', 'a  ==  1'), id: 'dup' }],
    });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([
      expect.objectContaining({ code: 'DUPLICATE_CONDITION', transitionId: 'dup' }),
    ]);
  });

  it('passes the production workflow with only the Switch default warning', () => {
    const schema = normalizeSchema(fixture.workflowSchema as Record<string, unknown>);
    const r = validateGraph(schema);
    expect(r.errors).toEqual([]);
    // production routes with Conditional edges only; an unmatched decision is refused (409,
    // nothing changes), so that is no longer a warning on every activity
    expect(r.warnings.map(w => w.code)).not.toContain('NO_NORMAL_FALLBACK');
    expect(groupIssues(r)).toMatchObject({ visibleWarnings: 1, visibleIssueCount: 1 });
    // the Switch's synthesised `default` handle is unrouted → warning only
    expect(r.warnings).toEqual([
      expect.objectContaining({
        code: 'OUTCOME_UNROUTED',
        activityId: 'approval-tier-switch',
        message: expect.stringContaining("'default'"),
      }),
    ]);
  });

  it('does not treat raw Approval voteOptions as outcomes (reject never fires)', () => {
    const approval = act('a', 'ApprovalActivity', {
      voteOptions: ['approve', 'reject', 'route_back'],
      decisionConditions: {},
    });
    const r = validateGraph({
      activities: [act('s', 'StartActivity'), approval, act('e', 'EndActivity')],
      transitions: [
        tr('s', 'a'),
        tr('a', 'e', "decision == 'approve'"),
        tr('a', 'e', "decision == 'route_back'"),
        tr('a', 'e', "decision == 'recall_to_meeting'"),
      ],
    });
    expect(r.errors).toEqual([]);
  });
});

describe('Approval outcomes in the lint', () => {
  const lint = (properties: Activity['properties']) =>
    validateGraph({
      activities: [
        act('s', 'StartActivity'),
        act('a', 'ApprovalActivity', properties),
        act('e', 'EndActivity'),
      ],
      transitions: [
        tr('s', 'a'),
        tr('a', 'e', "decision == 'approve'"),
        tr('a', 'e', "decision == 'route_back'"),
      ],
    });

  it('a missing recall_to_meeting transition is a warning, not an error', () => {
    const r = lint({ voteOptions: ['approve', 'reject', 'route_back'] } as never);
    expect(r.errors.filter(e => e.code === 'OUTCOME_UNROUTED')).toEqual([]);
    expect(r.warnings.map(w => w.i18n?.params?.outcome)).toContain('recall_to_meeting');
  });

  it('route_back is only required when voteOptions offers it', () => {
    const noRouteBack = validateGraph({
      activities: [
        act('s', 'StartActivity'),
        act('a', 'ApprovalActivity', { voteOptions: ['approve', 'reject'] } as never),
        act('e', 'EndActivity'),
      ],
      transitions: [tr('s', 'a'), tr('a', 'e', "decision == 'approve'")],
    });
    expect(noRouteBack.errors).toEqual([]);
    const withRouteBack = validateGraph({
      activities: [
        act('s', 'StartActivity'),
        act('a', 'ApprovalActivity', {} as never),
        act('e', 'EndActivity'),
      ],
      transitions: [tr('s', 'a'), tr('a', 'e', "decision == 'approve'")],
    });
    expect(withRouteBack.errors.map(e => e.i18n?.params?.outcome)).toEqual(['route_back']);
  });
});

describe('UNKNOWN_DECISION_VARIABLE', () => {
  const unknown = (r: ReturnType<typeof validateGraph>) =>
    r.errors.filter(e => e.code === 'UNKNOWN_DECISION_VARIABLE');
  const graph = (task: Activity, transitions: Transition[] = []) =>
    validateGraph({
      activities: [act('s', 'StartActivity'), task, act('e', 'EndActivity')],
      transitions: [tr('s', task.id), tr(task.id, 'e'), ...transitions],
    });

  it("flags the user's case: maker_decisionTaken on task-1, and suggests task_1_decisionTaken", () => {
    const r = graph(
      act('task-1', 'TaskActivity', {
        decisionConditions: { proceed: "maker_decisionTaken == 'P'" },
      }),
    );
    const [issue] = unknown(r);
    expect(unknown(r)).toHaveLength(1);
    expect(issue.activityId).toBe('task-1');
    expect(issue.i18n?.key).toBe('unknownDecisionVariableOwn');
    expect(issue.i18n?.params).toMatchObject({
      variable: 'maker_decisionTaken',
      suggestion: 'task_1_decisionTaken',
    });
  });

  it('accepts the activity’s own variable and another existing activity’s, and Approval _decision', () => {
    const r = validateGraph({
      activities: [
        act('s', 'StartActivity'),
        act('task-1', 'TaskActivity', {
          decisionConditions: {
            a: "task_1_decisionTaken == 'P'",
            b: "pending_approval_decision == 'x'",
          },
        }),
        act('pending-approval', 'ApprovalActivity', {
          decisionConditions: { a: "task_1_decisionTaken == 'P' and decision == 'approve'" },
        }),
        act('e', 'EndActivity'),
      ],
      transitions: [
        tr('s', 'task-1'),
        tr('task-1', 'pending-approval'),
        tr('pending-approval', 'e'),
      ],
    });
    expect(unknown(r)).toEqual([]);
  });

  it('ignores text inside quotes', () => {
    const r = graph(
      act('task-1', 'TaskActivity', {
        decisionConditions: {
          a: `decision == 'maker_decisionTaken' or note == "ghost_decision" or note == 'it\\'s ghost_decision'`,
        },
      }),
    );
    expect(unknown(r)).toEqual([]);
  });

  it('compares the prefix case-sensitively', () => {
    const r = graph(
      act('task-1', 'TaskActivity', { decisionConditions: { a: "Task_1_decisionTaken == 'P'" } }),
    );
    expect(unknown(r)).toHaveLength(1);
  });

  it('scans transition conditions (without a suggestion) and routingConditions', () => {
    const r = validateGraph({
      activities: [
        act('s', 'StartActivity'),
        act('route', 'RoutingActivity', { routingConditions: { a: "ghost_decision == 'x'" } }),
        act('e', 'EndActivity'),
      ],
      transitions: [
        tr('s', 'route'),
        tr('route', 'e', "nobody_decisionTaken == 'P'", { id: 'edge-1' }),
      ],
    });
    const issues = unknown(r);
    expect(issues.map(i => i.i18n?.key).sort()).toEqual([
      'unknownDecisionVariable',
      'unknownDecisionVariableTransition',
    ]);
    expect(issues.find(i => i.transitionId === 'edge-1')?.message).toContain(
      'nobody_decisionTaken',
    );
  });

  it('reports one variable once per activity', () => {
    const r = graph(
      act('task-1', 'TaskActivity', {
        decisionConditions: { a: "x_decisionTaken == 'A'", b: "x_decisionTaken == 'B'" },
      }),
    );
    expect(unknown(r)).toHaveLength(1);
  });

  it.each(Object.entries({ collateral, quotation, feeAppointment, documentFollowup }))(
    'live definition %s has none',
    (_name, json) => {
      expect(unknown(validateGraph(normalizeSchema(json as Record<string, unknown>)))).toEqual([]);
    },
  );
});

describe('INVALID_SWITCH_CASE_OPERATOR', () => {
  const lintCases = (cases: string[]) =>
    validateGraph({
      activities: [
        act('s', 'StartActivity'),
        act('sw', 'SwitchActivity', { expression: 'amount', cases }),
        act('e', 'EndActivity'),
      ],
      transitions: [tr('s', 'sw'), tr('sw', 'e')],
    }).errors.filter(e => e.code === 'INVALID_SWITCH_CASE_OPERATOR');

  it.each([
    ['= 100', '=='],
    ['=100', '=='],
    ['  = 100', '=='],
    ['=> 5', '>='],
    ['=< 5', '<='],
  ])('flags %j and suggests %s', (c, suggestion) => {
    const [issue] = lintCases([c]);
    expect(issue.activityId).toBe('sw');
    expect(issue.i18n?.params).toMatchObject({ case: c, suggestion });
  });

  it.each(['== 100', '>= 5', '<= 5', '!= 5', '> 5', '< 5', 'High', ''])('does not flag %j', c => {
    expect(lintCases([c])).toEqual([]);
  });

  it('flags only the offending cases', () => {
    expect(lintCases(['High', '= 1', '== 2', '=< 3'])).toHaveLength(2);
  });
});

describe('FORK_BRANCH_NEVER_JOINS', () => {
  const lintFork = (steps: Activity[], transitions: Transition[]) =>
    validateGraph({
      activities: [
        act('s', 'StartActivity'),
        act('f', 'ForkActivity', {
          branches: [
            { id: 'b1', name: 'B1' },
            { id: 'b2', name: 'B2' },
          ],
          forkType: 'all',
        }),
        ...steps,
        act('j', 'JoinActivity', { forkId: 'f' }),
        act('e', 'EndActivity'),
      ],
      transitions: [
        tr('s', 'f'),
        tr('f', steps[0].id, null, { properties: { branchId: 'b1' } }),
        tr('f', 'ok', null, { properties: { branchId: 'b2' } }),
        tr('ok', 'j'),
        tr('j', 'e'),
        ...transitions,
      ],
    }).errors.filter(e => e.code === 'FORK_BRANCH_NEVER_JOINS');
  const ok = act('ok', 'TaskActivity');

  it('flags a step in a branch that has no way out', () => {
    const issues = lintFork([act('dead', 'TaskActivity'), ok], []);
    expect(issues.map(i => i.activityId)).toEqual(['dead']);
  });

  it('flags a step that only has an exception edge', () => {
    const issues = lintFork(
      [act('dead', 'TaskActivity'), ok],
      [tr('dead', 'ok', 'x', { type: 'Exception' })],
    );
    expect(issues.map(i => i.activityId)).toEqual(['dead']);
  });

  it('flags the one decision path that dead-ends, not the step that decides', () => {
    const issues = lintFork(
      [act('decide', 'TaskActivity'), act('good', 'TaskActivity'), act('bad', 'TaskActivity'), ok],
      [
        tr('decide', 'good', "decide_decisionTaken == 'A'"),
        tr('decide', 'bad', "decide_decisionTaken == 'B'"),
        tr('good', 'j'),
      ],
    );
    expect(issues.map(i => i.activityId)).toEqual(['bad']);
  });

  it('does not flag a branch that reaches its Join', () => {
    expect(lintFork([act('step', 'TaskActivity'), ok], [tr('step', 'j')])).toEqual([]);
  });

  it('does not flag steps before the Fork', () => {
    const r = lintFork([act('step', 'TaskActivity'), ok], [tr('step', 'j')]);
    expect(r.map(i => i.activityId)).not.toContain('s');
  });

  it.each(Object.entries({ collateral, quotation, feeAppointment, documentFollowup }))(
    'live definition %s has none',
    (_name, json) => {
      const r = validateGraph(normalizeSchema(json as Record<string, unknown>));
      expect(r.errors.filter(e => e.code === 'FORK_BRANCH_NEVER_JOINS')).toEqual([]);
    },
  );
});

describe('FORK_WITHOUT_JOIN', () => {
  const lint = (joinForkId: string | null) =>
    validateGraph({
      activities: [
        act('s', 'StartActivity'),
        act('f', 'ForkActivity', { branches: [{ id: 'b1', name: 'B1' }], forkType: 'all' }),
        act('t', 'TaskActivity'),
        ...(joinForkId === null ? [] : [act('j', 'JoinActivity', { forkId: joinForkId })]),
        act('e', 'EndActivity'),
      ],
      transitions: [
        tr('s', 'f'),
        tr('f', 't', null, { properties: { branchId: 'b1' } }),
        tr('t', joinForkId === null ? 'e' : 'j'),
        ...(joinForkId === null ? [] : [tr('j', 'e')]),
      ],
    }).errors.filter(e => e.code === 'FORK_WITHOUT_JOIN');

  it('flags a Fork with no Join at all, on the Fork', () => {
    expect(lint(null).map(i => i.activityId)).toEqual(['f']);
  });

  it('flags a Fork whose Join points at something else', () => {
    expect(lint('other').map(i => i.activityId)).toEqual(['f']);
  });

  it('does not flag a matched Fork and Join', () => {
    expect(lint('f')).toEqual([]);
  });

  it.each(Object.entries({ collateral, quotation, feeAppointment, documentFollowup }))(
    'live definition %s has none',
    (_name, json) => {
      const r = validateGraph(normalizeSchema(json as Record<string, unknown>));
      expect(r.errors.filter(e => e.code === 'FORK_WITHOUT_JOIN')).toEqual([]);
    },
  );
});

describe('DUPLICATE_JOIN_FOR_FORK', () => {
  const lint = (joins: string[]) =>
    validateGraph({
      activities: [
        act('s', 'StartActivity'),
        act('f', 'ForkActivity', { branches: [{ id: 'b1', name: 'B1' }], forkType: 'all' }),
        act('t', 'TaskActivity'),
        ...joins.map(id => act(id, 'JoinActivity', { forkId: 'f' })),
        act('e', 'EndActivity'),
      ],
      transitions: [
        tr('s', 'f'),
        tr('f', 't', null, { properties: { branchId: 'b1' } }),
        tr('t', joins[0]),
        ...joins.map(j => tr(j, 'e')),
      ],
    }).errors.filter(e => e.code === 'DUPLICATE_JOIN_FOR_FORK');

  it('flags each extra Join, not the first', () => {
    expect(lint(['j1', 'j2', 'j3']).map(i => i.activityId)).toEqual(['j2', 'j3']);
  });

  it('one Join per Fork is fine', () => {
    expect(lint(['j1'])).toEqual([]);
  });

  it.each(Object.entries({ collateral, quotation, feeAppointment, documentFollowup }))(
    'live definition %s has none',
    (_name, json) => {
      const r = validateGraph(normalizeSchema(json as Record<string, unknown>));
      expect(r.errors.filter(e => e.code === 'DUPLICATE_JOIN_FOR_FORK')).toEqual([]);
    },
  );
});

describe('DUPLICATE_JOIN_FOR_FORK groups on every non-blank forkId', () => {
  it('two Joins naming the same id that is not a Fork: the second is flagged too', () => {
    const r = validateGraph({
      activities: [
        act('s', 'StartActivity'),
        act('j1', 'JoinActivity', { forkId: 'ghost' }),
        act('j2', 'JoinActivity', { forkId: 'ghost' }),
        act('e', 'EndActivity'),
      ],
      transitions: [tr('s', 'j1'), tr('j1', 'j2'), tr('j2', 'e')],
    });
    expect(
      r.errors.filter(e => e.code === 'DUPLICATE_JOIN_FOR_FORK').map(e => e.activityId),
    ).toEqual(['j2']);
  });
});
