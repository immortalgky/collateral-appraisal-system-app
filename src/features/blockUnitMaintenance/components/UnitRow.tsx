import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Badge from '@/shared/components/Badge';
import Icon from '@/shared/components/Icon';
import { saleErrorKey, unitSaleSchema } from '../schemas';
import { inputErrorText } from '../utils/inputError';
import type {
  BlockUnit,
  FieldValue,
  OverrideField,
  ProjectType,
  PurchaseMethod,
  UnitPayload,
  UnitSale,
  UnitValues,
} from '../types';
import {
  buildPayloadUnit,
  columnCountFor,
  columnsFor,
  effectiveValue,
  fieldLabelKey,
  hasAnyOverride,
  isNumericField,
  isOverridden,
  parseInput,
} from '../utils/units';

const TD = 'px-3 py-1.5 align-middle';
const CELL_INPUT =
  'w-full min-w-20 text-xs border border-(--palette-line) rounded px-2 py-1 bg-(--palette-surface) focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary disabled:bg-(--palette-surface-2) disabled:text-(--palette-gray-400) disabled:cursor-not-allowed';
const ICON_BTN =
  'inline-flex items-center justify-center size-7 rounded-md text-(--palette-gray-500) hover:bg-(--palette-surface-3) hover:text-(--palette-ink) disabled:opacity-40 disabled:cursor-not-allowed transition-colors';

const formatValue = (v: FieldValue): string =>
  v == null
    ? ''
    : typeof v === 'number'
      ? v.toLocaleString(undefined, { maximumFractionDigits: 2 })
      : v;

const Empty = () => <span className="text-(--palette-gray-400)">—</span>;

interface UnitRowProps {
  unit: BlockUnit;
  projectType: ProjectType;
  selected: boolean;
  /** Another row is being edited or a write is in flight: row actions wait. */
  busy: boolean;
  /** Without BLOCK_UNIT_MAINT_EDIT the row is read-only: no selection, edit or clear. */
  canEdit: boolean;
  onToggleSelect: (projectUnitId: string) => void;
  onEdit: (projectUnitId: string) => void;
  onClear: (unit: BlockUnit) => void;
  onHistory: (unit: BlockUnit) => void;
}

/** Read-only row: each cell is the effective value; an overridden one is red with the book value on hover. */
export const UnitRow = ({
  unit,
  projectType,
  selected,
  busy,
  canEdit,
  onToggleSelect,
  onEdit,
  onClear,
  onHistory,
}: UnitRowProps) => {
  const { t } = useTranslation('blockUnitMaintenance');

  return (
    <tr
      className={`${selected ? 'bg-primary/5 hover:bg-primary/10' : 'hover:bg-(--palette-surface-2)'}`}
    >
      <td className={`${TD} w-8`}>
        {canEdit && (
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(unit.projectUnitId)}
            aria-label={t('units.selectUnit')}
            className="rounded border-(--palette-line-strong) cursor-pointer align-middle"
          />
        )}
      </td>
      <td className={`${TD} text-(--palette-gray-600) tabular-nums`}>{unit.sequenceNumber}</td>
      {columnsFor(projectType).map(f => {
        const value = effectiveValue(unit, f);
        const overridden = isOverridden(unit, f);
        return (
          <td
            key={f}
            className={`${TD} ${isNumericField(f) ? 'text-right tabular-nums' : ''} ${
              overridden ? 'font-semibold text-(--palette-danger)' : 'text-(--palette-ink)'
            }`}
            title={
              overridden
                ? t('units.bookValue', { value: formatValue(unit.book[f]) || '—' })
                : undefined
            }
          >
            {value == null ? <Empty /> : formatValue(value)}
            {overridden && (
              <span className="sr-only">
                {t('units.bookValue', { value: formatValue(unit.book[f]) || '—' })}
              </span>
            )}
          </td>
        );
      })}
      <td className={`${TD} text-center`}>
        {unit.isSold ? (
          <Badge tone="green" size="xs" dot={false}>
            {t('units.col.isSold')}
          </Badge>
        ) : (
          <Empty />
        )}
      </td>
      <td className={TD}>
        {unit.purchaseBy ? (
          <Badge tone={unit.purchaseBy === 'Loan' ? 'teal' : 'gray'} size="xs" dot={false}>
            {t(`units.purchaseBy.${unit.purchaseBy}`)}
          </Badge>
        ) : (
          <Empty />
        )}
      </td>
      <td className={TD}>{unit.loanBankName || <Empty />}</td>
      <td className={`${TD} whitespace-nowrap text-right`}>
        {canEdit && (
          <>
            <button
              type="button"
              className={ICON_BTN}
              disabled={busy}
              onClick={() => onEdit(unit.projectUnitId)}
              title={t('units.edit')}
              aria-label={t('units.edit')}
            >
              <Icon style="regular" name="pen-to-square" />
            </button>
            <button
              type="button"
              className={ICON_BTN}
              disabled={busy || !hasAnyOverride(unit)}
              onClick={() => onClear(unit)}
              title={t('units.clearOverride')}
              aria-label={t('units.clearOverride')}
            >
              <Icon style="regular" name="rotate-left" />
            </button>
          </>
        )}
        <button
          type="button"
          className={ICON_BTN}
          onClick={() => onHistory(unit)}
          title={t('units.history')}
          aria-label={t('units.history')}
        >
          <Icon style="regular" name="clock-rotate-left" />
        </button>
      </td>
    </tr>
  );
};

interface UnitEditRowProps {
  unit: BlockUnit;
  projectType: ProjectType;
  loanBankListId: string;
  saving: boolean;
  /** The server's message for this unit (e.g. a duplicate room + floor). */
  serverErrors: string[];
  onSave: (payload: UnitPayload) => void;
  onCancel: () => void;
}

