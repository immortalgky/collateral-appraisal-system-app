import { describe, expect, it } from 'vitest';
import '@/i18n';
import { render, screen } from '@/test/test-utils';
import type { MeetingItemDto } from '../../api/types';
import NowDecidingPanel from './NowDecidingPanel';

const item = (over: Partial<MeetingItemDto>) =>
  ({
    id: 'i1',
    appraisalId: 'a1',
    appraisalNumber: 'ST-1',
    appraisalType: 'ReAppraisal',
    agendaOverride: null,
    itemDecision: 'Pending',
    customerName: 'C',
    appraisalStaff: 'S',
    appraisedValue: 1,
    ...over,
  }) as MeetingItemDto;

const show = (i: MeetingItemDto) =>
  render(<NowDecidingPanel meetingId="m1" item={i} remaining={1} canDecide={false} />);

describe('NowDecidingPanel agenda label', () => {
  it('shows the appraisal type when the item was not moved', () => {
    show(item({}));
    expect(screen.getByText('Re-Appraisals')).toBeTruthy();
  });

  it('follows the agenda override of a moved item', () => {
    show(item({ agendaOverride: 'New' }));
    expect(screen.getByText('New Appraisals')).toBeTruthy();
    expect(screen.queryByText('Re-Appraisals')).toBeNull();
  });
});
