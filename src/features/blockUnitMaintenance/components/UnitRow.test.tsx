import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { render, screen } from '@/test/test-utils';
import { EMPTY_VALUES } from '../utils/units';
import type { BlockUnit } from '../types';
import { UnitEditRow, UnitRow } from './UnitRow';

const unit: BlockUnit = {
  projectUnitId: 'u1',
  sequenceNumber: 1,
  towerName: 'A',
  modelType: null,
  book: { ...EMPTY_VALUES, roomNumber: '101', floorNumber: '1', usableArea: 30 },
  override: { ...EMPTY_VALUES, usableArea: 32 },
  isSold: false,
  purchaseBy: null,
  loanBankName: null,
};

describe('UnitRow', () => {
  it('shows the override in red with the book value on hover, and the book value plain elsewhere', () => {
    render(
      <table>
        <tbody>
          <UnitRow
            unit={unit}
            projectType="U"
            selected={false}
            busy={false}
            canEdit
            onToggleSelect={vi.fn()}
            onEdit={vi.fn()}
            onClear={vi.fn()}
            onHistory={vi.fn()}
          />
        </tbody>
      </table>,
    );

    const overridden = screen.getByText('32');
    expect(overridden.className).toContain('text-(--palette-danger)');
    expect(overridden).toHaveAttribute('title', 'Book value: 30');

    const plain = screen.getByText('101');
    expect(plain.className).not.toContain('text-(--palette-danger)');
    expect(plain).not.toHaveAttribute('title');
  });
});

describe('UnitRow new condo cells', () => {
  it('highlights an overridden registered unit number and building with the book value for screen readers', () => {
    const u: BlockUnit = {
      ...unit,
      book: { ...EMPTY_VALUES, condoRegistrationNumber: 'R-1', buildingNumber: 'Tower A' },
      override: { ...EMPTY_VALUES, condoRegistrationNumber: 'R-2', buildingNumber: 'Tower B' },
    };
    render(
      <table>
        <tbody>
          <UnitRow
            unit={u}
            projectType="U"
            selected={false}
            busy={false}
            canEdit
            onToggleSelect={vi.fn()}
            onEdit={vi.fn()}
            onClear={vi.fn()}
            onHistory={vi.fn()}
          />
        </tbody>
      </table>,
    );
    for (const [shown, book] of [
      ['R-2', 'R-1'],
      ['Tower B', 'Tower A'],
    ]) {
      const cell = screen.getByText(shown);
      expect(cell.className).toContain('text-(--palette-danger)');
      expect(cell).toHaveTextContent(`Book value: ${book}`);
    }
  });
});

