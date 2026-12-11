import { roundAwayFromZero } from '@/shared/utils/decimalRounding';
import { qualitativeDefaultPercent } from '@features/pricingAnalysis/domain/qualitativeDefault.ts';
import {
  calcAdjustedValue,
  calcAdjustedValueFromSellingPrice,
  calcAdjustValueFromSellingPrice,
  calcDiff,
  calcFinalValueRoundedValue,
  calcIncreaseDecrease,
  calcSum,
  calcTotalAdjustValue,
  calcTotalSecondRevision,
  calcWeightedAdjustValue,
  round2,
  toFiniteNumber,
} from '@features/pricingAnalysis/domain/calculateSaleAdjustmentGrid.ts';
import { shouldAutoDefault } from '@features/pricingAnalysis/domain/shouldAutoDefault.ts';
import type { DerivedFieldRule } from '@features/pricingAnalysis/adapters/useDerivedFieldArray.tsx';
import { saleGridFieldPath } from '@/features/pricingAnalysis/adapters/saleAdjustmentGridFieldPath';
import type { FactorDataType, MarketComparableDetailType } from '@features/pricingAnalysis/schemas';
import { readFactorValue } from '@features/pricingAnalysis/domain/readFactorValue';
import type { SaleAdjustmentGridAdjustmentFactor } from '../types/saleAdjustmentGrid';
import type { SaleAdjustmentGridQualitative } from '../types/saleAdjustmentGrid';

