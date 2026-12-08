import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MigrateInstancesPage from './MigrateInstancesPage';

const refetch = vi.fn();
let state: { isError: boolean; isLoading: boolean; data?: unknown } = {
  isError: true,
  isLoading: false,
};

vi.mock('../api', () => ({
  useGetVersions: () => ({ data: [] }),
  useListRunningInstances: () => ({ data: undefined, refetch, ...state }),
  useMigrateInstances: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('../components/migrate/InstanceTable', () => ({
  InstanceTable: () => <div>instance-table</div>,
}));
vi.mock('../components/migrate/InstanceActionPanel', () => ({ InstanceActionPanel: () => null }));

const mount = () =>
  render(
    <MemoryRouter initialEntries={['/w/migrate/v2?fromVersionId=v1']}>
      <Routes>
        <Route path="/w/migrate/:targetVersionId" element={<MigrateInstancesPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('MigrateInstancesPage', () => {
  it('a failed list shows an error with retry, not an empty table', () => {
    state = { isError: true, isLoading: false };
    mount();
    expect(screen.queryByText('instance-table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(refetch).toHaveBeenCalled();
  });

  it('a loaded list shows the table', () => {
    state = { isError: false, isLoading: false };
    mount();
    expect(screen.getByText('instance-table')).toBeTruthy();
  });
});

describe('MigrateInstancesPage after a failed refresh', () => {
  const apply = () =>
    screen.getByText('migrate.applyMigration').closest('button') as HTMLButtonElement;

  it('with a Safe row and a healthy list, Apply is enabled', () => {
    state = {
      isError: false,
      isLoading: false,
      data: { items: [{ id: 'i1', impact: 'Safe' }], totalCount: 1 },
    };
    mount();
    expect(apply().disabled).toBe(false);
  });

  it('keeps the rows it has but cannot be applied', () => {
    state = {
      isError: true,
      isLoading: false,
      data: { items: [{ id: 'i1', impact: 'Safe' }], totalCount: 1 },
    };
    mount();
    expect(screen.getByText('instance-table')).toBeTruthy();
    expect(apply().disabled).toBe(true);
  });
});

describe('MigrateInstancesPage refresh banner', () => {
  it('says the rows may be stale and retries from next to Apply', () => {
    refetch.mockClear();
    state = {
      isError: true,
      isLoading: false,
      data: { items: [{ id: 'i1', impact: 'Safe' }], totalCount: 1 },
    };
    mount();
    fireEvent.click(screen.getByText('migrate.retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/migrate\.refreshFailed/)).toBeTruthy();
  });

  it('shows no banner when the list is healthy', () => {
    state = { isError: false, isLoading: false, data: { items: [], totalCount: 0 } };
    mount();
    expect(screen.queryByText('migrate.retry')).toBeNull();
  });
});
