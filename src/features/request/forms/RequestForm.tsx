import { useEffect, useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormContext, useWatch } from 'react-hook-form';
import { FormFieldShell, FormFields } from '@/shared/components/form';
import { useFormReadOnly } from '@/shared/components/form/context';
import Input from '@/shared/components/Input';
import SectionHeader from '@/shared/components/sections/SectionHeader';
import {
  FACILITY_SUM_PURPOSE,
  NO_FACILITY_PURPOSES,
  makeChannelFields,
  makeLimitFields,
  makePurposeFields,
} from '../configs/fields';
import PriorAppraisalBlock from '../components/PriorAppraisalBlock';
import { useAppraisalCopyHandler } from '../contexts/AppraisalCopyContext';

/**
 * The purpose and the prior appraisal are locked where `meta.priorLocked` is set: a submitted
 * request (a route-back included), or a draft the periodical-reappraisal Initiate created, whose
 * purpose and prior the backend fixes.
 */
const RequestForm = () => {
  const { t } = useTranslation('request');
  const locked = !!useWatch({ name: 'meta.priorLocked' });
  const channelFields = useMemo(() => makeChannelFields(t), [t]);
  const limits = useMemo(() => makeLimitFields(t), [t]);
  const { setValue } = useFormContext();
  const purpose = useWatch({ name: 'purpose' });
  const readOnly = useFormReadOnly();
  const copy = useAppraisalCopyHandler();
  // The round this construction inspection will have: set by the system, display-only. The page
  // hands it over only for a construction-inspection prior that is not blocked (and null otherwise),
  // through the context rather than the form: a reset would drop it and it would count as a change.
  const round = copy?.round ?? null;
  const roundId = useId();
  // The purpose gives up half its width while the round field is shown, so purpose, round, priority
  // and the appraisal-book toggle fit one row (3 + 3 + 3 + 3); without the round it stays half a row.
  const purposeFields = useMemo(
    () =>
      makePurposeFields(t).map(field =>
        field.name !== 'purpose'
          ? field
          : {
              ...field,
              ...(locked && { disabled: true }),
              ...(round != null && { wrapperClassName: 'col-span-3' }),
            },
      ),
    [t, locked, round],
  );
  const additional = useWatch({ name: 'detail.loanDetail.additionalFacilityLimit' });
  const previous = useWatch({ name: 'detail.loanDetail.previousFacilityLimit' });

  useEffect(() => {
    if (purpose === FACILITY_SUM_PURPOSE) {
      const sum = (additional ?? 0) + (previous ?? 0);
      setValue('detail.loanDetail.facilityLimit', sum, { shouldDirty: true });
    }
  }, [purpose, additional, previous, setValue]);

  // Only the limits the purpose uses are rendered. A limit left out is not cleared: its value stays
  // in the form (and is submitted) exactly as when the field was shown disabled.
  const limitFields = useMemo(() => {
    if (NO_FACILITY_PURPOSES.includes(purpose)) return [];
    // Before a purpose is chosen the facility limit shows like any other purpose's (not required yet).
    if (purpose !== FACILITY_SUM_PURPOSE) return [limits.facility];
    return [
      limits.additional,
      limits.previous,
      // The total is calculated above, so it is shown but not asked for.
      {
        ...limits.facility,
        label: t('requestForm.totalLimit'),
        required: false,
        requiredWhen: undefined,
        helperText: t('requestForm.autoCalculated'),
      },
    ];
  }, [purpose, limits, t]);

  // Label, span and read page behave like the neighbouring fields: the same shell FormFields uses.
  // Edit: a read-only (computed) box, focusable. Read page: label
  // over a plain value, the classes FormReadValue gives a text value.
  const roundField =
    round == null ? null : (
      <FormFieldShell
        name="currentRound"
        label={t('requestForm.currentRound.label')}
        labelFor={readOnly ? undefined : roundId}
        wrapperClassName="col-span-3"
        read={readOnly}
      >
        {readOnly ? (
          <div className="min-w-0 text-sm text-(--palette-ink) [overflow-wrap:anywhere]">
            {t('requestForm.currentRound.value', { n: round })}
          </div>
        ) : (
          <Input id={roundId} value={t('requestForm.currentRound.value', { n: round })} readOnly />
        )}
      </FormFieldShell>
    );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <SectionHeader title={t('requestForm.sections.purposeAndPrior')} />
        <div className="grid grid-cols-12 gap-x-3.5 gap-y-3">
          <FormFields fields={purposeFields.filter(f => f.name === 'purpose')} />
          {roundField}
          <FormFields fields={purposeFields.filter(f => f.name !== 'purpose')} />
          <PriorAppraisalBlock />
        </div>
      </div>
      <div>
        <SectionHeader title={t('requestForm.sections.channelAndLimit')} />
        <div className="grid grid-cols-12 gap-x-3.5 gap-y-3">
          <FormFields fields={channelFields} />
          <FormFields fields={limitFields} />
          {NO_FACILITY_PURPOSES.includes(purpose) && (
            <div className="col-span-3">
              <span className="mb-1 block text-xs font-medium text-(--palette-ink)">
                {t('requestForm.limitLabel')}
              </span>
              <div className="rounded-lg bg-(--palette-surface-2) px-3 py-2 text-xs text-(--palette-gray-500)">
                {t('requestForm.noLimit')}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RequestForm;
