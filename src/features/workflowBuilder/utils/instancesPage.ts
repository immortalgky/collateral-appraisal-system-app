import type { RunningInstanceSummary, RunningInstancesPage } from '../types';

/**
 * Body of `GET …/instances?versionId=&take=` → a page. The current backend returns
 * `{ items, totalCount, take }`; an older one returned the bare array, which is wrapped
 * so `totalCount` is at least the rows we got.
 */
export function toInstancesPage(body: unknown, take: number): RunningInstancesPage {
  if (Array.isArray(body)) {
    const items = body as RunningInstanceSummary[];
    return { items, totalCount: items.length, take };
  }
  const b = (body && typeof body === 'object' ? body : {}) as Partial<RunningInstancesPage>;
  const items = Array.isArray(b.items) ? b.items : [];
  return {
    items,
    totalCount: typeof b.totalCount === 'number' ? b.totalCount : items.length,
    take: typeof b.take === 'number' ? b.take : take,
  };
}
