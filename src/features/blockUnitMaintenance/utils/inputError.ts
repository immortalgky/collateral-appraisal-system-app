import type { TFunction } from 'i18next';
import type { OverrideField, ProjectType } from '../types';
import { fieldLabelKey, isNumericField, MAX_LENGTH } from './units';

/** The message for a value `parseInput` refused: a bad number, or text over the field's limit. */
export const inputErrorText = (
  f: OverrideField,
  projectType: ProjectType,
  t: TFunction<'blockUnitMaintenance'>,
): string =>
  isNumericField(f)
    ? t('errors.validation.invalidNumber')
    : t('errors.validation.tooLong', {
        field: t(`fields.${fieldLabelKey(f, projectType)}`),
        max: MAX_LENGTH[f],
      });
