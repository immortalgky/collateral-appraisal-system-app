import { Fragment, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/features/auth/store';
import Icon from '@/shared/components/Icon';
import Badge from '@/shared/components/Badge';
import Button from '@/shared/components/Button';
import ConfirmDialog from '@/shared/components/ConfirmDialog';
import { TableRowSkeleton } from '@/shared/components/Skeleton';
import { useParameterDescription } from '@/shared/utils/parameterUtils';
import { isCondo } from '@/features/blockProject/types';
import {
  useClearOverride,
  useDownloadTemplate,
  useGetBook,
  useSaveUnits,
} from '../api/blockUnitMaintenance';
import BulkEditDialog from '../components/BulkEditDialog';
import ExcelUploadDialog from '../components/ExcelUploadDialog';
import UnitHistoryDialog from '../components/UnitHistoryDialog';
import { UnitEditRow, UnitRow } from '../components/UnitRow';
import type { BlockUnit, UnitSale, UnitValues } from '../types';
import {
  buildPayloadUnit,
  columnCountFor,
  fieldLabelKey,
  columnsFor,
  groupUnits,
  isNumericField,
  unitLabelOf,
} from '../utils/units';
import { errorMessages } from '../utils/errorMessages';
import { lookupErrorText } from '../utils/lookupErrorText';

const LOAN_BANK_LIST_ID = 'block-unit-maint-loan-banks';
const TH = 'px-3 py-2 text-xs font-semibold text-(--palette-gray-500) whitespace-nowrap';

const BlockUnitMaintenanceDetailPage = () => {
  const { appraisalNumber } = useParams<{ appraisalNumber: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation('blockUnitMaintenance');

  const { data: book, isLoading, isError, error } = useGetBook(appraisalNumber);
  const saveUnits = useSaveUnits();
  const clearOverride = useClearOverride();
  const downloadTemplate = useDownloadTemplate();
  // The server enforces it too (PUT, DELETE, Excel preview/upload need BLOCK_UNIT_MAINT_EDIT).
  const canEdit = useAuthStore(
    s => s.user?.permissions?.includes('BLOCK_UNIT_MAINT_EDIT') ?? false,
  );

  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editError, setEditError] = useState<string[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkErrors, setBulkErrors] = useState<string[]>([]);
  const [excelOpen, setExcelOpen] = useState(false);
  const [historyUnit, setHistoryUnit] = useState<BlockUnit | null>(null);
  const [clearUnit, setClearUnit] = useState<BlockUnit | null>(null);

  // Permission lost mid-session (the /auth/me keep-alive refreshes it): drop every edit surface
  // and the selection now, so nothing stays open or highlighted, and nothing returns if it comes back.
  if (
    !canEdit &&
    (editingId !== null || selected.size > 0 || bulkOpen || excelOpen || clearUnit !== null)
  ) {
    setEditingId(null);
    setSelected(new Set());
    setBulkOpen(false);
    setExcelOpen(false);
    setClearUnit(null);
  }

  const projectTypeLabel = useParameterDescription('ProjectType', book?.projectType ?? null);
  const units = useMemo(() => book?.units ?? [], [book]);
  const groups = useMemo(() => (book ? groupUnits(units, book.projectType) : []), [book, units]);
  const bankSuggestions = useMemo(
    () =>
      [...new Set(units.map(u => u.loanBankName?.trim()).filter((b): b is string => !!b))].sort(),
    [units],
  );

  const handleBack = () => navigate('/standalone/block-unit-maintenance');

  // A failed background refetch after a save keeps the book on screen; only a first load can fail the page.
  if (isError && !book) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <Icon style="solid" name="triangle-exclamation" className="size-12 text-red-500" />
        <p className="text-(--palette-gray-600)">{lookupErrorText(error, t)}</p>
        <Button variant="outline" onClick={handleBack}>
          {t('detail.backToSearch')}
        </Button>
      </div>
    );
  }

  const condo = !!book && isCondo(book.projectType);
  const columns = book ? columnsFor(book.projectType) : [];
  const columnCount = columnCountFor(columns.length);
  const unitLabel = (u: BlockUnit) => (book ? unitLabelOf(u, book.projectType) : '');
  const allIds = units.map(u => u.projectUnitId);
  const allSelected = allIds.length > 0 && allIds.every(id => selected.has(id));
  const busy = editingId !== null || saveUnits.isPending || clearOverride.isPending;

  // ─── Selection ──────────────────────────────────────────────────────────────
  const toggleOne = (id: string) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  /** Select them all, or — when they all already are — deselect them all. */
  const toggleMany = (ids: string[]) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (ids.every(id => next.has(id))) ids.forEach(id => next.delete(id));
      else ids.forEach(id => next.add(id));
      return next;
    });

  // ─── Writes ─────────────────────────────────────────────────────────────────
  const saveRow = (payload: ReturnType<typeof buildPayloadUnit>) => {
    if (!book) return;
    setEditError([]);
    saveUnits.mutate(
      { appraisalId: book.appraisalId, units: [payload] },
      {
        onSuccess: () => {
          toast.success(t('success.saved'));
          setEditingId(null);
        },
        onError: err => setEditError(errorMessages(err, t('errors.saveFailed'))),
      },
    );
  };

  const applyBulk = (overridePatch: Partial<UnitValues>, salePatch: Partial<UnitSale>) => {
    if (!book) return;
    setBulkErrors([]);
    saveUnits.mutate(
      {
        appraisalId: book.appraisalId,
        units: units
          .filter(u => selected.has(u.projectUnitId))
          .map(u => buildPayloadUnit(u, overridePatch, salePatch)),
      },
      {
        onSuccess: () => {
          toast.success(t('success.bulkSaved', { count: selected.size }));
          setBulkOpen(false);
          setSelected(new Set());
        },
        onError: err => setBulkErrors(errorMessages(err, t('errors.saveFailed'))),
      },
    );
  };

  const confirmClear = () => {
    if (!book || !clearUnit) return;
    clearOverride.mutate(
      { appraisalId: book.appraisalId, projectUnitId: clearUnit.projectUnitId },
      {
        onSuccess: () => toast.success(t('success.cleared')),
        onError: err => toast.error(errorMessages(err, t('errors.clearFailed')).join('\n')),
        onSettled: () => setClearUnit(null),
      },
    );
  };

  const soldPct =
    book && book.totalUnits > 0 ? Math.round((book.soldUnits / book.totalUnits) * 100) : 0;

  return (
    <div className="flex flex-col h-full min-h-0 gap-3">
      <datalist id={LOAN_BANK_LIST_ID}>
        {bankSuggestions.map(b => (
          <option key={b} value={b} />
        ))}
      </datalist>

      {/* ─── Header ───────────────────────────────────────────────────────── */}
      <div className="shrink-0 flex items-start gap-3">
        <button
          type="button"
          onClick={handleBack}
          aria-label={t('detail.backToSearch')}
          className="mt-0.5 flex items-center justify-center size-7 rounded-md border border-(--palette-line) text-(--palette-gray-500) hover:bg-(--palette-surface-2) hover:text-(--palette-ink) transition-colors"
        >
          <Icon style="solid" name="arrow-left" className="size-3.5" />
        </button>
        <div className="min-w-0">
          <h2
            className="text-base font-semibold text-(--palette-ink) truncate"
            title={book?.projectName ?? undefined}
          >
            {book?.projectName ?? appraisalNumber}
          </h2>
          {book && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-(--palette-gray-500)">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2 py-0.5 font-semibold text-(--palette-primary-text)">
                <Icon style="solid" name="hashtag" />
                {t('detail.number')}: {book.appraisalNumber}
              </span>
              {projectTypeLabel && (
                <Badge type="property" value={book.projectType} size="sm" dot={false}>
                  {projectTypeLabel}
                </Badge>
              )}
              {book.developer && (
                <span className="inline-flex items-center gap-1">
                  <Icon style="solid" name="user-tie" />
                  {t('detail.developer')}: {book.developer}
                </span>
              )}
              <Badge tone="gray" size="sm" dot={false} className="tabular-nums">
                <Icon style="solid" name="cubes" />
                {t('detail.units')}: {book.totalUnits}
              </Badge>
              <Badge
                tone={book.soldUnits > 0 ? 'green' : 'gray'}
                size="sm"
                dot={false}
                className="tabular-nums"
              >
                <Icon style="solid" name="circle-check" />
                {t('detail.sold')}: {book.soldUnits} ({soldPct}%)
              </Badge>
            </div>
          )}
        </div>
      </div>

      {/* ─── Toolbar ──────────────────────────────────────────────────────── */}
      <div className="shrink-0 flex flex-wrap items-center gap-2">
        {!canEdit && <p className="text-xs text-(--palette-gray-500)">{t('detail.readOnly')}</p>}
        <span className="flex-1" />
        <Button
          size="sm"
          variant="outline"
          disabled={!book}
          isLoading={downloadTemplate.isPending}
          onClick={() =>
            book &&
            downloadTemplate.mutate(
              { appraisalId: book.appraisalId, appraisalNumber: book.appraisalNumber },
              {
                onError: err =>
                  toast.error(errorMessages(err, t('errors.downloadFailed')).join('\n')),
              },
            )
          }
        >
          <Icon style="solid" name="download" className="size-3.5 mr-1.5" />
          {t('excel.download')}
        </Button>
        {canEdit && (
          <Button
            size="sm"
            variant="outline"
            disabled={!book || busy}
            onClick={() => setExcelOpen(true)}
          >
            <Icon style="solid" name="upload" className="size-3.5 mr-1.5" />
            {t('excel.upload')}
          </Button>
        )}
      </div>

      {canEdit && selected.size > 0 && (
        <div className="shrink-0 flex items-center gap-3 flex-wrap rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
          <span className="text-xs font-medium text-(--palette-primary-text)">
            {t('bulk.selectedCount', { count: selected.size })}
          </span>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setBulkErrors([]);
              setBulkOpen(true);
            }}
          >
            <Icon style="regular" name="pen-to-square" className="size-3.5 mr-1.5" />
            {t('bulk.open')}
          </Button>
          <span className="flex-1" />
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            {t('bulk.clear')}
          </Button>
        </div>
      )}

      {/* ─── Units table ──────────────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 bg-(--palette-surface) rounded-lg border border-(--palette-line) overflow-hidden flex flex-col">
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-table">
            <thead className="bg-(--palette-surface-2) sticky top-0 z-10 border-b border-(--palette-line)">
              <tr>
                <th className="w-8 px-3">
                  {canEdit && (
                    <input
                      type="checkbox"
                      checked={allSelected}
                      ref={el => {
                        if (el) el.indeterminate = selected.size > 0 && !allSelected;
                      }}
                      onChange={() => toggleMany(allIds)}
                      disabled={units.length === 0}
                      aria-label={t('detail.selectAllUnits')}
                      className="rounded border-(--palette-line-strong) cursor-pointer align-middle"
                    />
                  )}
                </th>
                <th className={`${TH} text-left`}>#</th>
                {book &&
                  columns.map(f => (
                    <th
                      key={f}
                      className={`${TH} ${isNumericField(f) ? 'text-right' : 'text-left'}`}
                    >
                      {t(`fields.${fieldLabelKey(f, book.projectType)}`)}
                    </th>
                  ))}
                <th className={`${TH} text-center`}>{t('units.col.isSold')}</th>
                <th className={`${TH} text-left`}>{t('units.col.purchaseBy')}</th>
                <th className={`${TH} text-left`}>{t('units.col.loanBankName')}</th>
                <th className="w-28" />
              </tr>
            </thead>
            <tbody className="divide-y divide-(--palette-line-soft)">
              {isLoading || !book ? (
                <TableRowSkeleton
                  columns={Array.from({ length: columnCount }, () => ({ width: 'w-16' }))}
                  rows={8}
                />
              ) : units.length === 0 ? (
                <tr>
                  <td
                    colSpan={columnCount}
                    className="px-4 py-16 text-center text-sm text-(--palette-gray-500)"
                  >
                    {t('units.empty')}
                  </td>
                </tr>
              ) : (
                groups.map(g => {
                  const ids = g.units.map(u => u.projectUnitId);
                  const picked = ids.filter(id => selected.has(id)).length;
                  return (
                    <Fragment key={g.key}>
                      <tr className="bg-primary/10">
                        <td colSpan={columnCount} className="border-l-4 border-primary px-3 py-1.5">
                          <div className="flex items-center gap-3">
                            <Icon
                              style="solid"
                              name={condo ? 'building' : 'house'}
                              className="text-(--palette-primary-text)"
                            />
                            <span className="text-xs font-semibold text-(--palette-ink)">
                              {g.name
                                ? t(condo ? 'detail.group.tower' : 'detail.group.model', {
                                    name: g.name,
                                  })
                                : t(condo ? 'detail.group.noTower' : 'detail.group.noModel')}
                            </span>
                            <Badge tone="gray" size="xs" dot={false} className="tabular-nums">
                              {t('detail.group.count', { count: g.units.length })}
                            </Badge>
                            {picked > 0 && (
                              <span className="text-xs font-medium text-(--palette-primary-text) tabular-nums">
                                {t('bulk.selectedCount', { count: picked })}
                              </span>
                            )}
                            {canEdit && (
                              <Button
                                size="xs"
                                variant="outline"
                                className="bg-(--palette-surface)"
                                onClick={() => toggleMany(ids)}
                              >
                                {picked === ids.length
                                  ? t('detail.deselectGroup')
                                  : t(condo ? 'detail.selectTower' : 'detail.selectModel')}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {g.units.map(u =>
                        canEdit && u.projectUnitId === editingId ? (
                          <UnitEditRow
                            key={u.projectUnitId}
                            unit={u}
                            projectType={book.projectType}
                            loanBankListId={LOAN_BANK_LIST_ID}
                            saving={saveUnits.isPending}
                            serverErrors={editError}
                            onSave={saveRow}
                            onCancel={() => {
                              setEditingId(null);
                              setEditError([]);
                            }}
                          />
                        ) : (
                          <UnitRow
                            key={u.projectUnitId}
                            unit={u}
                            projectType={book.projectType}
                            selected={selected.has(u.projectUnitId)}
                            busy={busy}
                            canEdit={canEdit}
                            onToggleSelect={toggleOne}
                            onEdit={id => {
                              setEditError([]);
                              setEditingId(id);
                            }}
                            onClear={setClearUnit}
                            onHistory={setHistoryUnit}
                          />
                        ),
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="shrink-0 border-t border-(--palette-line) bg-(--palette-surface-2) px-4 py-2 text-xs text-(--palette-gray-500)">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-sm bg-(--palette-danger)" />
            <span className="font-semibold text-(--palette-danger)">
              {t('detail.legendOverridden')}
            </span>
            {t('detail.legendHint')}
          </span>
        </div>
      </div>

      {/* ─── Dialogs ──────────────────────────────────────────────────────── */}
      {canEdit && book && bulkOpen && (
        <BulkEditDialog
          projectType={book.projectType}
          count={selected.size}
          isPending={saveUnits.isPending}
          serverErrors={bulkErrors}
          loanBankListId={LOAN_BANK_LIST_ID}
          onSubmit={applyBulk}
          onClose={() => setBulkOpen(false)}
        />
      )}
      {canEdit && book && excelOpen && (
        <ExcelUploadDialog
          appraisalId={book.appraisalId}
          projectType={book.projectType}
          onClose={() => setExcelOpen(false)}
        />
      )}
      {book && historyUnit && (
        <UnitHistoryDialog
          appraisalId={book.appraisalId}
          projectType={book.projectType}
          projectUnitId={historyUnit.projectUnitId}
          unitLabel={unitLabel(historyUnit)}
          onClose={() => setHistoryUnit(null)}
        />
      )}
      <ConfirmDialog
        isOpen={!!clearUnit}
        onClose={() => setClearUnit(null)}
        onConfirm={confirmClear}
        title={t('units.clearTitle')}
        message={t('units.clearConfirm', { unit: clearUnit ? unitLabel(clearUnit) : '' })}
        variant="warning"
        isLoading={clearOverride.isPending}
      />
    </div>
  );
};

export default BlockUnitMaintenanceDetailPage;
