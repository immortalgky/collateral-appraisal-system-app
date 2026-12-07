import { useTranslation } from 'react-i18next';
import Modal from '@/shared/components/Modal';
import { formatLocaleDateTime } from '@/shared/utils/dateUtils';
import { useGetUnitHistory } from '../api/blockUnitMaintenance';
import type { ProjectType } from '../types';
import { useFieldLabel, useFieldValue } from '../utils/useFieldLabel';

const TH = 'px-3 py-2 text-xs font-semibold text-(--palette-gray-600) text-left whitespace-nowrap';
const TD = 'px-3 py-1.5 text-(--palette-ink)';

interface UnitHistoryDialogProps {
  appraisalId: string;
  projectType: ProjectType;
  projectUnitId: string;
  unitLabel: string;
  onClose: () => void;
}

export default function UnitHistoryDialog({
  appraisalId,
  projectType,
  projectUnitId,
  unitLabel,
  onClose,
}: UnitHistoryDialogProps) {
  const { t, i18n } = useTranslation('blockUnitMaintenance');
  const fieldLabel = useFieldLabel(projectType);
  const fieldValue = useFieldValue();
  const { data, isLoading, isError } = useGetUnitHistory(appraisalId, projectUnitId);

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('history.title', { unit: unitLabel })}
      size="xl"
      compact
    >
      {isLoading ? (
        <div className="space-y-2" role="status" aria-label={t('history.loading')}>
          {[1, 2, 3].map(i => (
            <div key={i} className="h-8 animate-pulse rounded bg-(--palette-surface-3)" />
          ))}
        </div>
      ) : isError ? (
        <p role="alert" className="text-sm text-(--palette-danger)">
          {t('history.loadFailed')}
        </p>
      ) : !data || data.length === 0 ? (
        <p className="py-6 text-center text-sm text-(--palette-gray-500)">{t('history.empty')}</p>
      ) : (
        <div className="max-h-[60vh] overflow-auto rounded-lg border border-(--palette-line)">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-(--palette-surface-2)">
              <tr>
                <th className={TH}>{t('history.col.when')}</th>
                <th className={TH}>{t('history.col.field')}</th>
                <th className={TH}>{t('history.col.from')}</th>
                <th className={TH}>{t('history.col.to')}</th>
                <th className={TH}>{t('history.col.who')}</th>
                <th className={TH}>{t('history.col.source')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-(--palette-line-soft)">
              {data.map((h, i) => (
                <tr key={`${h.changedOn}-${h.field}-${i}`}>
                  <td className={`${TD} whitespace-nowrap`}>
                    {formatLocaleDateTime(h.changedOn, i18n.language)}
                  </td>
                  <td className={TD}>{fieldLabel(h.field)}</td>
                  <td className={`${TD} text-(--palette-gray-500)`}>
                    {h.oldValue == null ? '—' : fieldValue(h.field, h.oldValue)}
                  </td>
                  <td className={`${TD} font-medium`}>
                    {h.newValue == null ? '—' : fieldValue(h.field, h.newValue)}
                  </td>
                  <td className={TD}>{h.changedBy ?? '—'}</td>
                  <td className={TD}>
                    {t(`history.source.${h.source}`, { defaultValue: h.source })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
