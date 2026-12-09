import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import toast from 'react-hot-toast';
import WorkflowListPage from './WorkflowListPage';
import type { WorkflowDefinitionSummary } from '../types';

const update = vi.fn();
const remove = vi.fn();
let defs: WorkflowDefinitionSummary[] = [];

vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../api', () => ({
  useGetDefinitions: () => ({ data: defs, isLoading: false, error: null }),
  useUpdateDefinition: () => ({ mutate: update, isPending: false }),
  useDeleteDefinition: () => ({ mutate: remove, isPending: false }),
}));

const def = (o: Partial<WorkflowDefinitionSummary>): WorkflowDefinitionSummary => ({
  id: 'id',
  name: 'wf',
  description: 'desc',
  version: 1,
  isActive: true,
  category: 'cat',
  createdOn: '2026-01-01T00:00:00Z',
  createdBy: 'u',
  isSystem: false,
  hasPublishedVersion: true,
  inFlightCount: 0,
  ...o,
});

const mount = () =>
  render(
    <MemoryRouter>
      <WorkflowListPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  defs = [
    def({ id: 'a', name: 'Active', inFlightCount: 3 }),
    def({ id: 'b', name: 'Dormant', isActive: false }),
    def({ id: 'c', name: 'System', isSystem: true }),
    def({ id: 'e', name: 'SysOff', isSystem: true, isActive: false }),
    def({ id: 'd', name: 'Draft', hasPublishedVersion: false }),
  ];
});

// This namespace renders its keys in tests, so rows and buttons are found by key / row.
const row = (name: string) => screen.getByText(name).closest('tr') as HTMLElement;
const toggle = (name: string) => within(row(name)).getByRole('checkbox') as HTMLInputElement;
const showInactive = () => fireEvent.click(screen.getByLabelText('list.manage.showInactive'));

describe('WorkflowListPage deactivate / delete', () => {
  it('hides inactive rows until the filter is ticked', () => {
    mount();
    expect(screen.queryByText('Dormant')).toBeNull();
    showInactive();
    expect(screen.getByText('Dormant')).toBeTruthy();
  });

  it('deactivate confirm states the in-flight count and PUTs isActive=false', () => {
    mount();
    fireEvent.click(toggle('Active'));
    expect(screen.getByText('list.manage.deactivateMessage')).toBeTruthy();
    fireEvent.click(screen.getByText('list.manage.deactivateConfirm'));
    expect(update).toHaveBeenCalledWith(
      { definitionId: 'a', description: 'desc', category: 'cat', isActive: false },
      expect.anything(),
    );
  });

  it('re-activating sends isActive=true', () => {
    mount();
    showInactive();
    fireEvent.click(toggle('Dormant'));
    fireEvent.click(screen.getByText('list.manage.activateConfirm'));
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ definitionId: 'b', isActive: true }),
      expect.anything(),
    );
  });

  it('system toggle is disabled', () => {
    mount();
    expect(toggle('System').disabled).toBe(true);
    expect(toggle('Active').disabled).toBe(false);
  });

  it('an inactive system workflow can be re-activated', () => {
    mount();
    showInactive();
    expect(toggle('SysOff').disabled).toBe(false);
    fireEvent.click(toggle('SysOff'));
    fireEvent.click(screen.getByText('list.manage.activateConfirm'));
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ definitionId: 'e', isActive: true }),
      expect.anything(),
    );
  });

  it('deactivating a workflow with nothing in flight uses the short message', () => {
    defs = [def({ id: 'z', name: 'Idle' })];
    mount();
    fireEvent.click(toggle('Idle'));
    expect(screen.getByText('list.manage.deactivateMessageIdle')).toBeTruthy();
  });

  it('shows a hint, not the empty state, when the filter hides every row', () => {
    defs = [def({ id: 'z', name: 'Off', isActive: false })];
    mount();
    expect(screen.getByText('list.manage.allHidden')).toBeTruthy();
    expect(screen.queryByText('page.empty')).toBeNull();
  });

  it('delete shows only for never-published non-system rows and calls DELETE', () => {
    mount();
    expect(screen.getAllByText('list.actions.delete')).toHaveLength(1);
    expect(within(row('Draft')).getByText('list.actions.delete')).toBeTruthy();
    fireEvent.click(screen.getByText('list.actions.delete'));
    fireEvent.click(screen.getByText('list.manage.deleteConfirm'));
    expect(remove).toHaveBeenCalledWith('d', expect.anything());
  });

  it('shows the server message when the call is rejected', () => {
    remove.mockImplementationOnce((_id, opts) =>
      opts.onError({ response: { data: { detail: 'Published workflows cannot be deleted' } } }),
    );
    mount();
    fireEvent.click(screen.getByText('list.actions.delete'));
    fireEvent.click(screen.getByText('list.manage.deleteConfirm'));
    expect(toast.error).toHaveBeenCalledWith('Published workflows cannot be deleted');
  });
});
