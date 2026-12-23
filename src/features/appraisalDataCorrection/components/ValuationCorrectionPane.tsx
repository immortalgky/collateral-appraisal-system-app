import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  FormFields,
  FormProvider,
  FormSection,
  FormSheet,
  UserFormLayoutProvider,
  type FormField,
} from '@/shared/components/form';
import ActionBar from '@/shared/components/ActionBar';
import Button from '@/shared/components/Button';
import Icon from '@/shared/components/Icon';
import DataErrorState from '@/shared/components/DataErrorState';
import UnsavedChangesDialog from '@/shared/components/UnsavedChangesDialog';
import { useUnsavedChangesWarning } from '@/shared/hooks/useUnsavedChangesWarning';
import type { PropertyCorrectionDtoType } from '@/shared/schemas/v1';
import {
  useCorrectValuationData,
  useGetValuationCorrection,
  type ValuationCorrectionData,
} from '../api/appraisalDataCorrection';
import { diffFormValues, type DiffEntry } from '../utils/formDiff';
import { readApiError } from '../utils/readApiError';
import { withReason } from '../utils/withReason';
import CorrectionConfirmDialog from './CorrectionConfirmDialog';
import { EditorScroller, hasEdit } from './EditorScroller';
import LatestCorrectionCard from './LatestCorrectionCard';
import { VALUATION_FIELDS, type ValuationField } from '../utils/correctionHistory';
import { formatISO, parseISO } from 'date-fns';

type FormValues = Record<string, unknown>;

/**
 * Only the columns on screen (VALUATION_FIELDS; the endpoint takes any column of the valuation row), so the
 * diff and the payload built from it can name nothing else. Add a name there (and a field below) to offer another.
 */
const pick = (values: FormValues) =>
  Object.fromEntries(VALUATION_FIELDS.map(k => [k, values[k] ?? null]));

/**
 * The stored date in the picker's own form: that day's midnight in the browser, with its offset, as
 * `formatISO` writes it. Re-picking the stored day then leaves the form clean, where the raw
 * "2026-03-01T10:30:00" would read as an edit.
 */
const asPickerDate = (value: string) => formatISO(parseISO(value.slice(0, 10)));

const bahtPrefix = createElement('span', { className: 'text-sm text-(--palette-gray-400)' }, '฿');

/** Insurance figures are nullable: an empty box clears the stored value. */
const money = z.number().nonnegative().nullable().optional();

/**
 * Corrects the valuation row (ValuationAnalyses) of a Completed appraisal. Same flow as the property
 * editor: seed from the record, diff on save, confirm with a reason, one audited PUT. Unlike it, the PUT
 * takes only the fields that changed: an absent field keeps its stored value, so the page never writes
 * a column it does not show.
 */
