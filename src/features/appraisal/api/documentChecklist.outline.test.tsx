import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { renderHook, waitFor } from '@testing-library/react';
import { server } from '@/test/mocks/server';
import {
  useAddAppendixDocument,
  useRemoveAppendixDocument,
  useUpdateAppendixLayout,
} from './documentChecklist';
import { useUpdatePhotoTopic } from './photo';
import { reportBookKeys } from './reportBook';

const setup = () => {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { invalidate, wrapper };
};

// The book's page numbers go stale when a group's layout or files change; the outline says so.
describe('book outline refresh', () => {
  it.each([
    ['an appendix layout change', () => useUpdateAppendixLayout(), { layoutColumns: 2 }],
    [
      'adding an appendix file',
      () => useAddAppendixDocument(),
      { body: { documentId: 'd', displaySequence: 1 } },
    ],
    ['removing an appendix file', () => useRemoveAppendixDocument(), { documentId: 'd' }],
    [
      'a photo topic layout change',
      () => useUpdatePhotoTopic(),
      { topicName: 'T', sortOrder: 1, displayColumns: 2, topicId: 't1' },
    ],
  ] as const)('refetches the outline after %s', async (_name, useHook, vars) => {
    server.use(http.all('*/appraisals/A1/*', () => HttpResponse.json({})));
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => useHook() as ReturnType<typeof useUpdateAppendixLayout>, {
      wrapper,
    });
    result.current.mutate({ appraisalId: 'A1', appendixId: 'a1', ...vars } as never);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: reportBookKeys.outline('A1') });
  });
});