export function buildSaleGridCalculationDerivedRules(args: {
  surveys: MarketComparableDetailType[];
  property: Record<string, any>;
  allFactors: FactorDataType[];
}): DerivedFieldRule[] {
  /** Calculation section */
  const { surveys = [] } = args;
  const {
    adjustmentFactors: adjustmentFactorsPath,
    calculation: calculationPath,
    calculationAdjustedValue: calculationAdjustedValuePath,
    calculationTotalAdjustValue: calculationTotalAdjustValuePath,
    calculationOfferingPriceAdjustmentPct: calculationOfferingPriceAdjustmentPctPath,
    calculationOfferingPriceAdjustmentAmt: calculationOfferingPriceAdjustmentAmtPath,
    calculationTotalSecondRevision: calculationTotalSecondRevisionPath,
    calculationAdjustmentYear: calculationAdjustmentYearPath,
    calculationNumberOfYears: calculationNumberOfYearsPath,
    calculationLandAreaDiff: calculationLandAreaDiffPath,
    calculationLandValueIncreaseDecrease: calculationLandValueIncreaseDecreasePath,
    calculationLandPrice: calculationLandPricePath,
    calculationUsableAreaDiff: calculationUsableAreaDiffPath,
    calculationBuildingValueIncreaseDecrease: calculationBuildingValueIncreaseDecreasePath,
    calculationSumFactorPct: calculationSumFactorPctPath,
    calculationSumFactorAmt: calculationSumFactorAmtPath,
    calculationTotalAdjustedSellingPrice: calculationTotalAdjustedSellingPricePath,
    calculationWeight: calculationWeightPath,
    calculationWeightAdjustValue: calculationWeightAdjustValuePath,
    calculationUsableAreaPrice: calculationUsableAreaPricePath,
    landArea: landAreaPath,
    usableArea: usableAreaPath,
  } = saleGridFieldPath;

  const rules: DerivedFieldRule[] = surveys
    .map((survey: MarketComparableDetailType, columnIndex: number): DerivedFieldRule[] => {
      return [
        {
          targetPath: calculationAdjustedValuePath({ column: columnIndex }),
          deps: [
            calculationOfferingPriceAdjustmentPctPath({ column: columnIndex }),
            calculationOfferingPriceAdjustmentAmtPath({ column: columnIndex }),
            calculationAdjustmentYearPath({ column: columnIndex }),
          ],
          compute: ({ getValues }) => {
            const offeringPriceValue = survey.offerPrice;
            if (offeringPriceValue) {
              const offeringPriceAdjustmentPct =
                getValues(calculationOfferingPriceAdjustmentPctPath({ column: columnIndex })) ?? 0;
              const offeringPriceAdjustmentAmt =
                getValues(calculationOfferingPriceAdjustmentAmtPath({ column: columnIndex })) ?? 0;
              return calcAdjustedValue(
                offeringPriceValue,
                offeringPriceAdjustmentPct,
                offeringPriceAdjustmentAmt,
              );
            }
            const sellingPriceValue = survey.salePrice;
            if (sellingPriceValue) {
              const numberOfYears =
                getValues(calculationNumberOfYearsPath({ column: columnIndex })) ?? 0;
              const sellingPriceAdjustmentYearPct =
                getValues(calculationAdjustmentYearPath({ column: columnIndex })) ?? 0;
              return calcAdjustedValueFromSellingPrice(
                sellingPriceValue,
                numberOfYears,
                sellingPriceAdjustmentYearPct,
              );
            }
            return 0;
          },
        },
        {
          targetPath: calculationTotalAdjustedSellingPricePath({ column: columnIndex }),
          deps: [
            calculationNumberOfYearsPath({ column: columnIndex }),
            calculationAdjustmentYearPath({ column: columnIndex }),
          ],
          compute: ({ getValues }) => {
            const numberOfYears =
              getValues(calculationNumberOfYearsPath({ column: columnIndex })) ?? 0;
            const adjustPercent =
              getValues(calculationAdjustmentYearPath({ column: columnIndex })) ?? 0;
            return calcAdjustValueFromSellingPrice(numberOfYears, adjustPercent);
          },
        },
        {
          targetPath: calculationLandAreaDiffPath({ column: columnIndex }),
          deps: [],
          compute: ({ getValues }) => {
            const propertyLandArea = getValues(landAreaPath()) ?? 0;
            const findSurveyLandArea = (survey.factorData ?? []).find(f => f.factorCode === '02');
            const surveyLandArea = findSurveyLandArea
              ? readFactorValue({
                  dataType: findSurveyLandArea.dataType,
                  fieldDecimal: findSurveyLandArea.fieldDecimal,
                  value: findSurveyLandArea.value,
                })
              : 0;
            const landDiff = calcDiff(propertyLandArea, surveyLandArea);
            return landDiff;
          },
        },
        {
          targetPath: calculationLandValueIncreaseDecreasePath({ column: columnIndex }),
          deps: [calculationLandPricePath()],
          compute: ({ getValues }) => {
            const landPrice = getValues(calculationLandPricePath()) ?? 0;
            const landDiff = getValues(calculationLandAreaDiffPath({ column: columnIndex })) ?? 0;
            const landValueIncreaseDecrease = calcIncreaseDecrease(landPrice, landDiff);
            return landValueIncreaseDecrease;
          },
        },
        {
          targetPath: calculationUsableAreaDiffPath({ column: columnIndex }),
          deps: [],
          compute: ({ getValues }) => {
            const propertyUsableArea = getValues(usableAreaPath()) ?? 0;
            const findSurveyUsableArea = survey.factorData?.find(f => f.factorCode === '14');
            const surveyUsableArea = findSurveyUsableArea
              ? readFactorValue({
                  dataType: findSurveyUsableArea.dataType,
                  fieldDecimal: findSurveyUsableArea.fieldDecimal,
                  value: findSurveyUsableArea.value,
                })
              : 0;
            const usableAreaDiff = calcDiff(propertyUsableArea, surveyUsableArea);

            return usableAreaDiff;
          },
        },
        {
          targetPath: calculationBuildingValueIncreaseDecreasePath({ column: columnIndex }),
          deps: [calculationUsableAreaPricePath()],
          compute: ({ getValues }) => {
            const usableAreaPrice = getValues(calculationUsableAreaPricePath()) ?? 0;
            const usableAreaDiff =
              getValues(calculationUsableAreaDiffPath({ column: columnIndex })) ?? 0;
            const buildingValueIncreaseDecrease = calcIncreaseDecrease(
              usableAreaPrice,
              usableAreaDiff,
            );
            return buildingValueIncreaseDecrease;
          },
        },
        {
          targetPath: calculationTotalSecondRevisionPath({ column: columnIndex }),
          deps: [
            calculationBuildingValueIncreaseDecreasePath({ column: columnIndex }),
            calculationLandValueIncreaseDecreasePath({ column: columnIndex }),
            calculationAdjustedValuePath({ column: columnIndex }),
          ],
          compute: ({ getValues }) => {
            const adjustedValue =
              getValues(calculationAdjustedValuePath({ column: columnIndex })) ?? 0;
            const buildingValueIncreaseDecrease =
              getValues(calculationBuildingValueIncreaseDecreasePath({ column: columnIndex })) ?? 0;
            const landValueIncreaseDecrease =
              getValues(calculationLandValueIncreaseDecreasePath({ column: columnIndex })) ?? 0;
            const totalSecondRevision = calcTotalSecondRevision(
              adjustedValue,
              buildingValueIncreaseDecrease,
              landValueIncreaseDecrease,
            );
            return totalSecondRevision;
          },
        },
        {
          targetPath: calculationSumFactorPctPath({ column: columnIndex }),
          deps: [adjustmentFactorsPath()],
          compute: ({ getValues }) => {
            const saleAdjustmentGridAdjustmentFactors =
              getValues(adjustmentFactorsPath())?.map(
                (factor: SaleAdjustmentGridAdjustmentFactor) =>
                  factor.surveys?.[columnIndex]?.adjustPercent ?? 0,
              ) ?? [];
            const totalDiffPct = calcSum(saleAdjustmentGridAdjustmentFactors);

            return Number.isFinite(totalDiffPct) ? roundAwayFromZero(totalDiffPct, 0.01) : 0;
          },
        },
        {
          targetPath: calculationSumFactorAmtPath({ column: columnIndex }),
          deps: [adjustmentFactorsPath()],
          compute: ({ getValues }) => {
            const saleAdjustmentGridAdjustmentFactors =
              getValues(adjustmentFactorsPath())?.map(
                (factor: SaleAdjustmentGridAdjustmentFactor) =>
                  factor.surveys?.[columnIndex]?.adjustAmount ?? 0,
              ) ?? [];
            const totalDiffAmt = calcSum(saleAdjustmentGridAdjustmentFactors);
            return totalDiffAmt;
          },
        },
        {
          targetPath: calculationTotalAdjustValuePath({ column: columnIndex }),
          deps: [adjustmentFactorsPath(), calculationPath({ column: columnIndex })],
          compute: ({ getValues }) => {
            const totalDiffAmt =
              getValues(calculationSumFactorAmtPath({ column: columnIndex })) ?? 0;
            const totalSecondRevision =
              getValues(calculationTotalSecondRevisionPath({ column: columnIndex })) ?? 0;
            const totalAdjustValue = calcTotalAdjustValue(totalSecondRevision, totalDiffAmt);
            return totalAdjustValue;
          },
        },
        {
          targetPath: calculationWeightPath({ column: columnIndex }),
          deps: [],
          when: ({ getValues, getFieldState, formState }) => {
            const target = calculationWeightPath({ column: columnIndex });
            const weight = getValues(target) ?? 0;
            const { isDirty } = getFieldState(target, formState);
            // Only auto-default when empty/zero and not user-edited, or out of valid range
            if (isDirty) return weight > 1 || weight < 0;
            return !weight || weight > 1 || weight < 0;
          },
          compute: () => {
            const numberOfSurveys = surveys.length ?? 0;
            return 1 / numberOfSurveys;
          },
        },
        {
          targetPath: calculationWeightAdjustValuePath({ column: columnIndex }),
          deps: [
            calculationTotalAdjustValuePath({ column: columnIndex }),
            calculationWeightPath({ column: columnIndex }),
          ],
          compute: ({ getValues }) => {
            const totalAdjustValue =
              getValues(calculationTotalAdjustValuePath({ column: columnIndex })) ?? 0;
            const weight = getValues(calculationWeightPath({ column: columnIndex })) ?? 0;
            const weightedAdjustValue = calcWeightedAdjustValue(totalAdjustValue, weight);
            return weightedAdjustValue;
          },
        },
      ];
    })
    .flat();
  return rules;
}

