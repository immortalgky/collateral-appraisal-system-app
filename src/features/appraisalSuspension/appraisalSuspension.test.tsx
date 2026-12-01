import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { render, screen, userEvent } from '@/test/test-utils';
import en from '@/i18n/locales/en/appraisalSuspension.json';
import SuspensionHistoryPanel from './components/SuspensionHistoryPanel';
import SuspensionActionDialog from './components/SuspensionActionDialog';
import AppraisalSuspensionPage from './pages/AppraisalSuspensionPage';
import type { AppraisalSuspensionRow } from './types';

// The namespace is lazy-loaded in the app; load it so the real English labels render.
i18n.addResourceBundle('en', 'appraisalSuspension', en);

// Hooks are mocked so no request leaves the test.
const hooks = vi.hoisted(() => ({
  list: vi.fn(),
  logs: vi.fn(),
  set: vi.fn(),
}));
vi.mock('./api/appraisalSuspension', () => ({
  useAppraisalSuspensions: hooks.list,
  useAppraisalSuspensionLogs: hooks.logs,
  useSetAppraisalSuspension: hooks.set,
}));

const row: AppraisalSuspensionRow = {
  appraisalId: 'a1',
  appraisalNumber: 'AP-001',
  customerName: 'Somchai',
  appraisedValue: 1000,
  appraisalType: 'Initial',
  actionAt: null,
  completedAt: null,
  isSuspended: false,
};

const failed = (refetch = vi.fn()) => ({
  data: undefined,
  isLoading: false,
  isFetching: false,
  isPlaceholderData: false,
  isError: true,
  refetch,
});

beforeEach(() => vi.clearAllMocks());

describe('suspension error states', () => {
  it('list page shows an error with retry, not "no appraisals found"', async () => {
    const refetch = vi.fn();
    hooks.list.mockReturnValue(failed(refetch));
    render(<AppraisalSuspensionPage />);
    await userEvent.click(screen.getByRole('button', { name: 'Suspended' }));
    expect(screen.queryByText('No appraisals found')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('history panel shows an error with retry, not "no suspension history"', async () => {
    const refetch = vi.fn();
    hooks.logs.mockReturnValue(failed(refetch));
    render(<SuspensionHistoryPanel row={row} />);
    expect(screen.queryByText(/no suspension history/i)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalledOnce();
  });
});

describe('SuspensionActionDialog', () => {
  const setup = () => {
    const mutate = vi.fn();
    hooks.set.mockReturnValue({ mutate, isPending: true });
    const onClose = vi.fn();
    render(<SuspensionActionDialog row={row} onClose={onClose} />);
    return { mutate, onClose };
  };

  it('does not send a second request while one is pending', async () => {
    const { mutate } = setup();
    await userEvent.type(screen.getByRole('textbox', { hidden: true }), 'reason');
    await userEvent.click(screen.getByRole('button', { name: /suspend|saving/i, hidden: true }));
    expect(mutate).not.toHaveBeenCalled();
  });

  it('closes after a failed request', async () => {
    const mutate = vi.fn((_vars, opts) => opts.onError(new Error('boom')));
    hooks.set.mockReturnValue({ mutate, isPending: false });
    const onClose = vi.fn();
    render(<SuspensionActionDialog row={row} onClose={onClose} />);
    await userEvent.type(screen.getByRole('textbox', { hidden: true }), 'reason');
    await userEvent.click(screen.getByRole('button', { name: /^suspend$/i, hidden: true }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
