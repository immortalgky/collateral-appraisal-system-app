import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { act, renderHook } from '@testing-library/react';
import { useGlobalSearch } from './useGlobalSearch';

const useSearchQuery = vi.fn((_q: string, _scope: string) => ({
  data: undefined,
  isLoading: false,
  isFetching: false,
  isPlaceholderData: false,
  isError: false,
  refetch: vi.fn(),
}));

vi.mock('@shared/api/search', async importOriginal => ({
  ...(await importOriginal<typeof import('@shared/api/search')>()),
  useSearchQuery: (q: string, scope: string) => useSearchQuery(q, scope),
}));

describe('useGlobalSearch minimum length', () => {
  it('does not count stars: *a* and *** are not searchable', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter>{children}</MemoryRouter>
    );
    const { result } = renderHook(() => useGlobalSearch(), { wrapper });
    act(() => result.current.setSearchQuery('*ab*'));
    expect(result.current.hasPendingTerm).toBe(false);
    act(() => result.current.setSearchQuery('*abc*'));
    expect(result.current.hasPendingTerm).toBe(true);
  });
});

describe('useGlobalSearch substring widening (#597)', () => {
  afterEach(() => vi.useRealTimers());

  it('sends *term* (contains), not *term (ends with)', () => {
    vi.useFakeTimers();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter>{children}</MemoryRouter>
    );
    const { result } = renderHook(() => useGlobalSearch(), { wrapper });
    act(() => result.current.setSearchQuery('ทดสอบ'));
    act(() => vi.advanceTimersByTime(300));
    expect(useSearchQuery.mock.calls.at(-1)![0]).toBe('ทดสอบ');

    act(() => result.current.searchSubstring());
    expect(useSearchQuery.mock.calls.at(-1)![0]).toBe('*ทดสอบ*');
  });

  it('does not offer "search anywhere" for a term that is already *x*', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter>{children}</MemoryRouter>
    );
    vi.useFakeTimers();
    const { result } = renderHook(() => useGlobalSearch(), { wrapper });
    act(() => result.current.setSearchQuery('abc'));
    act(() => vi.advanceTimersByTime(300));
    expect(result.current.canSearchSubstring).toBe(true);
    act(() => result.current.setSearchQuery('*abc*'));
    act(() => vi.advanceTimersByTime(300));
    expect(result.current.canSearchSubstring).toBe(false);
  });
});