export function buildSaleGridAdjustmentFactorDefaultPercentRules(args: {
  surveys: MarketComparableDetailType[];
  qualitativeRows: SaleAdjustmentGridQualitative[];
}): DerivedFieldRule[] {
  const { surveys = [], qualitativeRows = [] } = args;

  const {
    qualitativeLevel: qualitativeLevelPath,
    adjustmentFactorAdjustPercent: adjustmentFactorAdjustPercentPath,
  } = saleGridFieldPath;

  return qualitativeRows
    .map((_, rowIndex: number) =>
      surveys.map((_, columnIndex: number): DerivedFieldRule => {
        const target = adjustmentFactorAdjustPercentPath({ row: rowIndex, column: columnIndex });
        return {
          targetPath: target,
          deps: [qualitativeLevelPath({ row: rowIndex, column: columnIndex })],
          when: ({ getValues }) => {
            const curr = getValues(target);
            // Only auto-default when empty — preserve restored/user-edited values
            return curr == null || curr === '';
          },
          compute: ({ getValues }) => {
            const level =
              getValues(qualitativeLevelPath({ row: rowIndex, column: columnIndex })) ?? null;
            return qualitativeDefaultPercent(level) ?? null;
          },
        };
      }),
    )
    .flat(2);
}

export function buildSaleGridAdjustmentFactorAmountRules(args: {
  surveys: MarketComparableDetailType[];
  qualitativeRows: SaleAdjustmentGridQualitative[];
}): DerivedFieldRule[] {
  const { surveys = [], qualitativeRows = [] } = args;

  const {
    adjustmentFactorAdjustAmount: adjustmentFactorAdjustAmountPath,
    adjustmentFactorAdjustPercent: adjustmentFactorAdjustPercentPath,
    calculationTotalSecondRevision: calculationTotalSecondRevisionPath,
  } = saleGridFieldPath;

  return qualitativeRows
    .map((_, rowIndex) =>
      surveys.map(
        (_, columnIndex): DerivedFieldRule => ({
          targetPath: adjustmentFactorAdjustAmountPath({ row: rowIndex, column: columnIndex }),
          deps: [
            adjustmentFactorAdjustPercentPath({ row: rowIndex, column: columnIndex }),
            calculationTotalSecondRevisionPath({ column: columnIndex }),
          ],
          compute: ({ getValues }) => {
            const totalSecondRevision =
              getValues(calculationTotalSecondRevisionPath({ column: columnIndex })) ?? 0;
            const adjustPercent =
              getValues(
                adjustmentFactorAdjustPercentPath({ row: rowIndex, column: columnIndex }),
              ) ?? 0;

            const adjustAmount = (totalSecondRevision * adjustPercent) / 100;
            return Number.isFinite(adjustAmount) ? roundAwayFromZero(adjustAmount, 0.01) : 0;
          },
        }),
      ),
    )
    .flat();
}

