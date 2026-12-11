import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { render, screen } from '@/test/test-utils';
import DecisionSection from './DecisionSection';

/**
 * A read-only viewer with no decision and no comment has nothing in the right column, so the left
 * column (votes + tracking) takes the full width. Task owners and viewers with a decision or
 * comment keep both columns.
 */

const state = { isTaskOwner: false };
vi.mock('@/features/appraisal/context/AppraisalContext', async importOriginal => ({
  ...(await importOriginal<typeof import('@/features/appraisal/context/AppraisalContext')>()),
  useIsTaskOwner: () => state.isTaskOwner,
  useActivityId: () => undefined,
  useWorkflowInstanceId: () => undefined,
}));

const renderSection = (props: { selectedDecision?: string | null; comments?: string } = {}) =>
  render(
    <DecisionSection
      selectedDecision={props.selectedDecision ?? null}
      onDecisionChange={vi.fn()}
      comments={props.comments ?? ''}
      onCommentsChange={vi.fn()}
      selectedAssigneeUserId={null}
      onAssigneeChange={vi.fn()}
      selectedReasonCode={null}
      onReasonChange={vi.fn()}
      tierPick={null}
      onTierPickChange={vi.fn()}
      tierReason=""
      onTierReasonChange={vi.fn()}
      showCommitteeVotes={false}
      isAppraisalTerminal
      appraisalId="ap1"
    />,
  );

const grid = (c: HTMLElement) => c.querySelector('.dz-grid');

describe('DecisionSection solo layout', () => {
  it('drops the right column for a read-only viewer with no decision and no comment', () => {
    state.isTaskOwner = false;
    const { container } = renderSection();
    expect(grid(container)).toHaveClass('dz-grid--solo');
    expect(container.querySelector('.dz-right')).toBeNull();
  });

  it('keeps two columns for a task owner', () => {
    state.isTaskOwner = true;
    const { container } = renderSection();
    expect(grid(container)).not.toHaveClass('dz-grid--solo');
    expect(container.querySelector('.dz-right')).not.toBeNull();
  });

  it('keeps two columns for a read-only viewer with comments', () => {
    state.isTaskOwner = false;
    const { container } = renderSection({ comments: 'Looks fine' });
    expect(grid(container)).not.toHaveClass('dz-grid--solo');
    expect(screen.getByText('No decision made')).toBeInTheDocument();
    expect(screen.getByText('Looks fine')).toBeInTheDocument();
  });

  it('keeps two columns for a read-only viewer with a decision', () => {
    state.isTaskOwner = false;
    const { container } = renderSection({ selectedDecision: 'approve' });
    expect(grid(container)).not.toHaveClass('dz-grid--solo');
    expect(container.querySelector('.dz-right')).not.toBeNull();
  });
});
