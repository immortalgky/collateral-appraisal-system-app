import { describe, expect, it } from 'vitest';
import type { ActivityAction } from '@/features/appraisal/api/workflow';
import {
  approvalTierInput,
  commentMaxLength,
  COMMITTEE_ACTIVITY_ID,
  currentStepOf,
  deriveForceSellingPriceReview,
  endsWorkflow,
  resolveApprovalTier,
  resolveLiftoff,
  sameUser,
  stepHasTitle,
} from './decisionHelpers';

describe('currentStepOf', () => {
  it('is the LAST in-progress row, and undefined when none is', () => {
    const rows = [
      { id: 1, status: 'completed' },
      { id: 2, status: 'in_progress' },
      { id: 3, status: 'completed' },
      { id: 4, status: 'in_progress' },
    ];
    expect(currentStepOf(rows)?.id).toBe(4);
    expect(currentStepOf(rows.slice(0, 1))).toBeUndefined();
    expect(currentStepOf([])).toBeUndefined();
  });
});

const action = (value: string, movement?: string): ActivityAction => ({
  value,
  label: value,
  movement,
  assignmentMode: 'system',
  targetActivityId: null,
});

interface Over {
  isCompleted?: boolean;
  activityId?: string;
  nextActivityId?: string | null;
}

const run = (
  a: ActivityAction | null,
  { isCompleted = false, activityId, nextActivityId = null }: Over = {},
) => resolveLiftoff({ action: a, isCompleted, activityId, nextActivityId });

const vote = { activityId: COMMITTEE_ACTIVITY_ID };

describe('resolveLiftoff scene', () => {
  it('is final once the workflow has completed', () => {
    expect(run(action('submit', 'F'), { isCompleted: true }).scene).toBe('final');
  });

  it('forwards a plain forward action, and when no action is known', () => {
    expect(run(action('submit', 'F')).scene).toBe('forward');
    expect(run(action('submit')).scene).toBe('forward');
    expect(run(null).scene).toBe('forward');
  });

  it('routes back on movement B and cancels on movement C', () => {
    expect(run(action('send_to_maker', 'B')).scene).toBe('routeBack');
    expect(run(action('void', 'C')).scene).toBe('cancel');
  });

  it('keeps cancel / route back when they also end the workflow', () => {
    expect(run(action('void', 'C'), { isCompleted: true }).scene).toBe('cancel');
    expect(run(action('send_to_maker', 'B'), { isCompleted: true }).scene).toBe('routeBack');
  });

  it('ignores label keywords outside the committee', () => {
    expect(run(action('approve', 'F')).scene).toBe('forward');
    expect(run(action('reject')).scene).toBe('forward');
  });

  it('stamps committee votes by value', () => {
    expect(run(action('approve'), vote).scene).toBe('approve');
    expect(run(action('REJECT'), vote).scene).toBe('reject');
    expect(run(action('route_back'), vote).scene).toBe('routeBack');
    expect(run(action('abstain'), vote).scene).toBe('forward');
  });
});

describe('resolveLiftoff voteOutcome', () => {
  it('is null outside the committee', () => {
    const res = run(action('submit', 'F'), { nextActivityId: 'x', isCompleted: true });
    expect(res.voteOutcome).toBeNull();
  });

  it('is pending only while the work is still on the committee step', () => {
    const stay = run(action('approve'), { ...vote, nextActivityId: COMMITTEE_ACTIVITY_ID });
    expect(stay.voteOutcome).toBe('pending');
  });

  it('is moved when the work went to a different step', () => {
    const res = run(action('approve'), { ...vote, nextActivityId: 'int-offline-book-keyin' });
    expect(res.voteOutcome).toBe('moved');
    expect(res.scene).toBe('approve');
  });

  it('is moved, not pending, when the server reports no next step', () => {
    expect(run(action('approve'), vote).voteOutcome).toBe('moved');
  });

  it('keeps reject / route-back votes pending while on the committee step', () => {
    const stay = { ...vote, nextActivityId: COMMITTEE_ACTIVITY_ID };
    const reject = run(action('reject'), stay);
    expect(reject.scene).toBe('reject');
    expect(reject.voteOutcome).toBe('pending');
    const back = run(action('route_back'), stay);
    expect(back.scene).toBe('routeBack');
    expect(back.voteOutcome).toBe('pending');
  });

  it('is moved when a route_back vote sent the work to an earlier step', () => {
    const res = run(action('route_back'), { ...vote, nextActivityId: 'some-earlier-step' });
    expect(res.scene).toBe('routeBack');
    expect(res.voteOutcome).toBe('moved');
  });

  it('is ended only when the vote completed the workflow', () => {
    expect(run(action('approve'), { ...vote, isCompleted: true }).voteOutcome).toBe('ended');
    const both = run(action('approve'), { ...vote, isCompleted: true, nextActivityId: 'x' });
    expect(both.voteOutcome).toBe('ended');
  });
});

describe('endsWorkflow', () => {
  const act = (
    value: string,
    movement: string,
    targetActivityId: string | null,
  ): ActivityAction => ({
    value,
    label: value,
    movement,
    assignmentMode: 'system',
    targetActivityId,
  });

  it('only a missing target ends the workflow, not a target we have no title for', () => {
    expect(endsWorkflow(act('done', 'F', null))).toBe(true);
    expect(endsWorkflow(act('done', 'F', ''))).toBe(true);
    expect(endsWorkflow(act('go', 'F', 'some-unknown-step'))).toBe(false);
    expect(endsWorkflow(act('go', 'F', 'appraisal-assignment'))).toBe(false);
    expect(endsWorkflow(act('cancel', 'C', null))).toBe(false);
  });
});

