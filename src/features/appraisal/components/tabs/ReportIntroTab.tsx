import { useEffect, useMemo, useRef } from 'react';
import { type SubmitHandler, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import Icon from '@shared/components/Icon';
import Button from '@shared/components/Button';
import TextActionButton from '@shared/components/TextActionButton';
import ActionBar from '@shared/components/ActionBar';
import UnsavedChangesDialog from '@shared/components/UnsavedChangesDialog';
import { useUnsavedChangesWarning } from '@shared/hooks/useUnsavedChangesWarning';
import { FormProvider } from '@/shared/components/form/FormProvider';
import { FormFields } from '@/shared/components/form';
import DataErrorState from '@/shared/components/DataErrorState';
import { usePageReadOnly } from '@/shared/contexts/PageReadOnlyContext';
import { useAppraisalId } from '@/features/appraisal/context/AppraisalContext';
import {
  useGetReportIntro,
  useGetReportIntroSuggested,
  useSaveReportIntro,
} from '@features/appraisal/api';
import {
  reportIntroForm,
  reportIntroFormDefault,
  type reportIntroFormType,
} from '../../schemas/form';
import { reportIntroFields } from '../../configs/fields';

// Literal key map — `t()`'s strict typed keys reject a dynamically-concatenated string
// (`reportIntro.fields.${field.name}`), so each field name is mapped to its
// literal translation key here instead.
const LABEL_KEYS = {
  assignment: 'reportIntro.fields.assignment',
  valuationPurpose: 'reportIntro.fields.valuationPurpose',
  propertyCharacteristics: 'reportIntro.fields.propertyCharacteristics',
} as const;

// Fields that start from the server's template (1.1, 1.2); 1.4 stays free text.
const TEMPLATE_FIELDS = ['assignment', 'valuationPurpose'] as const;

/**
 * The appraisal book's intro page (วัตถุประสงค์) — three free-text fields (assignment / valuation
 * purpose / property characteristics) stored once per appraisal, for every appraisal type. A
 * report-only form shown in the Appraisal Book Builder on the Documents page.
 */
export const ReportIntroTab = () => {
  const readOnly = usePageReadOnly();
  const { t } = useTranslation('appraisal');
  const appraisalId = useAppraisalId();

  const { data, isLoading, isError, isSuccess, error, refetch } = useGetReportIntro(appraisalId);
  // A failed/slow suggestion never blocks the form — it just means no prefill and no reset button.
  const { data: suggestion } = useGetReportIntroSuggested(readOnly ? undefined : appraisalId);
  const saveMutation = useSaveReportIntro();

  const methods = useForm<reportIntroFormType>({
    defaultValues: reportIntroFormDefault,
    resolver: zodResolver(reportIntroForm),
  });

  // Unsaved edits, read from the fields' own dirty flags rather than `isDirty`: a pre-filled
  // template is dirty on purpose (nothing is saved until Save), and this is what keeps the
  // "complete" chip from looking like a saved page.
  const hasUnsaved = !readOnly && Object.values(methods.formState.dirtyFields).some(Boolean);
  const { blocker } = useUnsavedChangesWarning(hasUnsaved, {
    // The Documents page switches its tabs through ?tab=: that is not leaving the page.
    pathnameOnly: true,
  });

  // Seed the form once the intro loads (nothing saved → null fields).
  const prefilled = useRef(false);
  useEffect(() => {
    if (!isLoading) {
      prefilled.current = false; // the reset put saved nulls back, so the template may apply again
      methods.reset({
        assignment: data?.assignment ?? null,
        valuationPurpose: data?.valuationPurpose ?? null,
        propertyCharacteristics: data?.propertyCharacteristics ?? null,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, isLoading]);

  // Prefill never-saved (null) 1.1/1.2 from the template, once per mount, marked dirty so the user
  // must press Save. Saved values (even '') are never touched; read-only viewers see only what was
  // saved. Declared after the reset effect so it runs on top of the saved baseline.
  useEffect(() => {
    if (prefilled.current || readOnly || !isSuccess || !suggestion) return;
    prefilled.current = true;
    TEMPLATE_FIELDS.forEach(name => {
      const text = suggestion[name];
      // Only a field that is still null and untouched — a late suggestion never overwrites typing.
      const untouched = !methods.getFieldState(name).isDirty && !methods.getValues(name);
      if ((data?.[name] ?? null) === null && untouched && text != null) {
        methods.setValue(name, text, { shouldDirty: true });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, isSuccess, suggestion, readOnly]);

  // Field labels are translated here rather than baked into reportIntroFields —
  // buildFormSchema doesn't use `label` for validation, so the static config array only needs
  // placeholder labels; FormFields renders these translated ones.
  const fields = useMemo(
    () =>
      reportIntroFields.map(field => ({
        ...field,
        label: t(LABEL_KEYS[field.name as keyof typeof LABEL_KEYS]),
      })),
    [t],
  );

  const onSubmit: SubmitHandler<reportIntroFormType> = values => {
    if (!appraisalId) return;
    saveMutation.mutate(
      {
        appraisalId,
        assignment: values.assignment,
        valuationPurpose: values.valuationPurpose,
        propertyCharacteristics: values.propertyCharacteristics,
      },
      {
        onSuccess: () => {
          // What was saved is the new baseline, so the form is clean at once (the refetch that
          // follows resets it to the same values).
          methods.reset(values);
          toast.success(t('reportIntro.saved'));
        },
        onError: () => toast.error(t('reportIntro.saveFailed')),
      },
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-40">
        <Icon
          name="spinner"
          style="solid"
          className="w-6 h-6 animate-spin text-(--palette-primary-text)"
        />
      </div>
    );
  }

  if (isError) {
    return (
      <DataErrorState
        variant="inline"
        title={t('reportIntro.loadFailed')}
        message={(error as Error)?.message}
        onRetry={refetch}
      />
    );
  }

  return (
    <FormProvider methods={methods} schema={reportIntroForm} fields={fields}>
      <form onSubmit={methods.handleSubmit(onSubmit)} className="flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-(--palette-ink)">
              {t('reportIntro.title')}
            </h3>
            <p className="text-xs text-(--palette-gray-500) mt-0.5">{t('reportIntro.subtitle')}</p>
          </div>
          {!readOnly && (
            <div className="flex items-center gap-3">
              {/* One line: the tab sits in a narrow column, where the badge would otherwise wrap in two. */}
              <div className="shrink-0 whitespace-nowrap">
                <ActionBar.UnsavedIndicator show={hasUnsaved} />
              </div>
              <Button type="submit" size="sm" disabled={saveMutation.isPending}>
                <Icon
                  name={saveMutation.isPending ? 'spinner' : 'floppy-disk'}
                  style="solid"
                  className={`w-3.5 h-3.5 mr-1.5 ${saveMutation.isPending ? 'animate-spin' : ''}`}
                />
                {t('reportIntro.save')}
              </Button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-12 gap-4">
          {fields.map(field => {
            const templateName = TEMPLATE_FIELDS.find(n => n === field.name); // narrows without a cast
            const text = templateName ? suggestion?.[templateName] : null;
            return (
              <div key={field.name} className="col-span-12 relative grid grid-cols-12 gap-4">
                {!readOnly && templateName && text != null && (
                  // Pinned to the label row (top-right); the label itself is drawn by FormFields. An
                  // action in the primary colour, no box.
                  <TextActionButton
                    icon="rotate-left"
                    className="absolute right-0 top-0"
                    onClick={() =>
                      methods.setValue(templateName, text, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                  >
                    {t('reportIntro.resetToTemplate')}
                  </TextActionButton>
                )}
                <FormFields fields={[field]} disabled={readOnly} showCharCount />
              </div>
            );
          })}
        </div>
      </form>
      <UnsavedChangesDialog blocker={blocker} />
    </FormProvider>
  );
};

export default ReportIntroTab;
