import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppraisalTypeLabel } from '@/shared/hooks/useCodeLabels';
import { useParametersByGroup } from '@/shared/utils/parameterUtils';
import type { LineageLabels } from './lineageModel';

/**
 * Purpose and appraisal-type codes as the labels users read, in the current language. Called once by the
 * canvas and passed down, so each node does not read the parameter masters itself. Falls back to the raw
 * code when the master has no row, as the appraisal list does.
 */
export function useLineageLabels(): LineageLabels {
  const { t } = useTranslation('appraisal');
  const purposes = useParametersByGroup('AppraisalPurpose');
  const typeLabel = useAppraisalTypeLabel();
  const purposeByCode = useMemo(
    () => new Map(purposes.map(p => [p.code, p.description.trim()])),
    [purposes],
  );

  return useMemo(() => {
    const type = (code: string | null | undefined) =>
      code ? (typeLabel(code) ?? code) : undefined;
    return {
      purpose: code => (code ? purposeByCode.get(code) || code : undefined),
      kind: node =>
        node.isLegacyBook
          ? t('activityTracking.lineage.legacyBook')
          : node.inspectionNumber != null
            ? t('activityTracking.lineage.inspection', { number: node.inspectionNumber })
            : type(node.appraisalType),
    } satisfies LineageLabels;
  }, [purposeByCode, typeLabel, t]);
}
