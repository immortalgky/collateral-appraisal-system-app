import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { Link, Route, Routes } from 'react-router-dom';
import { QueryClient, onlineManager } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import { render, screen, waitFor } from '@/test/test-utils';
import { server } from '@/test/mocks/server';
import { decisionSummaryKeys } from '../api/decisionSummary';
import { AppraisalProvider } from '../context/AppraisalContext';
import DecisionSummaryPage from './DecisionSummaryPage';

/**
 * A failed decision-summary load must replace the page with an error state: no form, so nothing
 * can post the empty defaults over the real figures.
 */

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

const state = { loadFails: true, gate: null as Promise<void> | null };

beforeEach(() => {
  state.loadFails = true;
  state.gate = null;
  server.use(
    http.get('*/appraisals/ap1/decision-summary', async () => {
      await state.gate;
      return state.loadFails ? new HttpResponse(null, { status: 500 }) : HttpResponse.json({});
    }),
    http.get('*/appraisals/ap2/decision-summary', async () => {
      await state.gate;
      return new HttpResponse(null, { status: 500 });
    }),
    http.get('*/api/workflows/document-followups', () => HttpResponse.json([])),
    // Sibling queries the page fires (for ap1 and ap2); unmocked they print "socket hang up" noise.
    http.get('*/appraisals/:id/asset-summary', () => HttpResponse.json({ groups: [], items: [] })),
    http.get('*/appraisals/:id/assignments', () => HttpResponse.json({ assignments: [] })),
    http.get('*/appraisals/:id/property-groups', () => HttpResponse.json({ groups: [] })),
    http.get('*/workflows/appraisals/:id/progress', () => HttpResponse.json({})),
  );
});

afterEach(() => {
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
});

const newQueryClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

const renderPage = (queryClient = newQueryClient()) =>
  render(
    <AppraisalProvider
      value={{
        appraisal: { id: 'ap1' } as never,
        isLoading: false,
        isError: false,
        error: null,
      }}
    >
      <Routes>
        <Route
          path="/appraisals/:appraisalId/decision-summary"
          element={
            <>
              <Link to="/appraisals/ap2/decision-summary">other appraisal</Link>
              <DecisionSummaryPage />
            </>
          }
        />
      </Routes>
    </AppraisalProvider>,
    { queryClient, initialEntries: ['/appraisals/ap1/decision-summary'] },
  );

