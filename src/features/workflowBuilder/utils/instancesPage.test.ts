import { describe, it, expect } from 'vitest';
import { toInstancesPage } from './instancesPage';

const row = (id: string) => ({
  id,
  name: 'n',
  currentActivityId: 'start',
  startedOn: '2026-10-01T00:00:00',
  workflowDefinitionVersionId: 'v',
  status: 'Running',
});

describe('toInstancesPage', () => {
  it('passes the { items, totalCount, take } page through', () => {
    const page = { items: [row('a'), row('b')], totalCount: 105294, take: 200 };
    expect(toInstancesPage(page, 1000)).toEqual(page);
  });

  it('wraps a bare array from an older server', () => {
    expect(toInstancesPage([row('a')], 200)).toEqual({
      items: [row('a')],
      totalCount: 1,
      take: 200,
    });
  });

  it('never yields undefined items or count', () => {
    expect(toInstancesPage(undefined, 50)).toEqual({ items: [], totalCount: 0, take: 50 });
    expect(toInstancesPage({ items: [row('a')] }, 50)).toEqual({
      items: [row('a')],
      totalCount: 1,
      take: 50,
    });
  });
});
