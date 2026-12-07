import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { WQSDto, type WQSFormType } from '../schemas/wqsForm';
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { mapWQSFormToSubmitSchema } from '../domain/mapWQSFormToSubmitSchema';
import { fmt } from '../domain/formatters';
import { useSaveComparativeAnalysis, useResetMethod } from '../api';
import { WQSForm } from './WQSForm';
import type {
  CalculationType,
  ComparativeFactorType,
  FactorDataType,
  FactorScoreType,
  LinkedComparableType,
  MarketComparableDetailType,
  TemplateDetailType,
} from '../schemas';
import type { TemplateDtoType } from '@/shared/schemas/v1';
import ConfirmDialog from '@/shared/components/ConfirmDialog';
import { syncWQSFormSurveys } from '@features/pricingAnalysis/adapters/syncWQSFormSurveys.ts';
import { initializeWQSForm } from '@features/pricingAnalysis/adapters/initializeWQSForm.ts';
import { restoreWQSFromSavedData } from '@features/pricingAnalysis/adapters/restoreWQSFromSavedData.ts';
import { useLinkedComparables } from '@features/pricingAnalysis/hooks/useLinkedComparables';
import { useGetComparativeAnalysisTemplateById } from '@features/templateManagement/api/comparativeTemplate';
import { adaptTemplateFromApi } from '@features/pricingAnalysis/adapters/adaptTemplateFromApi';
import { FormProvider } from '@/shared/components/form/FormProvider';
import MissingFieldsChip from '@/shared/components/form/missing/MissingFieldsChip';
import { useTemplateMissingFields } from '../hooks/useTemplateMissingFields';
import { Button, Icon } from '@/shared/components';
import { usePageReadOnly } from '@/shared/contexts/PageReadOnlyContext';
import { MethodTopBarPortal } from './MethodTopBarPortal';
import { TemplatePopover } from './TemplatePopover';
import { wqsFieldPath } from '../adapters/wqsFieldPath';
import { buildGroupSubject } from '../domain/buildGroupSubject';

interface WQSPanelProps {
  activeMethod?: {
    pricingAnalysisId?: string;
    approachId?: string;
    approachType?: string;
    methodId?: string;
    methodType?: string;
  };
  properties: Record<string, unknown>[] | undefined;
  manualSubject?: boolean;
  marketSurveys: MarketComparableDetailType[];
  allFactors: FactorDataType[] | undefined;
  templateList: TemplateDtoType[] | undefined;
  linkedComparables: LinkedComparableType[] | undefined;
  savedComparativeFactors?: ComparativeFactorType[];
  savedFactorScores?: FactorScoreType[];
  savedCalculations?: CalculationType[];
  savedComparativeAnalysisTemplateId?: string | null;
  savedFinalValueAdjusted?: number | null;
  savedLandValue?: number | null;
  savedBuildingCost?: number | null;
  savedAppraisalPrice?: number | null;
  savedHasBuildingCost?: boolean | null;
  savedIncludeLandArea?: boolean | null;
  onCalculationSave: (payload: {
    approachType: string;
    methodType: string;
    appraisalValue: number;
  }) => void;
  onCalculationMethodDirty: (check: boolean) => void;
  onCancelCalculationMethod: () => void;
}

