import { useState, type ChangeEvent } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import Modal from '@/shared/components/Modal';
import Button from '@/shared/components/Button';
import Icon from '@/shared/components/Icon';
import {
  checkXlsx,
  MAX_REAPPRAISAL_XLSX_UPLOAD_MB,
} from '@/features/blockProject/utils/xlsxUpload';
import { useApplyExcel, usePreviewExcel } from '../api/blockUnitMaintenance';
import type { ExcelPreview, ProjectType } from '../types';
import { errorMessages } from '../utils/errorMessages';
import { useFieldLabel, useFieldValue } from '../utils/useFieldLabel';

const TH = 'px-3 py-2 text-xs font-semibold text-(--palette-gray-600) text-left whitespace-nowrap';
const TD = 'px-3 py-1.5 text-(--palette-ink)';

interface ExcelUploadDialogProps {
  appraisalId: string;
  projectType: ProjectType;
  onClose: () => void;
}

/** Pick .xlsx -> preview (writes nothing) -> confirm. Mounted only while open, so closing drops the file and the preview. */
export default function ExcelUploadDialog({
  appraisalId,
  projectType,
  onClose,
}: ExcelUploadDialogProps) {
  const { t } = useTranslation('blockUnitMaintenance');
  const fieldLabel = useFieldLabel(projectType);
  const fieldValue = useFieldValue();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ExcelPreview | null>(null);
  // Row messages from a refused preview or apply (already prefixed "Row N: …").
  const [failures, setFailures] = useState<string[]>([]);
  const previewMutation = usePreviewExcel();
  const applyMutation = useApplyExcel();
  const isApplying = applyMutation.isPending;

  const runPreview = (picked: File) =>
    previewMutation.mutate(
      { appraisalId, file: picked },
      {
        onSuccess: setPreview,
        onError: err => setFailures(errorMessages(err, t('excel.previewFailed'))),
      },
    );

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    // Cleared so picking the same file again (after fixing it in Excel) fires another change event.
    e.target.value = '';
    if (!picked) return;
    const problem = checkXlsx(picked, MAX_REAPPRAISAL_XLSX_UPLOAD_MB);
    if (problem)
      return void toast.error(t(`excel.${problem}`, { max: MAX_REAPPRAISAL_XLSX_UPLOAD_MB }));
    setPreview(null);
    setFailures([]);
    try {
      // A copy of the bytes as they are now: Confirm then posts exactly what was previewed, even
      // if the file is saved again in Excel in between.
      const copy = new File([await picked.arrayBuffer()], picked.name, { type: picked.type });
      setFile(copy);
      runPreview(copy);
    } catch {
      setFile(null);
      setFailures([t('excel.previewFailed')]);
    }
  };

  const apply = () => {
    if (!file) return;
    setFailures([]);
    applyMutation.mutate(
      { appraisalId, file },
      {
        onSuccess: r => {
          toast.success(t('excel.applied', { units: r.changedUnits, fields: r.changedFields }));
          onClose();
        },
        // The server refused a file the preview had passed (the data moved in between).
        onError: err => setFailures(errorMessages(err, t('excel.applyFailed'))),
      },
    );
  };

  const hasErrors = (preview?.errors.length ?? 0) > 0;
  const noChanges = !!preview && !hasErrors && preview.changes.length === 0;

  return (
    <Modal
      isOpen
      onClose={() => !isApplying && onClose()}
      title={t('excel.title')}
      size="xl"
      compact
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-(--palette-line-strong) px-3 py-1.5 text-xs font-medium text-(--palette-ink) hover:bg-(--palette-surface-2) focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-1">
            <Icon name="file-arrow-up" style="regular" />
            {file ? t('excel.chooseAnother') : t('excel.choose')}
            <input
              type="file"
              accept=".xlsx"
              className="sr-only"
              onChange={handleFile}
              disabled={previewMutation.isPending || isApplying}
            />
          </label>
          {file && (
            <span className="min-w-0 truncate text-xs text-(--palette-ink)" title={file.name}>
              {file.name}
            </span>
          )}
        </div>

        <div className="rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/10 px-3 py-2 text-xs text-(--palette-ink)">
          <p>{t('excel.ruleTemplate')}</p>
          <p>{t('excel.ruleBlank')}</p>
          <p>{t('excel.ruleEqualBook')}</p>
          <p>{t('excel.ruleSale')}</p>
        </div>

        {previewMutation.isPending && (
          <div className="space-y-2" role="status" aria-label={t('excel.checking')}>
            {[1, 2, 3].map(i => (
              <div key={i} className="h-8 animate-pulse rounded bg-(--palette-surface-3)" />
            ))}
          </div>
        )}

        {failures.length > 0 && (
          <ul role="alert" className="max-h-48 overflow-auto text-xs text-(--palette-danger)">
            {failures.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        )}

        {preview && hasErrors && (
          <section className="flex flex-col gap-2">
            <p role="alert" className="text-xs font-medium text-(--palette-danger)">
              {t('excel.errorsBanner', { count: preview.errors.length })}
            </p>
            <div className="max-h-48 overflow-auto rounded-lg border border-(--palette-line)">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-(--palette-surface-2)">
                  <tr>
                    <th className={TH}>{t('excel.col.row')}</th>
                    <th className={TH}>{t('excel.col.problem')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-(--palette-line-soft)">
                  {preview.errors.map((e, i) => (
                    <tr key={`${e.row}-${i}`}>
                      <td className={`${TD} tabular-nums`}>{e.row}</td>
                      <td className={TD}>{e.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {preview && preview.changes.length > 0 && (
          <section className="flex flex-col gap-2">
            <p className="text-xs font-medium text-(--palette-ink)">
              {t('excel.changesBanner', { count: preview.changes.length })}
            </p>
            <div className="max-h-72 overflow-auto rounded-lg border border-(--palette-line)">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-(--palette-surface-2)">
                  <tr>
                    <th className={TH}>{t('excel.col.unit')}</th>
                    <th className={TH}>{t('excel.col.field')}</th>
                    <th className={TH}>{t('excel.col.from')}</th>
                    <th className={TH}>{t('excel.col.to')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-(--palette-line-soft)">
                  {preview.changes.map((c, i) => (
                    <tr key={`${c.projectUnitId}-${c.field}-${i}`}>
                      <td className={TD}>{c.unitLabel}</td>
                      <td className={TD}>{fieldLabel(c.field)}</td>
                      <td className={`${TD} text-(--palette-gray-500)`}>
                        {c.from == null ? '—' : fieldValue(c.field, c.from)}
                      </td>
                      <td className={`${TD} font-medium`}>
                        {c.to == null ? '—' : fieldValue(c.field, c.to)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {noChanges && <p className="text-xs text-(--palette-gray-500)">{t('excel.noChanges')}</p>}

        <div className="flex items-center justify-end gap-2 border-t border-(--palette-line-soft) pt-3">
          <Button variant="ghost" onClick={onClose} disabled={isApplying}>
            {t('excel.cancel')}
          </Button>
          <Button
            onClick={apply}
            disabled={!preview || hasErrors || noChanges || previewMutation.isPending}
            isLoading={isApplying}
          >
            {t('excel.confirm')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
