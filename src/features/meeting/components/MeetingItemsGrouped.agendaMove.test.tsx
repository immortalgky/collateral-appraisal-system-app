import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import toast from 'react-hot-toast';
import axios from '@shared/api/axiosInstance';
import { render, screen, waitFor, within } from '@/test/test-utils';
import type { AppraisalType, MeetingDetailDto, MeetingItemDto, MeetingStatus } from '../api/types';
import MeetingItemsGrouped from './MeetingItemsGrouped';

vi.mock('@shared/api/axiosInstance', () => ({ default: { patch: vi.fn() } }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const patch = vi.mocked(axios.patch);

const makeItem = (id: string, no: string, type: AppraisalType, override: AppraisalType | null) =>
  ({
    id,
    appraisalId: `appraisal-${id}`,
    appraisalNumber: no,
    kind: 'Decision',
    appraisalType: type,
    agendaOverride: override,
    itemDecision: 'Pending',
    customerName: `Customer ${no}`,
    appraisalStaff: 'Staff',
    appraisedValue: 1000,
  }) as MeetingItemDto;

// ST-1 sits on its own agenda; ST-2 is a ReAppraisal moved to agenda 3 (New).
const meetingWith = (status: MeetingStatus): MeetingDetailDto =>
  ({
    id: 'm1',
    status,
    members: [],
    items: {
      decisionItems: [
        {
          group: 'New',
          items: [
            makeItem('i1', 'ST-1', 'New', null),
            makeItem('i2', 'ST-2', 'ReAppraisal', 'New'),
          ],
        },
      ],
      acknowledgementItems: [
        {
          group: '1',
          items: [{ ...makeItem('i3', 'ACK-1', 'New', null), kind: 'Acknowledgement' }],
        },
      ],
    },
  }) as unknown as MeetingDetailDto;

const setup = (status: MeetingStatus, canMoveAgenda = true) =>
  render(
    <MeetingItemsGrouped
      meeting={meetingWith(status)}
      canReleaseItems={false}
      canRemoveItems={false}
      canRecallItems={false}
      canMoveAgenda={canMoveAgenda}
    />,
  );

describe('Decision item agenda move', () => {
  beforeEach(() => {
    patch.mockReset();
    patch.mockResolvedValue({});
  });

  it('shows the move button on Decision rows only, and only when allowed', () => {
    setup('New');
    expect(screen.getAllByRole('button', { name: /^Move agenda for / })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Move agenda for ACK-1' })).toBeNull();
  });

  it('hides the button when the caller is not allowed to move', () => {
    setup('New', false);
    expect(screen.queryByRole('button', { name: /^Move agenda for / })).toBeNull();
  });

  it('shows the Decision group counts without an agenda number', () => {
    setup('New');
    const heading = screen.getByRole('heading', { name: 'New Appraisals' });
    expect(heading.nextElementSibling?.textContent).toBe('2');
    expect(screen.queryByText(/Agenda \d/)).toBeNull();
  });

  it('marks a moved row with a chip naming the original agenda', () => {
    setup('New');
    expect(screen.getByText('Moved from Re-Appraisals')).toBeTruthy();
    expect(screen.getAllByText(/^Moved from/)).toHaveLength(1);
  });

  it('opens one panel at a time with system/current tags', async () => {
    const { user } = setup('New');
    await user.click(screen.getByRole('button', { name: 'Move agenda for ST-2' }));
    expect(screen.getByText('System default: Re-Appraisals (from appraisal type)')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Current/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: /System default/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore system default' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Move agenda for ST-1' }));
    expect(screen.queryByText('Move ST-2 to agenda')).toBeNull();
    expect(screen.getByText('Move ST-1 to agenda')).toBeTruthy();
    // ST-1 was never moved, so no reset button.
    expect(screen.queryByRole('button', { name: 'Restore system default' })).toBeNull();
  });

  it('picking the current agenda does nothing', async () => {
    const { user } = setup('InvitationSent');
    await user.click(screen.getByRole('button', { name: 'Move agenda for ST-2' }));
    await user.click(screen.getByRole('button', { name: /Current/ }));
    expect(patch).not.toHaveBeenCalled();
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('moves immediately while the meeting is New', async () => {
    const { user } = setup('New');
    await user.click(screen.getByRole('button', { name: 'Move agenda for ST-1' }));
    await user.click(screen.getByRole('button', { name: /Progressive Appraisals/ }));
    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith('/meetings/m1/items/i1/agenda', { agenda: 'Progressive' }),
    );
  });

  it('asks for confirmation once the invitation went out, then sends null for a reset', async () => {
    const { user } = setup('InvitationSent');
    await user.click(screen.getByRole('button', { name: 'Move agenda for ST-2' }));
    await user.click(screen.getByRole('button', { name: 'Restore system default' }));
    expect(patch).not.toHaveBeenCalled();
    const dialog = document.querySelector('dialog') as HTMLElement;
    expect(within(dialog).getByText('Move ST-2 to Re-Appraisals?')).toBeTruthy();

    await user.click(within(dialog).getByText('Confirm move'));
    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith('/meetings/m1/items/i2/agenda', { agenda: null }),
    );
  });

  it('cancelling the confirmation sends nothing', async () => {
    const { user } = setup('InProgress');
    await user.click(screen.getByRole('button', { name: 'Move agenda for ST-1' }));
    await user.click(screen.getByRole('button', { name: /Pre-Appraisals/ }));
    const dialog = document.querySelector('dialog') as HTMLElement;
    await user.click(within(dialog).getByText('Cancel'));
    expect(patch).not.toHaveBeenCalled();
  });

  it('still confirms a reset when the appraisal type is unknown, and shows the chip', async () => {
    const meeting = meetingWith('InvitationSent');
    const moved = meeting.items.decisionItems[0].items[1];
    moved.appraisalType = null;
    const { user } = render(
      <MeetingItemsGrouped
        meeting={meeting}
        canReleaseItems={false}
        canRemoveItems={false}
        canRecallItems={false}
        canMoveAgenda
      />,
    );
    expect(screen.getByText('Moved from Other')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Move agenda for ST-2' }));
    await user.click(screen.getByRole('button', { name: 'Restore system default' }));
    const dialog = document.querySelector('dialog') as HTMLElement;
    expect(within(dialog).getByText('Move ST-2 to Other?')).toBeTruthy();
    await user.click(within(dialog).getByText('Confirm move'));
    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith('/meetings/m1/items/i2/agenda', { agenda: null }),
    );
  });

  it('locks the move button and Close while a move is in flight', async () => {
    patch.mockReturnValue(new Promise(() => {}));
    const { user } = setup('New');
    await user.click(screen.getByRole('button', { name: 'Move agenda for ST-1' }));
    await user.click(screen.getByRole('button', { name: /Progressive Appraisals/ }));
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Move agenda for ST-1' }) as HTMLButtonElement)
          .disabled,
      ).toBe(true),
    );
    expect((screen.getByRole('button', { name: 'Close' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('still toasts when the panel unmounts mid-request, and does not reopen it later', async () => {
    let finish: (v: unknown) => void = () => {};
    patch.mockReturnValue(new Promise(res => (finish = res)));
    const props = {
      meeting: meetingWith('New'),
      canReleaseItems: false,
      canRemoveItems: false,
      canRecallItems: false,
    };
    const { user, rerender } = render(<MeetingItemsGrouped {...props} canMoveAgenda />);
    await user.click(screen.getByRole('button', { name: 'Move agenda for ST-1' }));
    await user.click(screen.getByRole('button', { name: /Progressive Appraisals/ }));
    await waitFor(() => expect(patch).toHaveBeenCalled());

    rerender(<MeetingItemsGrouped {...props} canMoveAgenda={false} />);
    expect(screen.queryByText('Move ST-1 to agenda')).toBeNull();
    finish({});
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Agenda moved'));

    rerender(<MeetingItemsGrouped {...props} canMoveAgenda />);
    expect(screen.queryByText('Move ST-1 to agenda')).toBeNull();
  });
});
