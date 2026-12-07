import { AxiosError } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useAppraisalSearchCounts } from './appraisalSearch';

const get = vi.fn(async (_url: string, _cfg: { params: Record<string, unknown> }) => ({
  data: { result: { count: 4 } },
}));
vi.mock('@shared/api/axiosInstance', () => ({
  default: { get: (url: string, cfg: { params: Record<string, unknown> }) => get(url, cfg) },
}));

const defaultImpl = async () => ({ data: { result: { count: 4 } } });
beforeEach(() => {
  get.mockReset().mockImplementation(defaultImpl);
});

const makeClient = () =>
  new QueryClient({ defaultOptions: { queries: { retryDelay: 0, gcTime: Infinity } } });
const wrapFor =
  (client: QueryClient) =>
  ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
const httpError = (status: number) =>
  new AxiosError('x', 'ERR', undefined, undefined, { status } as never);

describe('useAppraisalSearchCounts with starred terms', () => {
  it('sends a pinned field the bare term, and All fields the term as typed', async () => {
    const { result } = renderHook(
      () => useAppraisalSearchCounts('*john*', ['all', 'customerName'], {}, true),
      { wrapper: wrapFor(makeClient()) },
    );
    await waitFor(() => expect(result.current.customerName).toBe(4));
    const sent = get.mock.calls.map(c => c[1].params);
    expect(sent).toContainEqual(expect.objectContaining({ search: '*john*' }));
    expect(sent).toContainEqual(expect.objectContaining({ customerName: 'john' }));
  });
});

describe('useAppraisalSearchCounts freshOnly', () => {
  it('reads a stale cached count that is refetching as undefined, until the refetch lands', async () => {
    const client = makeClient();
    const w = wrapFor(client);
    get.mockResolvedValueOnce({ data: { result: { count: 0 } } });
    const first = renderHook(
      () => useAppraisalSearchCounts('john', ['customerName'], {}, true, true),
      {
        wrapper: w,
      },
    );
    await waitFor(() => expect(first.result.current.customerName).toBe(0));
    first.unmount();
    client
      .getQueryCache()
      .getAll()
      .forEach(q => q.invalidate());

    let release!: () => void;
    get.mockImplementationOnce(
      () => new Promise(r => (release = () => r({ data: { result: { count: 5 } } }))),
    );
    const again = renderHook(
      () => useAppraisalSearchCounts('john', ['customerName'], {}, true, true),
      {
        wrapper: w,
      },
    );
    expect(again.result.current.customerName).toBeUndefined();
    release();
    await waitFor(() => expect(again.result.current.customerName).toBe(5));
  });

  it('reads a failed query with old data as undefined while it refetches, not null', async () => {
    const client = makeClient();
    const w = wrapFor(client);
    get.mockResolvedValueOnce({ data: { result: { count: 0 } } });
    const { result } = renderHook(
      () => useAppraisalSearchCounts('john', ['customerName'], {}, true, true),
      { wrapper: w },
    );
    await waitFor(() => expect(result.current.customerName).toBe(0));

    get.mockRejectedValueOnce(new Error('x')).mockRejectedValueOnce(new Error('x'));
    await act(() => client.refetchQueries());
    await waitFor(() => expect(result.current.customerName).toBeNull());

    let release!: () => void;
    get.mockImplementationOnce(
      () => new Promise(r => (release = () => r({ data: { result: { count: 5 } } }))),
    );
    act(() => void client.refetchQueries());
    await waitFor(() => expect(result.current.customerName).toBeUndefined());
    release();
    await waitFor(() => expect(result.current.customerName).toBe(5));
  });

  it('does not retry a 4xx count: one request, null at once', async () => {
    get.mockRejectedValue(httpError(403));
    const { result } = renderHook(
      () => useAppraisalSearchCounts('john', ['customerName'], {}, true, true),
      { wrapper: wrapFor(makeClient()) },
    );
    await waitFor(() => expect(result.current.customerName).toBeNull());
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('retries a 5xx count once', async () => {
    get.mockRejectedValue(httpError(503));
    const { result } = renderHook(
      () => useAppraisalSearchCounts('john', ['customerName'], {}, true, true),
      { wrapper: wrapFor(makeClient()) },
    );
    await waitFor(() => expect(result.current.customerName).toBeNull());
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('sends nothing to a pinned field for a term of only stars', async () => {
    renderHook(() => useAppraisalSearchCounts('***', ['customerName'], {}, true), {
      wrapper: wrapFor(makeClient()),
    });
    await new Promise(r => setTimeout(r, 20));
    expect(get).not.toHaveBeenCalled();
  });

  it('reads a stale count whose refetch is paused offline as its data, not undefined', async () => {
    const client = makeClient();
    const w = wrapFor(client);
    const first = renderHook(
      () => useAppraisalSearchCounts('john', ['customerName'], {}, true, true),
      { wrapper: w },
    );
    await waitFor(() => expect(first.result.current.customerName).toBe(4));
    first.unmount();
    client
      .getQueryCache()
      .getAll()
      .forEach(q => q.invalidate());
    onlineManager.setOnline(false);
    try {
      const again = renderHook(
        () => useAppraisalSearchCounts('john', ['customerName'], {}, true, true),
        { wrapper: w },
      );
      expect(again.result.current.customerName).toBe(4);
    } finally {
      onlineManager.setOnline(true);
    }
  });
});
