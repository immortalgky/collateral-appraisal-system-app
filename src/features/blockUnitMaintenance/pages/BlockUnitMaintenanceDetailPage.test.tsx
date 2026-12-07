import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { Route, Routes } from 'react-router-dom';
import { useAuthStore } from '@/features/auth/store';
import { act, render, screen } from '@/test/test-utils';
import type { BlockBook } from '../types';
import { EMPTY_VALUES } from '../utils/units';
import BlockUnitMaintenanceDetailPage from './BlockUnitMaintenanceDetailPage';

const book: BlockBook = {
  appraisalId: 'a1',
  appraisalNumber: '123',
  projectType: 'U',
  projectName: 'Tower Project',
  developer: 'Dev Co',
  status: 'Completed',
  totalUnits: 1,
  soldUnits: 0,
  units: [
    {
      projectUnitId: 'u1',
      sequenceNumber: 1,
      towerName: 'A',
      modelType: null,
      book: { ...EMPTY_VALUES, roomNumber: '101' },
      override: { ...EMPTY_VALUES },
      isSold: false,
      purchaseBy: null,
      loanBankName: null,
    },
  ],
};

let mockBook: BlockBook = book;

vi.mock('../api/blockUnitMaintenance', () => {
  const mutation = () => ({ mutate: vi.fn(), isPending: false });
  return {
    useGetBook: () => ({ data: mockBook, isLoading: false, isError: false }),
    useSaveUnits: mutation,
    useClearOverride: mutation,
    useDownloadTemplate: mutation,
    useGetUnitHistory: () => ({ data: [], isLoading: false, isError: false }),
  };
});

const renderPage = () =>
  render(
    <Routes>
      <Route path="/m/:appraisalNumber" element={<BlockUnitMaintenanceDetailPage />} />
    </Routes>,
    { initialEntries: ['/m/123'] },
  );

describe('BlockUnitMaintenanceDetailPage permissions', () => {
  beforeEach(() => {
    mockBook = book;
    useAuthStore.setState({ user: { username: 'u', roles: [], permissions: [] } as never });
  });

  it('is read-only without BLOCK_UNIT_MAINT_EDIT: view things stay, edit things go', () => {
    renderPage();
    // Stays: the table, template download, history.
    expect(screen.getByText('101')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download template/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
    // Goes: select, edit, clear, Excel upload.
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear overrides' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /select whole/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /select all units/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /upload excel/i })).not.toBeInTheDocument();
  });

  it('offers editing with BLOCK_UNIT_MAINT_EDIT', () => {
    useAuthStore.setState({
      user: { username: 'u', roles: [], permissions: ['BLOCK_UNIT_MAINT_EDIT'] } as never,
    });
    renderPage();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /select all units/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /upload excel/i })).toBeInTheDocument();
    // Edit mode also shows the selection checkbox and the clear control.
    expect(screen.getAllByRole('checkbox').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Clear overrides' })).toBeInTheDocument();
  });

  const grant = (permissions: string[]) =>
    act(() => {
      useAuthStore.setState({ user: { username: 'u', roles: [], permissions } as never });
    });

  it('closes the edit row when the permission is lost, and does not bring it back', async () => {
    grant(['BLOCK_UNIT_MAINT_EDIT']);
    const { user } = renderPage();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Room No')).toBeInTheDocument();

    grant([]);
    expect(screen.queryByLabelText('Room No')).not.toBeInTheDocument();
    grant(['BLOCK_UNIT_MAINT_EDIT']);
    expect(screen.queryByLabelText('Room No')).not.toBeInTheDocument();
  });

  it('drops the selection and the bulk dialog when the permission is lost', async () => {
    grant(['BLOCK_UNIT_MAINT_EDIT']);
    const { user } = renderPage();
    await user.click(screen.getByRole('checkbox', { name: 'Select unit' }));
    expect(screen.getAllByText(/1 selected/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Bulk edit' }));
    expect(screen.getByText('Edit 1 unit')).toBeInTheDocument();

    grant([]);
    expect(screen.queryByText('Edit 1 unit')).not.toBeInTheDocument();
    expect(screen.queryByText(/selected/)).not.toBeInTheDocument();
  });

  describe('header checkbox', () => {
    beforeEach(() => {
      mockBook = {
        ...book,
        totalUnits: 2,
        units: [
          book.units[0],
          {
            ...book.units[0],
            projectUnitId: 'u2',
            sequenceNumber: 2,
            book: { ...EMPTY_VALUES, roomNumber: '102' },
          },
        ],
      };
      grant(['BLOCK_UNIT_MAINT_EDIT']);
    });

    it('selects every unit, then clears them all', async () => {
      const { user } = renderPage();
      const all = screen.getByRole('checkbox', { name: /select all units/i }) as HTMLInputElement;
      expect(all.checked).toBe(false);

      await user.click(all);
      expect(all.checked).toBe(true);
      expect(
        screen
          .getAllByRole('checkbox', { name: 'Select unit' })
          .every(c => (c as HTMLInputElement).checked),
      ).toBe(true);

      await user.click(all);
      expect(all.checked).toBe(false);
      expect(
        screen
          .getAllByRole('checkbox', { name: 'Select unit' })
          .some(c => (c as HTMLInputElement).checked),
      ).toBe(false);
    });

    it('is indeterminate once only some units are selected', async () => {
      const { user } = renderPage();
      const all = screen.getByRole('checkbox', { name: /select all units/i }) as HTMLInputElement;
      await user.click(screen.getAllByRole('checkbox', { name: 'Select unit' })[0]);
      expect(all.checked).toBe(false);
      expect(all.indeterminate).toBe(true);

      await user.click(all);
      expect(all.checked).toBe(true);
      expect(all.indeterminate).toBe(false);
    });

    it('is indeterminate after a single tower is selected in a two-tower book', async () => {
      mockBook = {
        ...mockBook,
        units: [mockBook.units[0], { ...mockBook.units[1], towerName: 'B' }],
      };
      const { user } = renderPage();
      const all = screen.getByRole('checkbox', { name: /select all units/i }) as HTMLInputElement;
      await user.click(screen.getAllByRole('button', { name: 'Select whole tower' })[0]);
      expect(all.checked).toBe(false);
      expect(all.indeterminate).toBe(true);
    });
  });
});
