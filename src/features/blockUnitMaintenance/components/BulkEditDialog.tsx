import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '@/shared/components/Modal';
import Button from '@/shared/components/Button';
import Input from '@/shared/components/Input';
import { saleErrorKey, unitSaleSchema } from '../schemas';
import { inputErrorText } from '../utils/inputError';
import type { ProjectType, UnitSale, UnitValues } from '../types';
import { bulkColumnsFor, fieldLabelKey, isNumericField, parseInput } from '../utils/units';

type SaleAction = '' | 'cash' | 'loan' | 'unsold';

const SALE_PATCH: Record<Exclude<SaleAction, ''>, Partial<UnitSale>> = {
  cash: { isSold: true, purchaseBy: 'Cash', loanBankName: null },
  loan: { isSold: true, purchaseBy: 'Loan' },
  unsold: { isSold: false, purchaseBy: null, loanBankName: null },
};

interface BulkEditDialogProps {
  projectType: ProjectType;
  count: number;
  isPending: boolean;
  /** The server's message when the last attempt was refused. */
  serverErrors: string[];
  loanBankListId: string;
  onSubmit: (overridePatch: Partial<UnitValues>, salePatch: Partial<UnitSale>) => void;
  onClose: () => void;
}

/** Only the fields that are filled in are applied; everything else on each unit stays as it is. */
export default function BulkEditDialog({
  projectType,
  count,
  isPending,
  serverErrors,
  loanBankListId,
  onSubmit,
  onClose,
}: BulkEditDialogProps) {
  const { t } = useTranslation('blockUnitMaintenance');
  const columns = bulkColumnsFor(projectType);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [action, setAction] = useState<SaleAction>('');
  const [bank, setBank] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const filled = columns.filter(f => (draft[f] ?? '').trim() !== '');
  const canSubmit = filled.length > 0 || action !== '';

  const submit = () => {
    const overridePatch: Partial<UnitValues> = {};
    for (const f of filled) {
      const parsed = parseInput(f, draft[f]);
      if (parsed === undefined) return setLocalError(inputErrorText(f, projectType, t));
      overridePatch[f] = parsed;
    }
    const salePatch: Partial<UnitSale> =
      action === ''
        ? {}
        : { ...SALE_PATCH[action], ...(action === 'loan' && { loanBankName: bank.trim() }) };
    if (action === 'loan') {
      const check = unitSaleSchema.safeParse({
        isSold: true,
        purchaseBy: 'Loan',
        loanBankName: bank,
      });
      if (!check.success) return setLocalError(t(`errors.validation.${saleErrorKey(check.error)}`));
    }
    setLocalError(null);
    onSubmit(overridePatch, salePatch);
  };

  const errors = localError ? [localError] : serverErrors;

  return (
    <Modal
      isOpen
      onClose={() => !isPending && onClose()}
      title={t('bulk.title', { count })}
      size="lg"
      compact
    >
      <div className="flex flex-col gap-4">
        <p className="text-xs text-(--palette-gray-500)">{t('bulk.hint')}</p>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-(--palette-ink)">{t('bulk.overridesTitle')}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {columns.map(f => (
              <Input
                key={f}
                label={t(`fields.${fieldLabelKey(f, projectType)}`)}
                type="text"
                inputMode={isNumericField(f) ? 'decimal' : undefined}
                value={draft[f] ?? ''}
                onChange={e => setDraft(d => ({ ...d, [f]: e.target.value }))}
              />
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-(--palette-ink)">{t('bulk.saleTitle')}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-(--palette-ink)">
              {t('bulk.saleLabel')}
              <select
                value={action}
                onChange={e => setAction(e.target.value as SaleAction)}
                className="text-sm border border-(--palette-line) rounded px-2 py-1.5 bg-(--palette-surface) font-normal"
              >
                <option value="">{t('bulk.sale.keep')}</option>
                <option value="cash">{t('bulk.sale.cash')}</option>
                <option value="loan">{t('bulk.sale.loan')}</option>
                <option value="unsold">{t('bulk.sale.unsold')}</option>
              </select>
            </label>
            {action === 'loan' && (
              <Input
                label={t('units.col.loanBankName')}
                list={loanBankListId}
                value={bank}
                onChange={e => setBank(e.target.value)}
              />
            )}
          </div>
        </section>

        {errors.length > 0 && (
          <ul role="alert" className="max-h-40 overflow-auto text-xs text-(--palette-danger)">
            {errors.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-(--palette-line-soft) pt-3">
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            {t('bulk.cancel')}
          </Button>
          <Button onClick={submit} disabled={!canSubmit} isLoading={isPending}>
            {t('bulk.apply', { count })}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