describe('UnitEditRow', () => {
  it('saves a legacy sold unit (no purchase method) with only the area changed and no sale', async () => {
    const legacy: BlockUnit = { ...unit, isSold: true, purchaseBy: null, loanBankName: null };
    const onSave = vi.fn();
    const { user } = render(
      <table>
        <tbody>
          <UnitEditRow
            unit={legacy}
            projectType="U"
            loanBankListId="banks"
            saving={false}
            serverErrors={[]}
            onSave={onSave}
            onCancel={vi.fn()}
          />
        </tbody>
      </table>,
    );

    const area = screen.getByLabelText('Area Utilize (Sq.M)');
    await user.clear(area);
    await user.type(area, '35');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onSave).toHaveBeenCalledTimes(1);
    const payload = onSave.mock.calls[0][0];
    expect(payload.sale).toBeNull();
    expect(payload.override.usableArea).toBe(35);
  });

  it('still enforces the sale rules once the sale controls are changed', async () => {
    const onSave = vi.fn();
    const { user } = render(
      <table>
        <tbody>
          <UnitEditRow
            unit={unit}
            projectType="U"
            loanBankListId="banks"
            saving={false}
            serverErrors={[]}
            onSave={onSave}
            onCancel={vi.fn()}
          />
        </tbody>
      </table>,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Sold' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/purchase method/i);
  });

  it('refuses text over the limit instead of saving it; back to blank is no change', async () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    const { user } = render(
      <table>
        <tbody>
          <UnitEditRow
            unit={unit}
            projectType="U"
            loanBankListId="banks"
            saving={false}
            serverErrors={[]}
            onSave={onSave}
            onCancel={onCancel}
          />
        </tbody>
      </table>,
    );
    const reg = screen.getByLabelText('Condo Unit No.');
    await user.type(reg, 'x'.repeat(101));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/at most 100/);

    await user.clear(reg);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('refuses a bank name over the limit once the sale is changed', async () => {
    const onSave = vi.fn();
    const { user } = render(
      <table>
        <tbody>
          <UnitEditRow
            unit={unit}
            projectType="U"
            loanBankListId="banks"
            saving={false}
            serverErrors={[]}
            onSave={onSave}
            onCancel={vi.fn()}
          />
        </tbody>
      </table>,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Sold' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Purchase By' }), 'Loan');
    await user.type(screen.getByLabelText('Loan Bank'), 'b'.repeat(201));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/at most 200/);
  });

  const editRow = (u: BlockUnit, onSave = vi.fn()) => (
    <table>
      <tbody>
        <UnitEditRow
          unit={u}
          projectType="U"
          loanBankListId="banks"
          saving={false}
          serverErrors={[]}
          onSave={onSave}
          onCancel={vi.fn()}
        />
      </tbody>
    </table>
  );

  it('judges touched cells against the opening snapshot but sends the live override of the rest', async () => {
    const onSave = vi.fn();
    const { user, rerender } = render(editRow(unit, onSave));
    // Someone else changes the project name while this row is open.
    rerender(
      editRow(
        { ...unit, override: { ...unit.override, projectName: 'Changed elsewhere' } },
        onSave,
      ),
    );
    const area = screen.getByLabelText('Area Utilize (Sq.M)');
    await user.clear(area);
    await user.type(area, '40');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave.mock.calls[0][0].override).toEqual({
      ...unit.override,
      projectName: 'Changed elsewhere', // refetched while open: survives, is not wiped
      usableArea: 40,
    });
  });

  it('sends null only for a blanked cell that has an override', async () => {
    const onSave = vi.fn();
    const { user } = render(editRow(unit, onSave)); // usableArea has an override (32), roomNumber has none
    await user.clear(screen.getByLabelText('Area Utilize (Sq.M)'));
    await user.clear(screen.getByLabelText('Room No'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave.mock.calls[0][0].override).toEqual({ ...unit.override, usableArea: null });
  });

  it('does not save when nothing changed: leaves edit mode instead', async () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    const { user } = render(
      <table>
        <tbody>
          <UnitEditRow
            unit={unit}
            projectType="U"
            loanBankListId="banks"
            saving={false}
            serverErrors={[]}
            onSave={onSave}
            onCancel={onCancel}
          />
        </tbody>
      </table>,
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('sends override null for a sale-only edit, and the merged override for a field edit', async () => {
    const onSave = vi.fn();
    const { user } = render(editRow(unit, onSave));
    await user.click(screen.getByRole('checkbox', { name: 'Sold' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Purchase By' }), 'Cash');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave.mock.calls[0][0].override).toBeNull();
    expect(onSave.mock.calls[0][0].sale).toMatchObject({ isSold: true, purchaseBy: 'Cash' });

    const second = vi.fn();
    const { user: user2 } = render(editRow(unit, second));
    const area = screen.getAllByLabelText('Area Utilize (Sq.M)').at(-1)!;
    await user2.clear(area);
    await user2.type(area, '41');
    await user2.click(screen.getAllByRole('button', { name: 'Save' }).at(-1)!);
    expect(second.mock.calls[0][0].override).toEqual({ ...unit.override, usableArea: 41 });
    expect(second.mock.calls[0][0].sale).toBeNull();
  });
});