export function ValuationCorrectionPane({
  appraisalId,
  latestEdit,
  onOpenHistory,
  onDirtyChange,
}: {
  appraisalId: string;
  latestEdit: PropertyCorrectionDtoType | undefined;
  onOpenHistory: () => void;
  /** Reports whether the form holds unsaved changes, for the rail's marker. */
  onDirtyChange: (isDirty: boolean) => void;
}) {
  const { t } = useTranslation('appraisalDataCorrection');
  const [pendingSubmit, setPendingSubmit] = useState<{
    reason: string;
    /** Only the fields that changed. */
    payload: Partial<ValuationCorrectionData>;
    diff: DiffEntry[];
  } | null>(null);

  const { data, isLoading, isError, refetch } = useGetValuationCorrection(appraisalId);
  const { mutate: correctValuation, isPending } = useCorrectValuationData();

  // The GET returns every column null when the appraisal was never priced: there is no row to correct.
  const defaults = useMemo<FormValues | undefined>(() => {
    if (!data?.valuationDate) return undefined;
    return { ...pick({ ...data }), valuationDate: asPickerDate(data.valuationDate), reason: '' };
  }, [data]);

  const schema = useMemo(
    () =>
      withReason(
        z.object({
          insuranceValue: money,
          machineryInsuranceValue: money,
          valuationDate: z.string().min(1),
        }),
        t('detail.reasonRequired'),
      ),
    [t],
  );

  const methods = useForm<FormValues>({
    defaultValues: defaults ?? { reason: '' },
    // Gates the save only (the reason included); the values sent are read with getValues.
    resolver: zodResolver(schema as never) as Resolver<FormValues>,
  });
  const {
    handleSubmit,
    reset,
    getValues,
    formState: { dirtyFields },
  } = methods;

  // What the form is compared against, for Discard and the confirm dialog: the record as loaded, or as
  // just saved. Not `defaults` itself — after a save the form holds what was saved while `defaults`
  // still holds the old record until the refetch lands.
  const baseline = useRef<FormValues | undefined>(defaults);
  // dirtyFields, not isDirty: read during render, the proxy keeps it current. `reason` is not an edit.
  const hasDirtyFields = Object.entries(dirtyFields).some(([k, v]) => k !== 'reason' && hasEdit(v));
  useEffect(() => {
    if (!defaults) return;
    // A refetch (e.g. the one a save triggers) must not throw away field edits typed since then.
    if (baseline.current && hasDirtyFields) return;
    baseline.current = defaults;
    reset({ ...defaults, reason: getValues('reason') ?? '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaults]);

  useEffect(() => {
    onDirtyChange(hasDirtyFields);
    // Unmounting (another entry selected, or the page left) clears the marker with it.
    return () => onDirtyChange(false);
  }, [hasDirtyFields, onDirtyChange]);
  const { blocker, skipWarning } = useUnsavedChangesWarning(hasDirtyFields);

  // Machinery is offered when the appraisal has machinery, or when a value is stored anyway (migrated
  // data), so a wrong figure can still be fixed or cleared.
  const showMachinery = !!data?.hasMachinery || data?.machineryInsuranceValue != null;

  const fields = useMemo<FormField[]>(() => {
    const moneyField = (name: string, label: string): FormField => ({
      type: 'number-input',
      label,
      name,
      wrapperClassName: 'col-span-6',
      maxIntegerDigits: 16,
      decimalPlaces: 2,
      leftIcon: bahtPrefix,
    });
    return [
      moneyField('insuranceValue', t('valuation.insuranceValue')),
      ...(showMachinery
        ? [moneyField('machineryInsuranceValue', t('valuation.machineryInsuranceValue'))]
        : []),
      {
        type: 'date-input',
        label: t('valuation.valuationDate'),
        name: 'valuationDate',
        wrapperClassName: 'col-span-6',
        required: true,
        // The server refuses a future date; past dates stay open for fixing migrated data.
        disableFutureDates: true,
      },
    ];
  }, [t, showMachinery]);

  const reasonField: FormField = {
    type: 'textarea',
    label: t('confirmDialog.reasonLabel'),
    name: 'reason',
    required: true,
    maxLength: 4000,
    showCharCount: true,
    wrapperClassName: 'col-span-12',
  };

  // Only before the first seed: a later failed refetch keeps the form (and its unsaved edits).
  if (isError && !defaults) {
    return <DataErrorState title={t('valuation.loadFailed')} onRetry={() => refetch()} />;
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Icon
          name="spinner"
          style="solid"
          className="size-8 animate-spin text-(--palette-primary-text)"
        />
      </div>
    );
  }

  if (!defaults) {
    return (
      <div className="flex items-center justify-center h-64 px-6 text-center text-(--palette-gray-500)">
        {t('valuation.notPriced')}
      </div>
    );
  }

  const onSubmit = () => {
    const values = getValues();
    // A date compares as its day (formDiff's date-only fields), so re-picking the stored day is no change.
    // Labels are the page's own, translated: formDiff only knows the property forms' English labels.
    const diff = diffFormValues(pick(baseline.current ?? defaults), pick(values)).map(d => ({
      ...d,
      label: t(`valuation.${d.key as ValuationField}`),
    }));
    if (diff.length === 0) {
      toast.error(t('detail.noChanges'));
      return;
    }

    // Plain fields, so each diff key is the field name. null clears the stored value.
    const payload = Object.fromEntries(
      diff.map(d => [d.key, values[d.key] ?? null]),
    ) as Partial<ValuationCorrectionData>;
    // The picker writes the browser's midnight with its offset ("2026-03-05T00:00:00+09:00"). Send the day as
    // shown instead, so a browser outside the bank's time zone cannot store the day before.
    if (payload.valuationDate) payload.valuationDate = payload.valuationDate.slice(0, 10);
    setPendingSubmit({ reason: String(values.reason ?? '').trim(), payload, diff });
  };

  const handleConfirm = () => {
    if (!pendingSubmit) return;
    correctValuation(
      { appraisalId, reason: pendingSubmit.reason, data: pendingSubmit.payload },
      {
        onSuccess: () => {
          toast.success(t('detail.saveSuccess'));
          setPendingSubmit(null);
          skipWarning();
          // The reason belongs to the correction just saved, not to the next one.
          const saved = { ...getValues(), reason: '' };
          baseline.current = saved;
          reset(saved);
        },
        onError: error => {
          // 409: the appraisal was reopened out from under the admin mid-edit. 400 NO_CHANGES:
          // the record already holds these values (the preview compares the form, not the record).
          const { errorCode, detail } = readApiError(error);
          if (errorCode === 'APPRAISAL_NOT_COMPLETED') {
            toast.error(t('detail.appraisalNotCompleted'));
          } else if (errorCode === 'NO_CHANGES') {
            toast.error(t('detail.noChangesSaved'));
          } else {
            toast.error(detail || t('detail.saveFailed'));
          }
          setPendingSubmit(null);
        },
      },
    );
  };

  return (
    <UserFormLayoutProvider>
      <FormProvider methods={methods} schema={schema}>
        <form onSubmit={handleSubmit(onSubmit)} className="flex-1 min-h-0 flex flex-col">
          <EditorScroller>
            <div className="@container/form-shell px-3 pb-6 pt-[0.8571rem]">
              <div className="flex min-w-0 flex-col gap-[0.8571rem]">
                {latestEdit && (
                  <LatestCorrectionCard correction={latestEdit} onViewAll={onOpenHistory} />
                )}
                <FormSheet>
                  <FormSection title={t('valuation.sectionTitle')} icon="coins">
                    <FormFields fields={fields} />
                  </FormSection>
                </FormSheet>
                <FormSheet>
                  <FormSection title={t('detail.reasonTitle')} icon="comment">
                    <FormFields fields={[reasonField]} />
                  </FormSection>
                </FormSheet>
              </div>
            </div>
          </EditorScroller>

          <ActionBar>
            <ActionBar.Left>
              <Button
                type="button"
                variant="ghost"
                onClick={() => reset({ ...(baseline.current ?? defaults), reason: '' })}
                disabled={!hasDirtyFields || isPending}
              >
                {t('detail.discard')}
              </Button>
            </ActionBar.Left>
            <ActionBar.Right>
              <Button type="submit" disabled={!hasDirtyFields || isPending}>
                {t('detail.submit')}
              </Button>
            </ActionBar.Right>
          </ActionBar>
        </form>

        <CorrectionConfirmDialog
          isOpen={pendingSubmit !== null}
          onClose={() => setPendingSubmit(null)}
          onConfirm={handleConfirm}
          diff={pendingSubmit?.diff ?? []}
          reason={pendingSubmit?.reason ?? ''}
          isLoading={isPending}
        />

        <UnsavedChangesDialog blocker={blocker} />
      </FormProvider>
    </UserFormLayoutProvider>
  );
}
