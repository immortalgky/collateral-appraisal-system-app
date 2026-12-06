import { useMemo } from 'react';
import { useAppraisalTypeLabel } from '@/shared/hooks/useCodeLabels';
import { useParametersByGroup } from '@/shared/utils/parameterUtils';
import type { LineageLabels } from './lineageModel';

/**
 * Purpose and appraisal-type codes as the labels users read, in the current language. Called once by the
 * canvas and passed down, so each node does not read the parameter masters itself. Falls back to the raw
 * code when the master has no row, as the appraisal list does.
 */
export function useLineageLabels(): LineageLabels {
  const purposes = useParametersByGroup('AppraisalPurpose');
  const typeLabel = useAppraisalTypeLabel();
  const purposeByCode = useMemo(
    () => new Map(purposes.map(p => [p.code, p.description.trim()])),
    [purposes],
  );

  return useMemo(
    () => ({
      purpose: code => (code ? purposeByCode.get(code) || code : undefined),
      type: code => (code ? (typeLabel(code) ?? code) : undefined),
    }),
    [purposeByCode, typeLabel],
  );
}
