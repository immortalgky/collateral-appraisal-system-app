import { describe, expect, it } from 'vitest';
import '@/i18n';
import { render, screen } from '@/test/test-utils';
import type { GetApprovalListResponse } from '../../api/decisionSummary';
import { ApprovalListPanel } from './ApprovalListPanel';

const member = (username: string, voted: boolean) => ({
  username,
  displayName: username,
  role: 'Member',
  status: voted ? ('Voted' as const) : ('Pending' as const),
  vote: voted ? 'approve' : null,
  comments: null,
  votedAt: voted ? '2026-12-11T03:28:00Z' : null,
  isCurrentUser: false,
});

const base = (status: GetApprovalListResponse['status']): GetApprovalListResponse => ({
  activityId: 'pending-approval',
  committeeName: 'Sub Committee',
  committeeCode: 'SUB_COMMITTEE',
  tier: 1,
  totalMembers: 3,
  votesReceived: 2,
  quorumMet: true,
  majorityMet: true,
  status,
  members: [member('alice', true), member('bob', true), member('carol', false)],
  conditions: [],
  meetingRef: null,
});

describe('ApprovalListPanel member rows', () => {
  it('lists only the members who voted once the book is finished', () => {
    render(<ApprovalListPanel data={base('Approved')} closed />);
    expect(screen.getByText('alice')).toBeInTheDocument();
    expect(screen.getByText('bob')).toBeInTheDocument();
    expect(screen.queryByText('carol')).not.toBeInTheDocument();
    expect(screen.queryByText('Pending')).not.toBeInTheDocument();
    // counters unchanged
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
  });

  it('filters a Returned round too when the book is finished', () => {
    render(<ApprovalListPanel data={base('Returned')} closed />);
    expect(screen.queryByText('carol')).not.toBeInTheDocument();
  });

  it('keeps pending members while the round is live', () => {
    render(<ApprovalListPanel data={base('Pending')} />);
    expect(screen.getByText('carol')).toBeInTheDocument();
  });

  // A reopened round: the counts say Approved but members are still being asked to vote.
  it('keeps pending members of a live round whose status already reads Approved', () => {
    render(<ApprovalListPanel data={base('Approved')} />);
    expect(screen.getByText('carol')).toBeInTheDocument();
  });

  // The solo card grid is CSS under .dz-grid--solo, keyed on these hooks; the markup is one list of
  // one card per member in both layouts, so the filter above applies to both.
  it('marks the list and each member for the solo card grid', () => {
    const { container } = render(<ApprovalListPanel data={base('Approved')} closed />);
    expect(container.querySelector('.dz-approval > ul.dz-members')).not.toBeNull();
    expect(container.querySelectorAll('.dz-members > li.dz-member')).toHaveLength(2);
    expect(container.querySelector('.dz-approval > .dz-stats')).not.toBeNull();
  });
});