describe('stepHasTitle', () => {
  // Real history rows: TaskName is a code, TaskDescription is the readable title.
  const row = (taskName: string, taskDescription: string | null) => ({
    stepName: taskName,
    taskDescription,
  });

  const TITLE = 'Appraisal Initiation Check';

  it('matches the description to the activity title, ignoring case and outer spaces', () => {
    expect(stepHasTitle(row('InitiationCheck', TITLE), TITLE)).toBe(true);
    expect(stepHasTitle(row('InitiationCheck', TITLE), TITLE.toLowerCase())).toBe(true);
    expect(stepHasTitle(row('x', `  ${TITLE} `), TITLE)).toBe(true);
  });

  it('does not match a different step, and the code alone is not the title', () => {
    expect(stepHasTitle(row('InitiationCheck', TITLE), 'Appraisal Initiation')).toBe(false);
    const assignment = row('AppraisalAssignment', 'Appraisal Assignment');
    expect(stepHasTitle(assignment, 'AppraisalAssignment')).toBe(false);
  });

  it('falls back to the name without a description, and never matches an unknown title', () => {
    expect(stepHasTitle(row(TITLE, null), TITLE)).toBe(true);
    expect(stepHasTitle(row('x', TITLE), null)).toBe(false);
  });
});

describe('sameUser', () => {
  it('ignores case and treats an empty side as no match', () => {
    expect(sameUser('P5229', 'p5229')).toBe(true);
    expect(sameUser('P5229', 'P5230')).toBe(false);
    expect(sameUser(null, null)).toBe(false);
    expect(sameUser('P5229', undefined)).toBe(false);
  });
});

describe('deriveForceSellingPriceReview', () => {
  const base = {
    isBlock: false,
    unitTotal: undefined,
    unitForceSellingPrice: undefined,
    blockRate: undefined,
    effectiveRate: 70,
  };

  it('non-block: the effective rate of the reviewed total, to the nearest 1,000', () => {
    expect(deriveForceSellingPriceReview({ ...base, reviewedTotal: 1_234_567 })).toBe(864_000);
    expect(
      deriveForceSellingPriceReview({ ...base, reviewedTotal: 1_000_000, effectiveRate: null }),
    ).toBeNull();
    expect(deriveForceSellingPriceReview({ ...base, reviewedTotal: null })).toBeNull();
  });

  const block = {
    ...base,
    isBlock: true,
    unitTotal: 10_000_000,
    unitForceSellingPrice: 7_300_000,
    blockRate: 70,
  };

  it('block: equals the unit forced sale when the reviewed total is the unit total', () => {
    expect(deriveForceSellingPriceReview({ ...block, reviewedTotal: 10_000_000 })).toBe(7_300_000);
  });

  it('block: the unit total returns the unit forced sale exactly, not rounded to 1,000', () => {
    expect(
      deriveForceSellingPriceReview({
        ...block,
        unitForceSellingPrice: 7_000_550,
        reviewedTotal: 10_000_000,
      }),
    ).toBe(7_000_550);
  });

  it('block: float noise does not flip a half (715,000 on a 10M/7M block -> 501,000)', () => {
    expect(
      deriveForceSellingPriceReview({
        ...block,
        unitForceSellingPrice: 7_000_000,
        reviewedTotal: 715_000,
      }),
    ).toBe(501_000);
  });

  it('block: scales in proportion to the unit sums when the reviewer types another total', () => {
    // 9,000,000 x 0.73 = 6,570,000
    expect(deriveForceSellingPriceReview({ ...block, reviewedTotal: 9_000_000 })).toBe(6_570_000);
  });

  it('block: no unit total falls back to the resolved rate', () => {
    expect(
      deriveForceSellingPriceReview({ ...block, unitTotal: 0, reviewedTotal: 9_000_000 }),
    ).toBe(6_300_000);
  });
});

describe('resolveApprovalTier', () => {
  const crit = (criterionTier: 1 | 2 | 3) => ({ appraisalValue: 1, criterionTier });

  it('is the criterion until a higher tier is picked, and never below it', () => {
    expect(resolveApprovalTier(crit(2), action('P', 'F'), null)).toBe(2);
    expect(resolveApprovalTier(crit(2), action('P', 'F'), 3)).toBe(3);
    expect(resolveApprovalTier(crit(2), action('P', 'F'), 1)).toBe(2);
  });

  it('is null without a criterion (loading / failed) or when the pick is not a Proceed', () => {
    expect(resolveApprovalTier(undefined, action('P', 'F'), 3)).toBeNull();
    expect(resolveApprovalTier(crit(1), null, null)).toBeNull();
    expect(resolveApprovalTier(crit(1), action('R', 'B'), null)).toBeNull();
  });
});

describe('approvalTierInput', () => {
  it('sends nothing without a tier', () => {
    expect(approvalTierInput(null, 2, 'x')).toEqual({});
  });

  it('sends only the tier when it is the criterion', () => {
    expect(approvalTierInput(2, 2, 'ignored')).toEqual({ approvalTier: 2 });
  });

  it('adds the trimmed reason when above the criterion', () => {
    expect(approvalTierInput(3, 2, '  complex  ')).toEqual({
      approvalTier: 3,
      approvalTierReason: 'complex',
    });
  });
});

describe('commentMaxLength', () => {
  it('is the full 4000 unless the tier is above the criterion', () => {
    expect(commentMaxLength(null, undefined)).toBe(4000);
    expect(commentMaxLength(2, 2)).toBe(4000);
  });

  it('leaves room for the appended tier line with a 500-character reason', () => {
    // "Approval tier 3 (criterion 2): " is 31 characters, plus 500 and the newline.
    expect(commentMaxLength(3, 2)).toBe(4000 - (31 + 500 + 1));
  });
});