export function buildSaleGridFinalValueRules(arg: {
  surveys: MarketComparableDetailType[];
}): DerivedFieldRule[] {
  const {
    finalValue: finalValuePath,
    finalValueRounded: finalValueRoundedPath,
    calculationWeightAdjustValue: calculationWeightAdjustValuePath,
    calculations: calculationsPath,
  } = saleGridFieldPath;
  const { surveys = [] } = arg;

  const rules: DerivedFieldRule[] = [
    {
      targetPath: finalValuePath(),
      deps: [
        ...surveys.map((_, columnIndex: number) =>
          calculationWeightAdjustValuePath({ column: columnIndex }),
        ),
      ],
      compute: ({ getValues }) => {
        const totalWeightedAdjustValue = surveys.reduce(
          (acc: number, _curr, columnIndex: number) => {
            const weightedAdjustValue =
              getValues(calculationWeightAdjustValuePath({ column: columnIndex })) ?? 0;
            return acc + weightedAdjustValue;
          },
          0,
        );
        return round2(toFiniteNumber(totalWeightedAdjustValue));
      },
    },
    {
      targetPath: finalValueRoundedPath(),
      deps: [finalValuePath(), calculationsPath()],
      when: ({ getValues, getFieldState, formState }) => {
        const target = finalValueRoundedPath();
        const curr = getValues(target) ?? 0;
        const { isDirty } = getFieldState(target, formState);
        return shouldAutoDefault({ value: curr, isDirty });
      },
      compute: ({ getValues }) => {
        const finalValue = getValues(finalValuePath()) ?? 0;
        const calculations = getValues(calculationsPath()) ?? [];
        const finalValueRounded = calcFinalValueRoundedValue(finalValue, calculations);
        return finalValueRounded;
      },
    },
  ];

  return rules;
}