/** Inline editor for one unit. Mounted only while editing, so the draft starts from the unit each time. */
export const UnitEditRow = ({
  unit,
  projectType,
  loanBankListId,
  saving,
  serverErrors,
  onSave,
  onCancel,
}: UnitEditRowProps) => {
  const { t } = useTranslation('blockUnitMaintenance');
  const columns = columnsFor(projectType);
  // The unit as it was when editing opened: a refetch while the row is open must not make
  // untouched cells look edited. The payload itself is built from the live `unit` (see submit).
  const [base] = useState(() => unit);
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(columns.map(f => [f, String(effectiveValue(base, f) ?? '')])),
  );
  const [isSold, setIsSold] = useState(base.isSold);
  const [purchaseBy, setPurchaseBy] = useState<PurchaseMethod | null>(base.purchaseBy);
  const [bank, setBank] = useState(base.loanBankName ?? '');
  const [localError, setLocalError] = useState<string | null>(null);

  const submit = () => {
    const patch: Partial<UnitValues> = {};
    for (const f of columns) {
      // Only what was touched: an untouched cell keeps whatever override (or none) it has.
      if (draft[f] === String(effectiveValue(base, f) ?? '')) continue;
      const parsed = parseInput(f, draft[f]);
      if (parsed === undefined) return setLocalError(inputErrorText(f, projectType, t));
      // Blank means "back to the book": only meaningful where an override exists.
      if (parsed === null && base.override[f] == null) continue;
      if (parsed !== effectiveValue(base, f)) patch[f] = parsed;
    }
    // Sale controls left alone: send no sale, and do not hold the unit to rules it may predate
    // (a legacy unit can be sold with no method; the server accepts a sale that did not change).
    const saleTouched =
      isSold !== base.isSold ||
      purchaseBy !== base.purchaseBy ||
      bank !== (base.loanBankName ?? '');
    let sale: UnitSale | undefined;
    if (saleTouched) {
      sale = {
        isSold,
        purchaseBy: isSold ? purchaseBy : null,
        loanBankName: isSold && purchaseBy === 'Loan' ? bank.trim() : null,
      };
      const check = unitSaleSchema.safeParse(sale);
      if (!check.success) return setLocalError(t(`errors.validation.${saleErrorKey(check.error)}`));
    }
    setLocalError(null);
    // Nothing changed: no request, no "saved" toast; the row just goes back to reading.
    if (Object.keys(patch).length === 0 && !sale) return onCancel();
    // Touched-ness is judged against what the editor opened with, but the write is built from the
    // live unit: an override that arrived by refetch since then must travel back unchanged,
    // because the server replaces the unit's overrides wholesale.
    onSave(buildPayloadUnit(unit, patch, sale));
  };

  const errors = localError ? [localError] : serverErrors;

  return (
    <>
      <tr className="bg-(--palette-warn-wash)/40">
        <td className={TD} />
        <td className={`${TD} text-(--palette-gray-600) tabular-nums`}>{unit.sequenceNumber}</td>
        {columns.map((f: OverrideField) => (
          <td key={f} className={TD}>
            <input
              type="text"
              inputMode={isNumericField(f) ? 'decimal' : undefined}
              value={draft[f]}
              onChange={e => setDraft(d => ({ ...d, [f]: e.target.value }))}
              aria-label={t(`fields.${fieldLabelKey(f, projectType)}`)}
              className={`${CELL_INPUT} ${isNumericField(f) ? 'text-right' : ''}`}
            />
          </td>
        ))}
        <td className={`${TD} text-center`}>
          <input
            type="checkbox"
            checked={isSold}
            onChange={e => setIsSold(e.target.checked)}
            aria-label={t('units.col.isSold')}
            className="rounded border-(--palette-line-strong) cursor-pointer align-middle"
          />
        </td>
        <td className={TD}>
          <select
            value={purchaseBy ?? ''}
            disabled={!isSold}
            onChange={e => setPurchaseBy((e.target.value || null) as PurchaseMethod | null)}
            aria-label={t('units.col.purchaseBy')}
            className={CELL_INPUT}
          >
            <option value="">—</option>
            <option value="Cash">{t('units.purchaseBy.Cash')}</option>
            <option value="Loan">{t('units.purchaseBy.Loan')}</option>
          </select>
        </td>
        <td className={TD}>
          <input
            type="text"
            list={loanBankListId}
            value={bank}
            disabled={!isSold || purchaseBy !== 'Loan'}
            onChange={e => setBank(e.target.value)}
            aria-label={t('units.col.loanBankName')}
            className={CELL_INPUT}
          />
        </td>
        <td className={`${TD} whitespace-nowrap text-right`}>
          <button
            type="button"
            className={`${ICON_BTN} text-green-700!`}
            disabled={saving}
            onClick={submit}
            title={t('units.save')}
            aria-label={t('units.save')}
          >
            <Icon
              style="solid"
              name={saving ? 'spinner' : 'check'}
              className={saving ? 'animate-spin' : ''}
            />
          </button>
          <button
            type="button"
            className={ICON_BTN}
            disabled={saving}
            onClick={onCancel}
            title={t('units.cancel')}
            aria-label={t('units.cancel')}
          >
            <Icon style="solid" name="xmark" />
          </button>
        </td>
      </tr>
      {errors.length > 0 && (
        <tr className="bg-(--palette-warn-wash)/40">
          <td
            colSpan={columnCountFor(columns.length)}
            className="px-3 pb-2 text-xs text-(--palette-danger)"
          >
            <ul role="alert">
              {errors.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </td>
        </tr>
      )}
    </>
  );
};
