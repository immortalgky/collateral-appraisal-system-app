import { useTranslation } from 'react-i18next';
import { isCondo } from '@/features/blockProject/types';
import type { ProjectType } from '../types';

const lowerFirst = (s: string) => `${s.charAt(0).toLowerCase()}${s.slice(1)}`;

/**
 * Label for a field name the server sends (Excel changes, history): `roomNumber` or `RoomNumber`.
 * An unknown name is shown as sent rather than as a raw i18n key.
 */
export const useFieldLabel = (projectType: ProjectType) => {
  const { t } = useTranslation('blockUnitMaintenance');
  return (field: string) => {
    const name = lowerFirst(field);
    const key = name === 'projectName' && isCondo(projectType) ? 'condoProjectName' : name;
    return t(`fields.${key}`, { defaultValue: field });
  };
};

/** Display text for a changed value the server sends as text: sale flags and methods are words, not "True"/"Cash". */
export const useFieldValue = () => {
  const { t } = useTranslation('blockUnitMaintenance');
  return (field: string, value: string): string => {
    const name = lowerFirst(field);
    // The server writes Yes/No for the sold flag (true/false is accepted too).
    if (name === 'isSold' && /^(true|false|yes|no)$/i.test(value))
      return t(/^(true|yes)$/i.test(value) ? 'values.yes' : 'values.no');
    if (name === 'purchaseBy' && (value === 'Cash' || value === 'Loan'))
      return t(`units.purchaseBy.${value}`);
    return value;
  };
};
