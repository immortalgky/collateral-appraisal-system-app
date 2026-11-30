import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/shared/utils/formatUtils';

/**
 * The machinery insurance value, under the building insurance figure of the price summary. Its own
 * line, not part of the building figure above it. Shown only when the appraisal has machinery
 * priced for insurance (null: there is none, and the line is left out).
 */
export default function MachineryInsuranceLine({
  value,
  className = 'mt-3',
}: {
  value?: number | null;
  /** Spacing above the line: none when it is the first figure in its column. */
  className?: string;
}) {
  const { t } = useTranslation('appraisal');
  if (value == null) return null;
  return (
    <div className={className} data-testid="machinery-insurance">
      <p className="text-xs uppercase tracking-wider text-(--palette-gray-500) font-semibold">
        {t('decisionSummary.fields.machineryInsuranceValue')}
      </p>
      <p className="text-xl font-semibold tabular-nums text-(--palette-ink) mt-1">
        {formatNumber(value, 2)}
      </p>
    </div>
  );
}
