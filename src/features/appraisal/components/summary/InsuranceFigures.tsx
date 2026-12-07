import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/shared/utils/formatUtils';
import MachineryInsuranceLine from './MachineryInsuranceLine';

/**
 * The insurance figures of the price summary: building (or condo) insurance, and machinery insurance
 * beneath it. Each is drawn only when it applies to the appraisal; the one that remains takes the
 * first place, with no gap left where the other would be.
 */
export default function InsuranceFigures({
  buildingInsurance,
  machineryInsurance,
  showBuilding,
}: {
  buildingInsurance?: number | null;
  machineryInsurance?: number | null;
  showBuilding: boolean;
}) {
  const { t } = useTranslation('appraisal');
  return (
    <>
      {showBuilding && (
        <div data-testid="building-insurance">
          <p className="text-xs uppercase tracking-wider text-(--palette-gray-500) font-semibold">
            {t('decisionSummary.fields.buildingInsurance')}
          </p>
          <p className="text-xl font-semibold tabular-nums text-(--palette-ink) mt-1">
            {buildingInsurance != null ? formatNumber(buildingInsurance, 2) : '-'}
          </p>
        </div>
      )}
      <MachineryInsuranceLine value={machineryInsurance} className={showBuilding ? 'mt-3' : ''} />
    </>
  );
}
