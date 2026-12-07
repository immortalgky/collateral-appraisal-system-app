import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@/test/test-utils';
import { server } from '@/test/mocks/server';
import { AppraisalProvider } from '../context/AppraisalContext';
import DecisionSummaryPage from './DecisionSummaryPage';

/**
 * What the verifier's Submit sends for the approval tier: the tier and reason the confirm dialog
 * showed, whatever the criterion query does while the dialog is open. The appraisal namespace is
 * loaded in English here.
 */

// The page registers a router blocker (needs a data router) and listens to SignalR; neither matters.
vi.mock('@/shared/components/UnsavedChangesDialog', () => ({ default: () => null }));
vi.mock('@/shared/hooks/useUnsavedChangesWarning', () => ({
  useUnsavedChangesWarning: () => ({
    blocker: { when: false, skipRef: { current: false } },
    skipWarning: () => {},
  }),
}));
vi.mock('@/features/notification/hooks/useConnectionStatus', () => ({
  useConnectionStatus: () => 'connected',
}));

const VERIFY = 'int-appraisal-verification';
const state = { criterionTier: 2, completed: [] as Record<string, unknown>[] };

beforeEach(() => {
  state.criterionTier = 2;
  state.completed = [];
  const json = (body: unknown) => HttpResponse.json(body as Record<string, unknown>);
  server.use(
    http.get('*/appraisals/ap1/decision-summary', () => json({})),
    http.post('*/appraisals/ap1/decision-summary', () => json({})),
    http.get('*/api/workflows/document-followups', () => json([])),
    http.get('*/tasks/t1', () => json({ decisionTaken: null, comment: null })),
    http.get('*/api/workflows/instances/w1/activities/:activityId/actions', () =>
      json({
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
    http.get('*/api/workflows/instances/w1/task-history', () => json({ items: [] })),
    http.get('*/api/workflows/instances/w1/approval-tier-criterion', () =>
      json({ appraisalValue: 15_250_000, criterionTier: state.criterionTier }),
    ),
    http.post(
      '*/api/workflows/instances/w1/activities/:activityId/complete',
      async ({ request }) => {
        state.completed.push(((await request.json()) as { input: Record<string, unknown> }).input);
        return json({
          status: 'Completed',
          isCompleted: false,
          nextActivityId: 'pending-approval',
        });
      },
    ),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

const renderPage = (queryClient: QueryClient) =>
  render(
    <AppraisalProvider
      value={{
        appraisal: {
          id: 'ap1',
          workflowInstanceId: 'w1',
          activityId: VERIFY,
          isTaskOwner: true,
        } as never,
        isLoading: false,
        isError: false,
        error: null,
      }}
    >
      <Routes>
        <Route path="/tasks/:taskId" element={<DecisionSummaryPage />} />
      </Routes>
    </AppraisalProvider>,
    { queryClient, initialEntries: ['/tasks/t1'] },
  );

describe('DecisionSummaryPage approval tier submit', () => {
  it('sends the tier and reason the dialog showed, even if the criterion refetches meanwhile', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const { user } = renderPage(queryClient);

    await user.click(await screen.findByRole('radio', { name: /Proceed/ }, { timeout: 10_000 }));
    // Pick tier 3 over the criterion (tier 2) and give the reason.
    const tiers = await screen.findAllByRole('radio', { name: /^Tier / });
    await user.click(tiers[2]);
    await user.type(await screen.findByLabelText(/Why a tier above the criterion/), 'complex');

    await user.click(screen.getByRole('button', { name: /^Submit/ }));
    // A <dialog> without the open attribute (the app's ConfirmDialog) has no role in the a11y tree.
    const dialog = await waitFor(() => {
      const el = document.querySelector('dialog');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(within(dialog).getByText(/Tier 3 .*above criterion, tier 2/)).toBeInTheDocument();

    // The value changes while the dialog is open: the criterion becomes tier 3 on the next fetch.
    state.criterionTier = 3;
    await queryClient.refetchQueries({ queryKey: ['workflow', 'w1', 'approval-tier-criterion'] });
    expect(within(dialog).getByText(/Tier 3 .*above criterion, tier 2/)).toBeInTheDocument();

    await user.click(
      within(dialog)
        .getAllByRole('button', { name: /^Submit/, hidden: true })
        .at(-1)!,
    );
    await waitFor(() => expect(state.completed).toHaveLength(1));
    expect(state.completed[0]).toMatchObject({
      decisionTaken: 'P',
      approvalTier: 3,
      approvalTierReason: 'complex',
    });
  }, 30_000);

  it('closes the dialog when the decision changes, and sends no tier from a stale snapshot', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const { user } = renderPage(queryClient);

    await user.click(await screen.findByRole('radio', { name: /Proceed/ }, { timeout: 10_000 }));
    await user.click(screen.getByRole('button', { name: /^Submit/ }));
    await waitFor(() => expect(document.querySelector('dialog')).not.toBeNull());

    // Another decision picked while the dialog is open: the dialog (and its snapshot) go.
    await user.click(screen.getByRole('radio', { name: /Route Back/ }));
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull());

    // Back on Proceed, a new Submit takes a new snapshot and sends the tier once.
    await user.click(screen.getByRole('radio', { name: /Proceed/ }));
    await user.click(screen.getByRole('button', { name: /^Submit/ }));
    const dialog = await waitFor(() => {
      const el = document.querySelector('dialog');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    await user.click(
      within(dialog)
        .getAllByRole('button', { name: /^Submit/, hidden: true })
        .at(-1)!,
    );
    await waitFor(() => expect(state.completed).toHaveLength(1));
    expect(state.completed[0]).toMatchObject({ decisionTaken: 'P', approvalTier: 2 });
    expect(state.completed[0]).not.toHaveProperty('approvalTierReason');
  }, 30_000);
});