describe('DecisionSummaryPage load error', () => {
  it('shows the error state with Retry and renders no Save or Submit when the load fails', async () => {
    renderPage();

    expect(await screen.findByText(/Failed to load data/, {}, { timeout: 10_000 })).toBeVisible();
    expect(screen.getByRole('button', { name: /Retry/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Submit/ })).toBeNull();
  }, 30_000);

  it('renders the page normally once Retry succeeds', async () => {
    const { user } = renderPage();

    const retry = await screen.findByRole('button', { name: /Retry/ }, { timeout: 10_000 });
    state.loadFails = false;
    await user.click(retry);

    expect(
      await screen.findByRole('button', { name: /^Submit/ }, { timeout: 10_000 }),
    ).toBeVisible();
    expect(screen.queryByText(/Failed to load data/)).toBeNull();
  }, 30_000);

  it('keeps the page when a refetch fails after a successful load in this mount', async () => {
    state.loadFails = false;
    const queryClient = newQueryClient();
    renderPage(queryClient);
    await screen.findByRole('button', { name: /^Submit/ }, { timeout: 10_000 });

    state.loadFails = true;
    await queryClient.refetchQueries({ queryKey: decisionSummaryKeys.detail('ap1') });
    // Query-core notifies observers on a setTimeout(0): let the isError render happen first, or the
    // assertions below pass even without the loadedThisMount guard.
    await act(() => new Promise(r => setTimeout(r, 0)));

    expect(queryClient.getQueryState(decisionSummaryKeys.detail('ap1'))?.status).toBe('error');
    expect(screen.getByRole('button', { name: /^Submit/ })).toBeVisible();
    expect(screen.queryByText(/Failed to load data/)).toBeNull();
  }, 30_000);

  it('shows a spinner, then the error state, never the form, on a return visit whose refresh fails', async () => {
    const queryClient = newQueryClient();
    // Cache from an earlier visit (a minute old, so it predates this mount).
    queryClient.setQueryData(
      decisionSummaryKeys.detail('ap1'),
      {},
      { updatedAt: Date.now() - 60_000 },
    );
    let release!: () => void;
    state.gate = new Promise<void>(r => (release = r));
    const { container } = renderPage(queryClient);

    // Refresh in flight: spinner, not the cached form.
    expect(container.querySelector('.animate-spin')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /^Submit/ })).toBeNull();

    release();
    expect(await screen.findByText(/Failed to load data/, {}, { timeout: 10_000 })).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Submit/ })).toBeNull();
    await waitFor(() => expect(container.querySelector('.animate-spin')).toBeNull());
  }, 30_000);

  it('shows the spinner, never the form, while the mount fetch is paused offline', async () => {
    onlineManager.setOnline(false);
    const { container } = renderPage();

    await act(() => new Promise(r => setTimeout(r, 50)));
    expect(container.querySelector('.animate-spin')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /^Submit/ })).toBeNull();
    expect(screen.queryByText(/Failed to load data/)).toBeNull();
  }, 30_000);

  it('treats a switch to another appraisal as a new mount', async () => {
    state.loadFails = false;
    const queryClient = newQueryClient();
    const { user } = renderPage(queryClient);
    await screen.findByRole('button', { name: /^Submit/ }, { timeout: 10_000 });

    // ap2 has cached data; only a reset mount stamp keeps it from counting as ap1's fresh load.
    queryClient.setQueryData(decisionSummaryKeys.detail('ap2'), {}, { updatedAt: 1 });
    await user.click(screen.getByRole('link', { name: /other appraisal/ }));

    expect(await screen.findByText(/Failed to load data/, {}, { timeout: 10_000 })).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Submit/ })).toBeNull();
  }, 30_000);

  it('shows the error state with Retry when the first fetch is cancelled', async () => {
    let release!: () => void;
    state.gate = new Promise<void>(r => (release = r));
    const queryClient = newQueryClient();
    renderPage(queryClient);

    await queryClient.cancelQueries({ queryKey: decisionSummaryKeys.detail('ap1') });

    expect(await screen.findByText(/Failed to load data/, {}, { timeout: 10_000 })).toBeVisible();
    expect(screen.getByRole('button', { name: /Retry/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Submit/ })).toBeNull();
    release();
  }, 30_000);

  it('never flashes the error state while the first fetch is in flight', async () => {
    let release!: () => void;
    state.gate = new Promise<void>(r => (release = r));
    const { container } = renderPage();

    // First render: the observer may not have subscribed yet, so fetchStatus must not read as idle.
    expect(screen.queryByText(/Failed to load data/)).toBeNull();
    expect(container.querySelector('.animate-spin')).not.toBeNull();
    await act(() => new Promise(r => setTimeout(r, 50)));
    expect(screen.queryByText(/Failed to load data/)).toBeNull();
    expect(container.querySelector('.animate-spin')).not.toBeNull();

    release();
    expect(await screen.findByText(/Failed to load data/, {}, { timeout: 10_000 })).toBeVisible();
  }, 30_000);

  it('never flashes the error state while the first fetch after an appraisal switch is in flight', async () => {
    state.loadFails = false;
    const { user, container } = renderPage();
    await screen.findByRole('button', { name: /^Submit/ }, { timeout: 10_000 });

    let release!: () => void;
    state.gate = new Promise<void>(r => (release = r));
    await user.click(screen.getByRole('link', { name: /other appraisal/ }));

    expect(screen.queryByText(/Failed to load data/)).toBeNull();
    expect(container.querySelector('.animate-spin')).not.toBeNull();
    await act(() => new Promise(r => setTimeout(r, 50)));
    expect(screen.queryByText(/Failed to load data/)).toBeNull();
    expect(container.querySelector('.animate-spin')).not.toBeNull();

    release();
    expect(await screen.findByText(/Failed to load data/, {}, { timeout: 10_000 })).toBeVisible();
  }, 30_000);
});
