import { beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { render, screen, waitFor } from '@/test/test-utils';
import { server } from '@/test/mocks/server';
import type { ApprovalTier } from './decisionHelpers';
import DecisionSection, { DecisionConfirmSummary } from './DecisionSection';

/**
 * The verifier's approval tier inside the Decision section: the cards appear only at the
 * verification step, on Proceed, once the criterion is known; below-criterion cards are disabled;
 * the route preview and the confirm summary follow the tier. The appraisal namespace is loaded in
 * English here, so texts are asserted as English.
 */

vi.mock('@/features/appraisal/context/AppraisalContext', async importOriginal => ({
  ...(await importOriginal<typeof import('@/features/appraisal/context/AppraisalContext')>()),
  useIsTaskOwner: () => true,
  useActivityId: () => undefined,
  useWorkflowInstanceId: () => undefined,
}));

const VERIFY = 'int-appraisal-verification';

const state = {
  criterion: { appraisalValue: 15_250_000, criterionTier: 2 } as Record<string, number>,
  criterionStatus: 200,
  criterionHits: 0,
};

beforeEach(() => {
  state.criterion = { appraisalValue: 15_250_000, criterionTier: 2 };
  state.criterionStatus = 200;
  state.criterionHits = 0;
  server.use(
    http.get('*/api/workflows/instances/w1/activities/:activityId/actions', () =>
      HttpResponse.json({
        activityId: VERIFY,
        activityName: 'Verification',
        actions: [
          {
            value: 'P',
            label: 'Proceed',
            movement: 'F',
            assignmentMode: 'system',
            targetActivityId: 'pending-approval',
          },
          {
            value: 'R',
            label: 'Route Back',
            movement: 'B',
            assignmentMode: 'system',
            targetActivityId: 'int-appraisal-check',
          },
        ],
      }),
    ),
    http.get('*/api/workflows/instances/w1/task-history', () =>
      HttpResponse.json({
        items: [
          {
            taskId: 't1',
            taskName: 'IntAppraisalVerification',
            taskDescription: 'Internal Appraisal Verification',
            assignedTo: 'U1',
            assignedToDisplayName: 'Me',
            assignedType: '1',
            assignedAt: '2026-11-28T08:30:00Z',
            completedAt: null,
            actionTaken: null,
            movement: null,
            remark: null,
          },
        ],
      }),
    ),
    http.get('*/api/workflows/instances/w1/approval-tier-criterion', () => {
      state.criterionHits += 1;
      return state.criterionStatus === 200
        ? HttpResponse.json(state.criterion)
        : new HttpResponse(null, { status: state.criterionStatus });
    }),
  );
});

const Harness = ({
  activityId = VERIFY,
  initial = 'P',
}: {
  activityId?: string;
  initial?: string;
}) => {
  const [decision, setDecision] = useState<string | null>(initial);
  const [pick, setPick] = useState<ApprovalTier | null>(null);
  const [reason, setReason] = useState('');
  return (
    <DecisionSection
      selectedDecision={decision}
      onDecisionChange={setDecision}
      comments=""
      onCommentsChange={vi.fn()}
      selectedAssigneeUserId={null}
      onAssigneeChange={vi.fn()}
      selectedReasonCode={null}
      onReasonChange={vi.fn()}
      tierPick={pick}
      onTierPickChange={setPick}
      tierReason={reason}
      onTierReasonChange={setReason}
      workflowInstanceId="w1"
      activityId={activityId}
      showCommitteeVotes={false}
      isAppraisalTerminal={false}
    />
  );
};

const radios = () => screen.getAllByRole('radio', { name: /^Tier / });

describe('DecisionSection approval tier', () => {
  it('shows the cards on Proceed, the criterion selected and the lower tier disabled', async () => {
    render(<Harness />);
    await screen.findByRole('radiogroup', { name: /Approval tier/ });
    const [t1, t2, t3] = radios();
    expect(t1).toBeDisabled();
    expect(t2).toBeChecked();
    expect(t3).toBeEnabled();
    // Tier 2 goes straight to the committee: one ghost row, no meeting.
    expect(await screen.findByText('Committee Approval')).toBeInTheDocument();
    expect(screen.queryByText('Pending Meeting')).not.toBeInTheDocument();
  });

  it('a pick of tier 3 asks for a reason and previews the meeting, then the committee', async () => {
    const { user } = render(<Harness />);
    await screen.findByRole('radiogroup', { name: /Approval tier/ });
    await user.click(radios()[2]);
    expect(screen.getByText('Why a tier above the criterion')).toBeInTheDocument();
    expect(await screen.findByText('Pending Meeting')).toBeInTheDocument();
    expect(screen.getByText('Committee Approval')).toBeInTheDocument();
  });

  it('has no cards on Route Back', async () => {
    render(<Harness initial="R" />);
    await screen.findByText('Route Back');
    await waitFor(() =>
      expect(screen.queryByRole('radiogroup', { name: /Approval tier/ })).not.toBeInTheDocument(),
    );
  });

  it('has no cards at any other step', async () => {
    render(<Harness activityId="int-appraisal-check" />);
    await screen.findByText('Proceed');
    expect(state.criterionHits).toBe(0);
    expect(screen.queryByRole('radiogroup', { name: /Approval tier/ })).not.toBeInTheDocument();
  });

  it('has no cards when the criterion cannot be loaded', async () => {
    state.criterionStatus = 500;
    render(<Harness />);
    await screen.findByText('Proceed');
    await waitFor(() => expect(state.criterionHits).toBe(1));
    expect(screen.queryByRole('radiogroup', { name: /Approval tier/ })).not.toBeInTheDocument();
  });
});

describe('DecisionConfirmSummary approval tier', () => {
  const proceed = {
    value: 'P',
    label: 'Proceed',
    movement: 'F',
    assignmentMode: 'system',
    targetActivityId: 'pending-approval',
  };
  const summary = (over: Record<string, unknown>) =>
    render(
      <DecisionConfirmSummary
        action={proceed}
        activityId={VERIFY}
        workflowInstanceId="w1"
        assigneeUserId={null}
        reasonCode={null}
        comments=""
        {...over}
      />,
    );

  it('says "per criterion" with no reason row', () => {
    summary({ approvalTier: 2, criterionTier: 2, approvalTierReason: 'ignored' });
    expect(screen.getByText('Tier 2 · Committee (per criterion)')).toBeInTheDocument();
    expect(screen.queryByText('Reason for tier')).not.toBeInTheDocument();
  });

  it('names the override and its reason', () => {
    summary({ approvalTier: 3, criterionTier: 2, approvalTierReason: 'complex collateral' });
    expect(
      screen.getByText('Tier 3 · Committee (with Meeting) (above criterion, tier 2)'),
    ).toBeInTheDocument();
    expect(screen.getByText('complex collateral')).toBeInTheDocument();
    expect(screen.getByText('Pending Meeting (meeting queue)')).toBeInTheDocument();
  });
});
