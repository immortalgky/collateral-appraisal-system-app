import { afterEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { renderHook, waitFor, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { server } from '@/test/mocks/server';
import { useGetApprovalTierCriterion } from './decisionSummary';

let hits = 0;
const wrap = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };

describe('useGetApprovalTierCriterion freshness', () => {
  // Hand focus back to the browser's own state, so no other test inherits a forced one.
  const wasOnline = onlineManager.isOnline();
  afterEach(() => {
    focusManager.setFocused(undefined);
    onlineManager.setOnline(wasOnline);
  });

  it('refetches on every mount but not on window focus', async () => {
    hits = 0;
    server.use(
      http.get('*/api/workflows/instances/w1/approval-tier-criterion', () => {
        hits += 1;
        return HttpResponse.json({ appraisalValue: 1, criterionTier: 1 });
      }),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const first = renderHook(() => useGetApprovalTierCriterion('w1', true), {
      wrapper: wrap(client),
    });
    await waitFor(() => expect(first.result.current.data).toBeDefined());
    expect(hits).toBe(1);

    // Neither window focus nor a reconnect may refetch: the tier could change under an open dialog.
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await new Promise(r => setTimeout(r, 50));
    expect(hits).toBe(1);

    // A fresh mount always asks again, even with cached data.
    first.unmount();
    const second = renderHook(() => useGetApprovalTierCriterion('w1', true), {
      wrapper: wrap(client),
    });
    await waitFor(() => expect(hits).toBe(2));
    second.unmount();
  });
});