export function WQSPanel({
  activeMethod,
  properties,
  marketSurveys,
  allFactors,
  templateList,
  linkedComparables,
  savedComparativeFactors,
  savedFactorScores,
  savedCalculations,
  savedComparativeAnalysisTemplateId,
  savedFinalValueAdjusted,
  savedLandValue,
  savedBuildingCost,
  savedAppraisalPrice,
  savedHasBuildingCost,
  savedIncludeLandArea,
  manualSubject,
  onCalculationSave,
  onCalculationMethodDirty,
  onCancelCalculationMethod,
}: WQSPanelProps) {
  const { t } = useTranslation('pricingAnalysis');
  const missingFields = useTemplateMissingFields();
  const { methodId, methodType } = activeMethod ?? {};
  const isCostApproach = methodType === 'WQS_COST';
  const property = useMemo(
    () => buildGroupSubject(properties, isCostApproach),
    [properties, isCostApproach],
  );
  const buildingCost =
    properties?.filter(p => p.propertyType === 'B' || p.propertyType === 'LSB') ?? [];

  const methods = useForm<WQSFormType>({
    mode: 'onSubmit',
    resolver: zodResolver(WQSDto),
  });

  const {
    control,
    handleSubmit,
    getValues,
    reset,
    setValue,
    formState: { isDirty },
    trigger,
  } = methods;

  const isReadOnly = usePageReadOnly();
  // Stable id so the top-bar Save button (portaled outside this <form> via
  // MethodTopBarPortal) still submits it natively — a portal preserves React context
  // but not DOM form association, so `form={formId}` on the button stands in for that.
  const formId = 'wqs-panel-form';
  const indicatedValue = useWatch({ control, name: wqsFieldPath.finalValueAppraisalPrice() });

  /** Linked comparables — syncs with server on select/deselect */
  const { comparativeSurveys, syncSelection } = useLinkedComparables({
    pricingAnalysisId: activeMethod?.pricingAnalysisId,
    methodId: methodId,
    marketSurveys,
    linkedComparables,
  });
  const handleOnSelectComparativeMarketSurvey = (surveys: MarketComparableDetailType[]) => {
    syncSelection(surveys);
  };

  const [collateralType, setCollateralType] = useState<string>('');
  const [selectedTemplateCode, setSelectedTemplateCode] = useState<string>('');
  const [pricingTemplate, setPricingTemplate] = useState<TemplateDetailType | undefined>(undefined);
  const [isGenerated, setIsGenerated] = useState<boolean>(false);

  // Look up template id from the list by code, then fetch detail
  const selectedTemplateId = (templateList ?? []).find(
    t => t.templateCode === selectedTemplateCode,
  )?.id;
  const templateDetailQuery = useGetComparativeAnalysisTemplateById(selectedTemplateId);

  // Human label for the chip — "LB · WQS Land & Building" instead of the raw
  // templateCode. Reads templateList directly rather than `pricingTemplate` because
  // the latter only resolves after Generate/restore; the code (and therefore this
  // label) is already known the moment the appraiser picks one from the dropdown.
  const selectedTemplateName = (templateList ?? []).find(
    t => t.templateCode === selectedTemplateCode,
  )?.templateName;
  const selectedTemplateLabel = selectedTemplateCode
    ? [collateralType, selectedTemplateName ?? selectedTemplateCode].filter(Boolean).join(' · ')
    : '';

  const [isShowResetDialog, setIsShowResetDialog] = useState<boolean>(false);

  const saveMutation = useSaveComparativeAnalysis();
  const resetMutation = useResetMethod();

  /** Form handler — skips full Zod validation so we can save factors/scores independently */
  const handleOnSubmit = async () => {
    if (!activeMethod?.pricingAnalysisId || !methodId) {
      toast.error(t('toasts.missingIds'));
      return;
    }

    const value = getValues();

    try {
      const landValue = ((value.WQSFinalValue as any)?.landValue as number | undefined) ?? null;

      const request = mapWQSFormToSubmitSchema({
        WQSForm: value,
        comparativeAnalysisTemplateId: selectedTemplateId,
      });

      await saveMutation.mutateAsync({
        id: activeMethod.pricingAnalysisId,
        methodId,
        request,
      });
      if (landValue && activeMethod?.approachType && activeMethod?.methodType) {
        onCalculationSave({
          approachType: activeMethod.approachType,
          methodType: activeMethod.methodType,
          appraisalValue: landValue,
        });
      }
      toast.success(t('toasts.saved'));
      reset(value);
    } catch {
      toast.error(t('toasts.failedSave'));
    }
  };

  /** template selection handler */
  const handleOnGenerate = async () => {
    if (!selectedTemplateId || !collateralType) {
      trigger('pricingTemplateCode');
      trigger('collateralType');
      return;
    }

    setIsGenerated(false);

    let template: TemplateDetailType | undefined;
    // Ensure template detail is fetched before initializing
    let templateData = templateDetailQuery.data;
    if (!templateData && selectedTemplateId) {
      const result = await templateDetailQuery.refetch();
      templateData = result.data;
    }
    if (templateData && allFactors) {
      template = adaptTemplateFromApi(templateData, allFactors);
    }
    setPricingTemplate(template);

    // single source of truth: init now (use existing linked comparables)
    initializeWQSForm({
      collateralType,
      methodId: methodId!,
      methodType: methodType!,
      comparativeSurveys,
      property: property,
      template,
      allFactors,
      reset,
    });

    setValue('generatedAt', new Date().toISOString(), { shouldDirty: true });
    setIsGenerated(true);
  };

  const handleOnSelectCollateralType = (collateralType: string) => {
    setCollateralType(collateralType);
    setSelectedTemplateCode('');
    setValue('pricingTemplateCode', null, { shouldDirty: true });
  };

  const handleOnSelectTemplate = (templateCode: string) => {
    setSelectedTemplateCode(templateCode);
  };

  /** reset handler */
  const handleOnReset = () => setIsShowResetDialog(true);
  const handleOnConfirmReset = async () => {
    setIsShowResetDialog(false);
    if (!activeMethod?.pricingAnalysisId || !methodId) return;
    try {
      await resetMutation.mutateAsync({
        pricingAnalysisId: activeMethod.pricingAnalysisId,
        methodId,
      });
      setIsGenerated(false);
      setPricingTemplate(undefined);
      reset();
      toast.success(t('toasts.resetSuccess'));
    } catch {
      toast.error(t('toasts.failedReset'));
    }
  };

  // Auto-show table when linked comparables already exist from the API
  useEffect(() => {
    if (isGenerated || comparativeSurveys.length === 0) return;
    // A saved reference (e.g. IncomeLandRef opened from the group References section)
    // has no live subject `property` — but it DOES have saved data to restore. Only
    // require a property for a fresh, manual-less generate; never block a restore.
    const hasSavedData = !!(savedComparativeFactors && savedComparativeFactors.length > 0);
    if (!methodId || !methodType || (!manualSubject && !property && !hasSavedData)) return;

    // Restore from saved data if available
    if (savedComparativeFactors && savedComparativeFactors.length > 0) {
      restoreWQSFromSavedData({
        methodId,
        property: property ?? {},
        comparativeSurveys,
        allFactors,
        linkedComparables,
        savedComparativeFactors,
        savedFactorScores: savedFactorScores ?? [],
        savedCalculations,
        reset,
      });
      // Restore landValue (only meaningful when hasBuildingCost; for cases 1/2 the user's
      // rounded value is bound to appraisalPrice, restored separately below).
      if (savedLandValue != null && savedLandValue !== 0) {
        setValue('WQSFinalValue.landValue' as any, savedLandValue, { shouldDirty: true });
      }
      // Restore user-overridden final value adjusted so derive rules don't reseed it
      if (savedFinalValueAdjusted != null && savedFinalValueAdjusted !== 0) {
        setValue('WQSFinalValue.finalValueAdjusted' as any, savedFinalValueAdjusted, {
          shouldDirty: true,
        });
      }
      // Restore building cost fields
      if (savedBuildingCost != null && savedBuildingCost !== 0) {
        setValue('WQSFinalValue.buildingValue' as any, savedBuildingCost, { shouldDirty: true });
      }
      if (savedAppraisalPrice != null && savedAppraisalPrice !== 0) {
        setValue('WQSFinalValue.appraisalPrice' as any, savedAppraisalPrice, { shouldDirty: true });
      }
      // Restore toggles
      if (savedHasBuildingCost != null) {
        setValue('WQSFinalValue.hasBuildingValue' as any, savedHasBuildingCost, {
          shouldDirty: false,
        });
      }
      if (savedIncludeLandArea != null) {
        setValue('WQSFinalValue.includeLandArea' as any, savedIncludeLandArea, {
          shouldDirty: false,
        });
      }
      // Restore template selection from saved data
      if (savedComparativeAnalysisTemplateId) {
        const savedTemplate = (templateList ?? []).find(
          t => t.id === savedComparativeAnalysisTemplateId,
        );
        if (savedTemplate) {
          if (savedTemplate.propertyType) {
            setCollateralType(savedTemplate.propertyType);
            setValue('collateralType', savedTemplate.propertyType);
          }
          if (savedTemplate.templateCode) {
            setSelectedTemplateCode(savedTemplate.templateCode);
            setValue('pricingTemplateCode', savedTemplate.templateCode);
          }
        }
      }
      setIsGenerated(true);
      return;
    }

    initializeWQSForm({
      collateralType: '',
      methodId,
      methodType,
      comparativeSurveys,
      property: property,
      template: undefined,
      allFactors,
      reset,
    });
    setIsGenerated(true);
  }, [
    comparativeSurveys,
    isGenerated,
    methodId,
    methodType,
    property,
    reset,
    savedComparativeFactors,
    savedFactorScores,
  ]);

  // Restore pricingTemplate when template detail query resolves (e.g. after restore from saved data)
  useEffect(() => {
    if (pricingTemplate) return;
    if (!isGenerated) return;
    if (!templateDetailQuery.data || !allFactors) return;
    const template = adaptTemplateFromApi(templateDetailQuery.data, allFactors);
    setPricingTemplate(template);
  }, [templateDetailQuery.data, allFactors, isGenerated, pricingTemplate]);

  // Re-init form when comparative surveys change (e.g. user selects/deselects from modal)
  useEffect(() => {
    if (!isGenerated) return;
    if (!methodId || !methodType || (!manualSubject && !property)) return;

    // Only re-init when the set of surveys actually changed
    const formSurveyIds = (getValues('comparativeSurveys') ?? [])
      .map((s: { marketId?: string }) => s.marketId)
      .sort()
      .join(',');
    const currentSurveyIds = comparativeSurveys
      .map(s => s.id)
      .sort()
      .join(',');
    if (formSurveyIds === currentSurveyIds) return;

    syncWQSFormSurveys({
      collateralType: collateralType,
      methodId: methodId,
      methodType: methodType,
      comparativeSurveys: comparativeSurveys,
      property: property ?? {},
      template: pricingTemplate,
      reset: reset,
      getValues: getValues,
    });
  }, [
    comparativeSurveys,
    comparativeSurveys.length,
    getValues,
    methodId,
    methodType,
    property,
    setValue,
  ]);

  const isLoading = !isGenerated || (!manualSubject && !property) || !marketSurveys || !allFactors;

  // Warn user about unsaved changes before leaving
  useEffect(() => {
    onCalculationMethodDirty(isDirty);
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, onCalculationMethodDirty]);

  return (
    <FormProvider methods={methods} schema={WQSDto} fields={missingFields}>
      <MethodTopBarPortal slot="chip">
        {/* Template chip — replaces the old PricingAnalysisTemplateSelector card; same
            fields/handlers, now a popover anchored to the top bar beside the method name. */}
        <TemplatePopover
          valueLabel={selectedTemplateLabel}
          onSelectCollateralType={handleOnSelectCollateralType}
          templateOptions={(templateList ?? [])
            .filter(t => t.propertyType === collateralType)
            .map(t => ({ value: t.templateCode, label: t.templateName }))}
          onSelectTemplate={handleOnSelectTemplate}
          onGenerate={handleOnGenerate}
          isReadOnly={isReadOnly}
        />
      </MethodTopBarPortal>
      <MethodTopBarPortal>
        {!isLoading && (
          <>
            <div className="flex flex-col items-end leading-tight shrink-0 px-1">
              {/* Top-bar label only — WQS-specific per the mock ("มูลค่าตามวิธีนี้
                  (ปัดเศษ)"), distinct from the shared finalValue.indicatedValue label
                  still used by the summary tab's own row and by every other method's
                  top bar. */}
              <span className="text-[10.5px] text-(--palette-gray-400)">
                {t('wqs.topBarValueLabel')}
              </span>
              {/* `fmt()` — 2 decimals, same as every other method's top bar (SAG, DC, BC, MC,
                  LH, PR, DCF all call it here).

                  This used to be `Math.round(...)`, following the mock's rounded top-bar
                  figure. It was the only rounded value display in the feature, and it lied
                  about the field a tab away: an Indicated Value of 3,000,000.50 was shown up
                  here as 3,000,001, so the bar and the editable box disagreed about the
                  method's own value with nothing to explain the gap. The user asked for the
                  decimals ("ฟิลด์นี้ควรแสดงทศนิยมได้") — their instruction outranks the mock,
                  and it also puts WQS back in step with its siblings rather than making it the
                  exception. The ฿ suffix stays: that part is still WQS-only and nobody asked
                  for it to change. */}
              <span className="text-[15px] font-semibold text-(--palette-primary-text) tabular-nums">
                {fmt(Number(indicatedValue) || 0)} ฿
              </span>
            </div>
            {!isReadOnly && (
              <>
                <span className="w-px h-5 bg-(--palette-line) shrink-0" />
                <Button
                  variant="ghost"
                  type="button"
                  onClick={onCancelCalculationMethod}
                  disabled={saveMutation.isPending}
                  className="h-[28px]! px-[12px]! py-0! text-sm! rounded-[7px]!"
                >
                  {t('footer.cancel')}
                </Button>
                {!!savedComparativeFactors?.length && (
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={handleOnReset}
                    disabled={saveMutation.isPending}
                    title={t('footer.reset')}
                    aria-label={t('footer.reset')}
                    className="h-[28px]! w-[28px]! px-0! py-0! rounded-[7px]! text-red-500 hover:text-(--palette-danger) shrink-0"
                  >
                    <Icon name="arrow-rotate-left" style="solid" className="size-[13px]" />
                  </Button>
                )}
                <MissingFieldsChip placement="down" />
                <Button
                  type="submit"
                  form={formId}
                  isLoading={saveMutation.isPending}
                  disabled={saveMutation.isPending}
                  className="h-[28px]! px-[12px]! py-0! text-sm! rounded-[7px]!"
                >
                  {!saveMutation.isPending && (
                    <Icon style="solid" name="check" className="size-[13px] mr-[6px]" />
                  )}
                  {t('footer.save')}
                </Button>
              </>
            )}
          </>
        )}
      </MethodTopBarPortal>
      <form
        id={formId}
        onSubmit={e => {
          e.preventDefault();
          handleSubmit(handleOnSubmit)(e);
        }}
        className="flex flex-col h-full gap-4"
      >
        {!isLoading && (
          <div className="flex-1 min-h-0 overflow-auto">
            <WQSForm
              {...methods}
              property={property ?? {}}
              buildingCost={buildingCost}
              isCostApproach={isCostApproach}
              marketSurveys={marketSurveys}
              comparativeMarketSurveys={comparativeSurveys}
              template={pricingTemplate}
              allFactors={allFactors}
              onSelectComparativeMarketSurvey={handleOnSelectComparativeMarketSurvey}
              manualSubject={manualSubject}
            />
          </div>
        )}
        <ConfirmDialog
          isOpen={isShowResetDialog}
          onClose={() => setIsShowResetDialog(false)}
          onConfirm={handleOnConfirmReset}
          message={t('confirm.resetMethod')}
        />
      </form>
    </FormProvider>
  );
}
