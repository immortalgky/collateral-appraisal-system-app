import { beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { render, screen, waitFor, within } from '@/test/test-utils';
import { server } from '@/test/mocks/server';
import { useAuthStore } from '@features/auth/store';
import type { User } from '@features/auth/types';
import type { MeetingQueueItemDto } from '../api/types';
import MeetingQueuePage from './MeetingQueuePage';

/**
 * The queue's tier-origin column and the IntAdmin "send back" action. The test i18n returns keys,
 * so texts are asserted by key.
 */

const item = (over: Partial<MeetingQueueItemDto>): MeetingQueueItemDto => ({
  id: 'q1',
  appraisalId: 'a-by-value',
  appraisalNo: '69001601',
  facilityLimit: 1,
  appraisalValue: 45_800_000,
  workflowInstanceId: 'w1',
  activityId: 'pending-meeting',
  meetingId: null,
  status: 'Queued',
  enqueuedAt: '2026-11-24T10:12:00Z',
  customerName: 'บริษัท สยามพร็อพเพอร์ตี้ จำกัด',
  criterionTier: null,
  overrideReason: null,
  overriddenBy: null,
  overriddenByName: null,
  overriddenAt: null,
  routeBackTarget: null,
  ...over,
});

const overridden = item({
  id: 'q2',
  appraisalId: 'a-overridden',
  appraisalNo: '69001652',
  appraisalValue: 15_250_000,
  criterionTier: 2,
  overrideReason: 'หลักประกันมีความซับซ้อน',
  overriddenBy: 'U001',
  overriddenByName: 'ประภาพร สุขเจริญ',
  overriddenAt: '2026-11-28T09:05:00Z',
});

const userWith = (roles: string[]) =>
  ({ id: 'u', roles, permissions: [], groups: [], teams: [] }) as unknown as User;

const posted: { url: string; body: unknown }[] = [];

beforeEach(() => {
  posted.length = 0;
  useAuthStore.getState().setUser(userWith(['IntAdmin']));
  server.use(
    http.get('*/meetings/queue', () =>
      HttpResponse.json({ items: [item({}), overridden], count: 2, pageNumber: 0, pageSize: 20 }),
    ),
    http.post('*/meetings/queue/items/:appraisalId/routeback', async ({ request, params }) => {
      posted.push({ url: String(params.appraisalId), body: await request.json() });
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

describe('MeetingQueuePage tier origin', () => {
  it('shows "by value" for a tier-3-by-value case and the override chip, with its reason, for the rest', async () => {
    const { user } = render(<MeetingQueuePage />);
    await screen.findByText('69001652');
    expect(screen.getByText('tierOrigin.byValue')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'tierOrigin.chip' }));
    expect(await screen.findByText('“หลักประกันมีความซับซ้อน”')).toBeInTheDocument();
    expect(screen.getByText(/ประภาพร สุขเจริญ/)).toBeInTheDocument();
  });

  it('falls back to the user code when the override has no display name', async () => {
    server.use(
      http.get('*/meetings/queue', () =>
        HttpResponse.json({
          items: [{ ...overridden, overriddenByName: null }],
          count: 1,
          pageNumber: 0,
          pageSize: 20,
        }),
      ),
    );
    const { user } = render(<MeetingQueuePage />);
    await user.click(await screen.findByRole('button', { name: 'tierOrigin.chip' }));
    expect(await screen.findByText(/U001/)).toBeInTheDocument();
  });
});

describe('MeetingQueuePage send back to the appraisal team', () => {
  it.each([['IntAdmin'], ['Admin']])('is offered to %s', async role => {
    useAuthStore.getState().setUser(userWith([role]));
    render(<MeetingQueuePage />);
    await screen.findByText('69001601');
    expect(screen.getAllByRole('button', { name: 'buttons.routeBack' })).toHaveLength(2);
    expect(screen.getByText('columns.actions')).toBeInTheDocument();
  });

  it('is not offered to anyone else', async () => {
    useAuthStore.getState().setUser(userWith(['MeetingSecretary']));
    render(<MeetingQueuePage />);
    await screen.findByText('69001601');
    expect(screen.queryByRole('button', { name: 'buttons.routeBack' })).not.toBeInTheDocument();
    expect(screen.queryByText('columns.actions')).not.toBeInTheDocument();
  });

  it.each(['Internal', 'External', 'Offline'] as const)(
    'names the step for a %s case, and stays generic when the target is unknown',
    async target => {
      server.use(
        http.get('*/meetings/queue', () =>
          HttpResponse.json({
            items: [{ ...overridden, routeBackTarget: target }],
            count: 1,
            pageNumber: 0,
            pageSize: 20,
          }),
        ),
      );
      const { user } = render(<MeetingQueuePage />);
      await user.click(await screen.findByRole('button', { name: 'buttons.routeBack' }));
      const dialog = await screen.findByRole('dialog');
      // The meeting namespace renders keys here: the step is interpolated, so assert the key used.
      expect(within(dialog).getByText('routeBackToAppraisal.destinationStep')).toBeInTheDocument();
      expect(
        within(dialog).queryByText('routeBackToAppraisal.destination'),
      ).not.toBeInTheDocument();
    },
  );

  it('uses the generic destination when the target is null', async () => {
    const { user } = render(<MeetingQueuePage />);
    await user.click((await screen.findAllByRole('button', { name: 'buttons.routeBack' }))[0]);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('routeBackToAppraisal.destination')).toBeInTheDocument();
  });

  it('needs a reason, then posts it for that appraisal', async () => {
    const { user } = render(<MeetingQueuePage />);
    await screen.findByText('69001652');
    // Rows are in queue order: the second button belongs to 69001652.
    await user.click(screen.getAllByRole('button', { name: 'buttons.routeBack' })[1]);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('routeBackToAppraisal.destination')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'buttons.routeBack' }));
    expect(posted).toHaveLength(0);

    await user.type(within(dialog).getByRole('textbox'), '  ตรวจราคาใหม่  ');
    await user.click(within(dialog).getByRole('button', { name: 'buttons.routeBack' }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toEqual({ url: 'a-overridden', body: { reason: 'ตรวจราคาใหม่' } });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
