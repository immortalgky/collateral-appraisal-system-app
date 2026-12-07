import { enteredBuildingCostValue, enteredBuildingInsurance } from './buildingStoredValues';
import { roundBaht } from './constructionMoney';
import { buildingFinalCostValue } from '@/features/pricingAnalysis/domain/calculation';
import type {
  createCondoPMAFormType,
  createBuildingFormType,
  createCondoFormType,
  createLandAndBuildingFormType,
  createLandFormType,
  createProjectLandFormType,
  createLandAndBuildingPMAFormType,
  createMachineryFormType,
  machinerySummaryFormType,
} from '@/features/appraisal/schemas/form';
import type { MachinerySummaryResponse } from '@/features/appraisal/api/machinerySummary';
import type {
  GetLandPropertyResponseType,
  GetBuildingPropertyResponseType,
  GetCondoPropertyResponseType,
  GetLandAndBuildingPropertyResponseType,
  GetMachineryPropertyResponseType,
  GetLandPMAPropertyResponseType,
  GetCondoPMAPropertyResponseType,
} from '@shared/schemas/v1';
import type { CurrentAssignment } from '@features/appraisal/types/administration';
import { findAddressBySubDistrictCode } from '@/shared/data/thaiAddresses';

/**
 * The Under Construction flag as the form should hold it. An empty flag with an inspection on record
 * (older data) reads as Yes: the server keeps an inspection only while the flag is not No, and
 * reading it as No would hide the tab and delete the inspection on the next save.
 */
function isUnderConstructionFromResponse(response: Record<string, unknown>): boolean {
  const flag = response.isUnderConstruction as boolean | null | undefined;
  return flag ?? !!response.constructionInspection;
}

/**
 * The text of the "Others" limitation chip: the chip is on while it is not null, so a blank text
 * loads as null (chip off, text hidden) and any other text as it is.
 */
const otherLimitationsOrNull = (value: string | null | undefined): string | null =>
  value?.trim() ? value : null;

/** A list from the API; a record saved before the field became a list still holds one code. */
const asList = (value: string | string[] | null | undefined): string[] =>
  Array.isArray(value) ? value : value ? [value] : [];

export const mapLandPropertyResponseToForm = (
  response: GetLandPropertyResponseType,
): createLandFormType => {
  const addressLookup = response.subDistrict
    ? findAddressBySubDistrictCode(response.subDistrict, 'title')
    : undefined;
  const dopaAddressLookup = response.dopaSubDistrict
    ? findAddressBySubDistrictCode(response.dopaSubDistrict, 'dopa')
    : undefined;
  return {
    titles: response.titles ?? [],
    landAreaDeductions: response.landAreaDeductions ?? [],
    propertyName: response.propertyName ?? '',
    latitude: response.latitude ?? null,
    longitude: response.longitude ?? null,
    subDistrict: response.subDistrict ?? '',
    subDistrictName: addressLookup?.subDistrictName ?? '',
    district: response.district ?? '',
    districtName: addressLookup?.districtName ?? '',
    province: response.province ?? '',
    provinceName: addressLookup?.provinceName ?? '',
    landOffice: response.landOffice ?? '',
    dopaSubDistrict: response.dopaSubDistrict ?? '',
    dopaSubDistrictName: dopaAddressLookup?.subDistrictName ?? '',
    dopaDistrict: response.dopaDistrict ?? '',
    dopaDistrictName: dopaAddressLookup?.districtName ?? '',
    dopaProvince: response.dopaProvince ?? '',
    dopaProvinceName: dopaAddressLookup?.provinceName ?? '',
    landDescription: response.landDescription ?? '',
    isOwnerVerifiedLand: response.isOwnerVerified ?? true,
    ownerNameLand: response.ownerName ?? '',
    obligationType: response.obligationType ?? [],
    mortgageDetails: response.mortgageDetails ?? '',
    obligationDetails: response.obligationDetails ?? '',
    isLandLocationVerified: response.isLandLocationVerified ?? false,
    landCheckMethodType: asList(response.landCheckMethodType),
    landCheckMethodTypeOther: response.landCheckMethodTypeOther ?? '',
    landLocationRemark: response.landLocationRemark ?? '',
    street: response.street ?? '',
    soi: response.soi ?? '',
    distanceFromMainRoad: response.distanceFromMainRoad ?? null,
    village: response.village ?? '',
    addressLocation: response.addressLocation ?? '',
    landShapeType: response.landShapeType ?? '',
    landShapeTypeOther: response.landShapeTypeOther ?? '',
    urbanPlanningType: response.urbanPlanningType ?? '',
    urbanPlanningColor: response.urbanPlanningColor ?? '',
    urbanPlanningColorOther: response.urbanPlanningColorOther ?? '',
    landZoneType: response.landZoneType ?? [],
    landZoneTypeOther: response.landZoneTypeOther ?? '',
    environmentType: response.environmentType ?? [],
    environmentTypeOther: response.environmentTypeOther ?? '',
    plotLocationType: response.plotLocationType ?? [],
    plotLocationTypeOther: response.plotLocationTypeOther ?? '',
    landFillType: response.landFillType ?? '',
    landFillTypeOther: response.landFillTypeOther ?? '',
    landFillPercent: response.landFillPercent ?? null,
    soilLevel: response.soilLevel ?? null,
    carriagewayWidth: response.carriagewayWidth ?? null,
    rightOfWayWidth: response.rightOfWayWidth ?? null,
    numberOfLanes: response.numberOfLanes ?? null,
    roadFrontage: response.roadFrontage ?? null,
    numberOfSidesFacingRoad: response.numberOfSidesFacingRoad ?? null,
    roadPassInFrontOfLand: response.roadPassInFrontOfLand ?? '',
    landAccessibilityType: response.landAccessibilityType ?? '',
    landAccessibilityRemark: response.landAccessibilityRemark ?? '',
    roadSurfaceType: response.roadSurfaceType ?? '',
    roadSurfaceTypeOther: response.roadSurfaceTypeOther ?? '',
    publicUtilityType: response.publicUtilityType ?? [],
    publicUtilityTypeOther: response.publicUtilityTypeOther ?? '',
    landUseType: response.landUseType ?? [],
    landUseTypeOther: response.landUseTypeOther ?? '',
    landEntranceExitType: response.landEntranceExitType ?? [],
    landEntranceExitTypeOther: response.landEntranceExitTypeOther ?? '',
    transportationAccessType: response.transportationAccessType ?? [],
    transportationAccessTypeOther: response.transportationAccessTypeOther ?? '',
    propertyAnticipationType: response.propertyAnticipationType ?? '',
    propertyAnticipationTypeOther: response.propertyAnticipationTypeOther ?? '',
    developmentSuitabilityType: response.developmentSuitabilityType ?? '',
    isExpropriated: response.isExpropriated ?? false,
    expropriationRemark: response.expropriationRemark ?? '',
    isInExpropriationLine: response.isInExpropriationLine ?? false,
    expropriationLineRemark: response.expropriationLineRemark ?? '',
    royalDecree: response.royalDecree ?? '',
    isEncroached: response.isEncroached ?? false,
    encroachmentRemark: response.encroachmentRemark ?? '',
    hasElectricity: response.hasElectricity ?? false,
    electricityDistance: response.electricityDistance ?? null,
    isLandlocked: response.isLandlocked ?? false,
    landlockedRemark: response.landlockedRemark ?? '',
    isForestBoundary: response.isForestBoundary ?? false,
    forestBoundaryRemark: response.forestBoundaryRemark ?? '',
    otherLegalLimitations: otherLimitationsOrNull(response.otherLegalLimitations),
    hasFloodProblem: response.hasFloodProblem ?? false,
    floodProblemRemark: response.floodProblemRemark ?? '',
    hasPollutionProblem: response.hasPollutionProblem ?? false,
    pollutionType: response.pollutionType ?? [],
    pollutionTypeOther: response.pollutionTypeOther ?? '',
    pollutionProblemRemark: response.pollutionProblemRemark ?? '',
    hasOtherEnvironmentProblem: response.hasOtherEnvironmentProblem ?? false,
    otherEnvironmentProblemRemark: response.otherEnvironmentProblemRemark ?? '',
    evictionType: response.evictionType ?? [],
    evictionTypeOther: response.evictionTypeOther ?? '',
    evictionRemark: response.evictionRemark ?? '',
    allocationType: response.allocationType ?? '',
    northAdjacentArea: response.northAdjacentArea ?? '',
    northBoundaryLength: response.northBoundaryLength ?? null,
    southAdjacentArea: response.southAdjacentArea ?? '',
    southBoundaryLength: response.southBoundaryLength ?? null,
    eastAdjacentArea: response.eastAdjacentArea ?? '',
    eastBoundaryLength: response.eastBoundaryLength ?? null,
    westAdjacentArea: response.westAdjacentArea ?? '',
    westBoundaryLength: response.westBoundaryLength ?? null,
    pondArea: response.pondArea ?? null,
    pondDepth: response.pondDepth ?? null,
    hasBuilding: response.hasBuilding ?? false,
    hasBuildingOther: response.hasBuildingOther ?? '',
    remark: response.remark ?? '',
  };
};

export const mapProjectLandPropertyResponseToForm = (
  response: GetLandPropertyResponseType,
): createProjectLandFormType => ({
  ...mapLandPropertyResponseToForm(response),
  ownerName: response.ownerName ?? '',
  isOwnerVerified: response.isOwnerVerified ?? true,
  // A project land still stores these with no input for them, so they are carried back as loaded
  // (appraisal lands no longer store encroachmentArea; null stays null rather than becoming '').
  encroachmentArea: (response as { encroachmentArea?: number | null }).encroachmentArea ?? null,
  landOffice: response.landOffice ?? null,
});

export const mapConstructionInspectionResponseToForm = (ci: any) => {
  // The server also fills the Summary* columns of a detail-mode inspection (they hold the computed
  // summary of the rows). The form must not see them: hasConstructionData reads them, and it would
  // lock the method switch of a progressive round for good. Only summary mode owns these fields.
  const summary = ci?.isFullDetail === false ? ci : null;
  return {
    constructionEnterDetail: ci?.isFullDetail ?? true,
    constructionSubItems: (ci?.workDetails ?? []).map((wd: any) => ({
      id: wd.id,
      constructionWorkGroupId: wd.constructionWorkGroupId,
      constructionWorkItemId: wd.constructionWorkItemId,
      workItemName: wd.workItemName,
      displayOrder: wd.displayOrder,
      proportionPct: wd.proportionPct ?? 0,
      previousProgressPct: wd.previousProgressPct ?? 0,
      currentProgressPct: wd.currentProgressPct ?? wd.previousProgressPct ?? 0,
    })),
    constructionSummary: {
      summaryDetail: ci?.summaryDetail ?? '',
      summaryPreviousProgressPct: summary?.summaryPreviousProgressPct ?? 0,
      summaryPreviousValue: summary?.summaryPreviousValue ?? 0,
      summaryCurrentProgressPct:
        summary?.summaryCurrentProgressPct ?? summary?.summaryPreviousProgressPct ?? 0,
      summaryCurrentValue: summary?.summaryCurrentValue ?? 0,
      // Read in both modes (unlike the Summary* columns): the flag says whether the stored value was typed.
      currentValueOverride: ci?.isCurrentValueOverridden ? (ci.summaryCurrentValue ?? null) : null,
      documentId: ci?.documentId ?? null,
      fileName: ci?.fileName ?? null,
      filePath: ci?.filePath ?? null,
      fileExtension: ci?.fileExtension ?? null,
      mimeType: ci?.mimeType ?? null,
      fileSizeBytes: ci?.fileSizeBytes ?? null,
    },
    constructionRemark: ci?.remark ?? '',
  };
};

export const mapBuildingPropertyResponseToForm = (
  response: GetBuildingPropertyResponseType,
): createBuildingFormType => {
  return {
    ownerNameBuilding: response.ownerName ?? '',
    propertyName: response.propertyName ?? '',
    buildingNumber: response.buildingNumber ?? '',
    modelName: response.modelName ?? '',
    builtOnTitleNumber: response.builtOnTitleNumber ?? '',
    isOwnerVerifiedBuilding: response.isOwnerVerified ?? true,
    houseNumber: response.houseNumber ?? '',
    houseNumberStatus: response.houseNumberStatus ?? '',
    buildingConditionType: response.buildingConditionType ?? '',
    buildingConditionTypeOther: response.buildingConditionTypeOther ?? '',
    isUnderConstruction: isUnderConstructionFromResponse(response),
    constructionLicenseNumber: response.constructionLicenseNumber ?? '',
    constructionLicenseExpirationDate: response.constructionLicenseExpirationDate ?? null,
    // Never answered (null) is valued, as the book and a new building's default read it.
    isAppraisable: response.isAppraisable ?? true,
    notAppraisableReason: response.notAppraisableReason ?? '',
    obligationType: response.obligationType ?? [],
    mortgageDetails: response.mortgageDetails ?? '',
    obligationDetails: response.obligationDetails ?? '',
    buildingType: response.buildingType ?? '',
    buildingTypeOther: response.buildingTypeOther ?? '',
    numberOfFloors: response.numberOfFloors ?? null,
    decorationType: response.decorationType ?? '',
    decorationTypeOther: response.decorationTypeOther ?? '',
    isEncroachingOthers: response.isEncroachingOthers ?? false,
    encroachingOthersRemark: response.encroachingOthersRemark ?? '',
    encroachingOthersArea: response.encroachingOthersArea ?? null,
    buildingMaterialType: response.buildingMaterialType ?? '',
    buildingStyleType: response.buildingStyleType ?? '',
    buildingStyleTypeOther: response.buildingStyleTypeOther ?? '',
    isResidential: response.isResidential ?? false,
    buildingAge: response.buildingAge ?? null,
    residentialRemark: response.residentialRemark ?? '',
    constructionStyleRemark: response.constructionStyleRemark ?? '',
    constructionStyleType: response.constructionStyleType ?? '',
    structureType: response.structureType ?? [],
    structureTypeOther: response.structureTypeOther ?? '',
    roofFrameType: response.roofFrameType ?? [],
    roofFrameTypeOther: response.roofFrameTypeOther ?? '',
    roofType: response.roofType ?? [],
    roofTypeOther: response.roofTypeOther ?? '',
    ceilingType: response.ceilingType ?? [],
    ceilingTypeOther: response.ceilingTypeOther ?? '',
    buildingWidth: response.buildingWidth ?? null,
    buildingLength: response.buildingLength ?? null,
    spaceDivision: response.spaceDivision ?? '',
    maintenanceType: response.maintenanceType ?? '',
    maintenanceTypeOther: response.maintenanceTypeOther ?? '',
    doorType: response.doorType ?? [],
    doorTypeOther: response.doorTypeOther ?? '',
    windowType: response.windowType ?? [],
    windowTypeOther: response.windowTypeOther ?? '',
    sanitaryType: response.sanitaryType ?? [],
    sanitaryTypeOther: response.sanitaryTypeOther ?? '',
    buildingSystemType: response.buildingSystemType ?? [],
    buildingSystemTypeOther: response.buildingSystemTypeOther ?? '',
    interiorWallType: response.interiorWallType ?? [],
    interiorWallTypeOther: response.interiorWallTypeOther ?? '',
    exteriorWallType: response.exteriorWallType ?? [],
    exteriorWallTypeOther: response.exteriorWallTypeOther ?? '',
    fenceType: response.fenceType ?? [],
    fenceTypeOther: response.fenceTypeOther ?? '',
    constructionType: response.constructionType ?? '',
    constructionTypeOther: response.constructionTypeOther ?? '',
    utilizationType: response.utilizationType ?? '',
    utilizationTypeOther: response.utilizationTypeOther ?? '',
    totalBuildingArea: response.totalBuildingArea ?? null,
    buildingInsurancePrice: enteredBuildingInsurance(
      response.buildingInsurancePrice,
      response.depreciationDetails,
    ),
    buildingCostValue: enteredBuildingCostValue(
      response.buildingCostValue,
      response.depreciationDetails as Record<string, unknown>[] | null | undefined,
    ),
    remark: response.remark ?? '',
    surfaces: response.surfaces ?? [],
    depreciationDetails: (response.depreciationDetails ?? []).map((item: any) => ({
      ...item,
      depreciationMethod: item.depreciationMethod ?? 'Gross',
      depreciationPeriods: item.depreciationPeriods ?? [],
    })),
    ...mapConstructionInspectionResponseToForm(response.constructionInspection),
  };
};

export const mapCondoPropertyResponseToForm = (
  response: GetCondoPropertyResponseType,
): createCondoFormType => {
  const addressLookup = response.subDistrict
    ? findAddressBySubDistrictCode(response.subDistrict, 'title')
    : undefined;
  const dopaAddressLookup = response.dopaSubDistrict
    ? findAddressBySubDistrictCode(response.dopaSubDistrict, 'dopa')
    : undefined;
  return {
    ownerName: response.ownerName ?? '',

    propertyName: response.propertyName ?? '',
    condoName: response.condoName ?? '',
    buildingNumber: response.buildingNumber ?? '',
    modelName: response.modelName ?? '',
    titleNumber: response.titleNumber ?? '',
    condoRegistrationNumber: response.condoRegistrationNumber ?? '',
    roomNumber: response.roomNumber ?? '',
    floorNumber: response.floorNumber ?? null,
    usableArea: response.usableArea ?? null,
    isUnderConstruction: isUnderConstructionFromResponse(response),

    latitude: response.latitude ?? null,
    longitude: response.longitude ?? null,

    subDistrict: response.subDistrict ?? '',
    subDistrictName: addressLookup?.subDistrictName ?? '',
    district: response.district ?? '',
    districtName: addressLookup?.districtName ?? '',
    province: response.province ?? '',
    provinceName: addressLookup?.provinceName ?? '',
    landOffice: response.landOffice ?? '',
    dopaSubDistrict: response.dopaSubDistrict ?? '',
    dopaSubDistrictName: dopaAddressLookup?.subDistrictName ?? '',
    dopaDistrict: response.dopaDistrict ?? '',
    dopaDistrictName: dopaAddressLookup?.districtName ?? '',
    dopaProvince: response.dopaProvince ?? '',
    dopaProvinceName: dopaAddressLookup?.provinceName ?? '',

    isOwnerVerified: response.isOwnerVerified ?? true,
    buildingConditionType: response.buildingConditionType ?? '',
    buildingConditionTypeOther: response.buildingConditionTypeOther ?? '',
    obligationType: response.obligationType ?? [],
    mortgageDetails: response.mortgageDetails ?? '',
    obligationDetails: response.obligationDetails ?? '',
    documentValidationResultType: response.documentValidationResultType || '01',

    locationType: response.locationType || '1',
    locationRemark: response.locationRemark ?? '',
    otherLegalLimitations: otherLimitationsOrNull(response.otherLegalLimitations),
    street: response.street ?? '',
    soi: response.soi ?? '',
    distanceFromMainRoad: response.distanceFromMainRoad ?? null,
    carriagewayWidth: response.carriagewayWidth ?? null,
    rightOfWayWidth: response.rightOfWayWidth ?? null,
    numberOfLanes: response.numberOfLanes ?? null,
    roadSurfaceType: response.roadSurfaceType ?? '',
    roadSurfaceTypeOther: response.roadSurfaceTypeOther ?? '',
    publicUtilityType: response.publicUtilityType ?? [],
    publicUtilityTypeOther: response.publicUtilityTypeOther ?? '',
    // Not yet in the generated v1 response schema — cast until it's regenerated
    // (same pattern as `titles`/`surfaces` above).
    urbanPlanningType: response.urbanPlanningType ?? '',
    urbanPlanningColor: response.urbanPlanningColor ?? '',
    urbanPlanningColorOther: response.urbanPlanningColorOther ?? '',
    landFillType: response.landFillType ?? '',
    landFillTypeOther: response.landFillTypeOther ?? '',
    landUseType: response.landUseType ?? [],
    landUseTypeOther: response.landUseTypeOther ?? '',
    landEntranceExitType: response.landEntranceExitType ?? [],
    landEntranceExitTypeOther: response.landEntranceExitTypeOther ?? '',
    roadPassInFrontOfLand: response.roadPassInFrontOfLand ?? '',
    transportationAccessType: response.transportationAccessType ?? [],
    transportationAccessTypeOther: response.transportationAccessTypeOther ?? '',
    isMissingFromSurvey: response.isMissingFromSurvey ?? false,
    governmentPricePerSqm: response.governmentPricePerSqm ?? null,
    governmentPrice: response.governmentPrice ?? null,
    // Not yet in the generated v1 response schema — cast until it's regenerated
    // (same pattern as the government-price fields above).
    fireInsuranceCode: response.fireInsuranceCode ?? '',

    decorationType: response.decorationType ?? '',
    decorationTypeOther: response.decorationTypeOther ?? '',
    buildingAge: response.buildingAge ?? null,
    numberOfFloors: response.numberOfFloors ?? null,
    buildingFormType: response.buildingFormType ?? '',
    constructionMaterialType: response.constructionMaterialType ?? '',

    roomLayoutType: response.roomLayoutType ?? '',
    roomLayoutTypeOther: response.roomLayoutTypeOther ?? '',
    locationViewType: response.locationViewType ?? [],
    locationViewTypeOther: response.locationViewTypeOther ?? '',
    groundFloorMaterialType: response.groundFloorMaterialType ?? '',
    groundFloorMaterialTypeOther: response.groundFloorMaterialTypeOther ?? '',
    upperFloorMaterialType: response.upperFloorMaterialType ?? '',
    upperFloorMaterialTypeOther: response.upperFloorMaterialTypeOther ?? '',
    bathroomFloorMaterialType: response.bathroomFloorMaterialType ?? '',
    bathroomFloorMaterialTypeOther: response.bathroomFloorMaterialTypeOther ?? '',
    roofType: response.roofType ?? [],
    roofTypeOther: response.roofTypeOther ?? '',

    // Rows saved before `sequence` existed have it null, and the API omits nulls from its JSON, so
    // the key arrives missing and the form schema's z.coerce.number() turns it into NaN. Fill it
    // from the stored order.
    areaDetails: (response.areaDetails ?? []).map((row, index) => ({
      ...row,
      sequence: row.sequence ?? index + 1,
    })),
    totalBuildingArea: response.totalBuildingArea ?? null,

    isExpropriated: response.isExpropriated ?? false,
    expropriationRemark: response.expropriationRemark ?? '',
    isInExpropriationLine: response.isInExpropriationLine ?? false,
    expropriationLineRemark: response.expropriationLineRemark ?? '',
    royalDecree: response.royalDecree ?? '',
    isForestBoundary: response.isForestBoundary ?? false,
    forestBoundaryRemark: response.forestBoundaryRemark ?? '',

    facilityType: response.facilityType ?? [],
    facilityTypeOther: response.facilityTypeOther ?? '',
    environmentType: response.environmentType ?? [],
    environmentTypeOther: response.environmentTypeOther ?? '',
    hasFloodProblem: response.hasFloodProblem ?? false,
    floodProblemRemark: response.floodProblemRemark ?? '',
    hasPollutionProblem: response.hasPollutionProblem ?? false,
    pollutionType: response.pollutionType ?? [],
    pollutionTypeOther: response.pollutionTypeOther ?? '',
    pollutionProblemRemark: response.pollutionProblemRemark ?? '',
    hasOtherEnvironmentProblem: response.hasOtherEnvironmentProblem ?? false,
    otherEnvironmentProblemRemark: response.otherEnvironmentProblemRemark ?? '',

    buildingInsurancePrice: response.buildingInsurancePrice ?? null,
    buildingInsurancePriceOverride: response.buildingInsurancePriceOverride ?? null,

    remark: response.remark ?? '',
    ...mapConstructionInspectionResponseToForm(response.constructionInspection),
  };
};

export const mapLandAndBuildingPropertyResponseToForm = (
  response: GetLandAndBuildingPropertyResponseType,
): createLandAndBuildingFormType => {
  const addressLookup = response.subDistrict
    ? findAddressBySubDistrictCode(response.subDistrict, 'title')
    : undefined;
  const dopaAddressLookup = response.dopaSubDistrict
    ? findAddressBySubDistrictCode(response.dopaSubDistrict, 'dopa')
    : undefined;
  return {
    titles: response.titles ?? [],
    landAreaDeductions: response.landAreaDeductions ?? [],
    propertyName: response.propertyName ?? '',
    latitude: response.latitude ?? null,
    longitude: response.longitude ?? null,
    subDistrict: response.subDistrict ?? '',
    subDistrictName: addressLookup?.subDistrictName ?? '',
    district: response.district ?? '',
    districtName: addressLookup?.districtName ?? '',
    province: response.province ?? '',
    provinceName: addressLookup?.provinceName ?? '',
    landOffice: response.landOffice ?? '',
    dopaSubDistrict: response.dopaSubDistrict ?? '',
    dopaSubDistrictName: dopaAddressLookup?.subDistrictName ?? '',
    dopaDistrict: response.dopaDistrict ?? '',
    dopaDistrictName: dopaAddressLookup?.districtName ?? '',
    dopaProvince: response.dopaProvince ?? '',
    dopaProvinceName: dopaAddressLookup?.provinceName ?? '',
    landDescription: response.landDescription ?? '',
    isOwnerVerifiedLand: response.isOwnerVerifiedLand ?? true,
    ownerNameLand: response.ownerNameLand ?? '',
    obligationType: response.obligationType ?? [],
    mortgageDetails: response.mortgageDetails ?? '',
    obligationDetails: response.obligationDetails ?? '',
    isLandLocationVerified: response.isLandLocationVerified ?? false,
    landCheckMethodType: asList(response.landCheckMethodType),
    landCheckMethodTypeOther: response.landCheckMethodTypeOther ?? '',
    landLocationRemark: response.landLocationRemark ?? '',
    street: response.street ?? '',
    soi: response.soi ?? '',
    distanceFromMainRoad: response.distanceFromMainRoad ?? null,
    village: response.village ?? '',
    addressLocation: response.addressLocation ?? '',
    landShapeType: response.landShapeType ?? '',
    landShapeTypeOther: response.landShapeTypeOther ?? '',
    urbanPlanningType: response.urbanPlanningType ?? '',
    urbanPlanningColor: response.urbanPlanningColor ?? '',
    urbanPlanningColorOther: response.urbanPlanningColorOther ?? '',
    landZoneType: response.landZoneType ?? [],
    landZoneTypeOther: response.landZoneTypeOther ?? '',
    environmentType: response.environmentType ?? [],
    environmentTypeOther: response.environmentTypeOther ?? '',
    plotLocationType: response.plotLocationType ?? [],
    plotLocationTypeOther: response.plotLocationTypeOther ?? '',
    landFillType: response.landFillType ?? '',
    landFillTypeOther: response.landFillTypeOther ?? '',
    landFillPercent: response.landFillPercent ?? null,
    soilLevel: response.soilLevel ?? null,
    carriagewayWidth: response.carriagewayWidth ?? null,
    rightOfWayWidth: response.rightOfWayWidth ?? null,
    numberOfLanes: response.numberOfLanes ?? null,
    roadFrontage: response.roadFrontage ?? null,
    numberOfSidesFacingRoad: response.numberOfSidesFacingRoad ?? null,
    roadPassInFrontOfLand: response.roadPassInFrontOfLand ?? '',
    landAccessibilityType: response.landAccessibilityType ?? '',
    landAccessibilityRemark: response.landAccessibilityRemark ?? '',
    roadSurfaceType: response.roadSurfaceType ?? '',
    roadSurfaceTypeOther: response.roadSurfaceTypeOther ?? '',
    publicUtilityType: response.publicUtilityType ?? [],
    publicUtilityTypeOther: response.publicUtilityTypeOther ?? '',
    landUseType: response.landUseType ?? [],
    landUseTypeOther: response.landUseTypeOther ?? '',
    landEntranceExitType: response.landEntranceExitType ?? [],
    landEntranceExitTypeOther: response.landEntranceExitTypeOther ?? '',
    transportationAccessType: response.transportationAccessType ?? [],
    transportationAccessTypeOther: response.transportationAccessTypeOther ?? '',
    propertyAnticipationType: response.propertyAnticipationType ?? '',
    propertyAnticipationTypeOther: response.propertyAnticipationTypeOther ?? '',
    developmentSuitabilityType: response.developmentSuitabilityType ?? '',
    isExpropriated: response.isExpropriated ?? false,
    expropriationRemark: response.expropriationRemark ?? '',
    isInExpropriationLine: response.isInExpropriationLine ?? false,
    expropriationLineRemark: response.expropriationLineRemark ?? '',
    royalDecree: response.royalDecree ?? '',
    isEncroached: response.isEncroached ?? false,
    encroachmentRemark: response.encroachmentRemark ?? '',
    hasElectricity: response.hasElectricity ?? false,
    electricityDistance: response.electricityDistance ?? null,
    isLandlocked: response.isLandlocked ?? false,
    landlockedRemark: response.landlockedRemark ?? '',
    isForestBoundary: response.isForestBoundary ?? false,
    forestBoundaryRemark: response.forestBoundaryRemark ?? '',
    otherLegalLimitations: otherLimitationsOrNull(response.otherLegalLimitations),
    hasFloodProblem: response.hasFloodProblem ?? false,
    floodProblemRemark: response.floodProblemRemark ?? '',
    hasPollutionProblem: response.hasPollutionProblem ?? false,
    pollutionType: response.pollutionType ?? [],
    pollutionTypeOther: response.pollutionTypeOther ?? '',
    pollutionProblemRemark: response.pollutionProblemRemark ?? '',
    hasOtherEnvironmentProblem: response.hasOtherEnvironmentProblem ?? false,
    otherEnvironmentProblemRemark: response.otherEnvironmentProblemRemark ?? '',
    evictionType: response.evictionType ?? [],
    evictionTypeOther: response.evictionTypeOther ?? '',
    evictionRemark: response.evictionRemark ?? '',
    allocationType: response.allocationType ?? '',
    northAdjacentArea: response.northAdjacentArea ?? '',
    northBoundaryLength: response.northBoundaryLength ?? null,
    southAdjacentArea: response.southAdjacentArea ?? '',
    southBoundaryLength: response.southBoundaryLength ?? null,
    eastAdjacentArea: response.eastAdjacentArea ?? '',
    eastBoundaryLength: response.eastBoundaryLength ?? null,
    westAdjacentArea: response.westAdjacentArea ?? '',
    westBoundaryLength: response.westBoundaryLength ?? null,
    pondArea: response.pondArea ?? null,
    pondDepth: response.pondDepth ?? null,
    hasBuilding: response.hasBuilding ?? false,
    hasBuildingOther: response.hasBuildingOther ?? '',

    buildingNumber: response.buildingNumber ?? '',
    modelName: response.modelName ?? '',
    builtOnTitleNumber: response.builtOnTitleNumber ?? '',
    isOwnerVerifiedBuilding: response.isOwnerVerifiedBuilding ?? true,
    ownerNameBuilding: response.ownerNameBuilding ?? '',
    houseNumber: response.houseNumber ?? '',
    houseNumberStatus: response.houseNumberStatus ?? '',
    buildingConditionType: response.buildingConditionType ?? '',
    buildingConditionTypeOther: response.buildingConditionTypeOther ?? '',
    isUnderConstruction: isUnderConstructionFromResponse(response),
    constructionLicenseNumber: response.constructionLicenseNumber ?? '',
    constructionLicenseExpirationDate: response.constructionLicenseExpirationDate ?? null,
    // Never answered (null) is valued, as the book and a new building's default read it.
    isAppraisable: response.isAppraisable ?? true,
    notAppraisableReason: response.notAppraisableReason ?? '',
    buildingType: response.buildingType ?? '',
    buildingTypeOther: response.buildingTypeOther ?? '',
    numberOfFloors: response.numberOfFloors ?? null,
    decorationType: response.decorationType ?? '',
    decorationTypeOther: response.decorationTypeOther ?? '',
    isEncroachingOthers: response.isEncroachingOthers ?? false,
    encroachingOthersRemark: response.encroachingOthersRemark ?? '',
    encroachingOthersArea: response.encroachingOthersArea ?? null,
    buildingMaterialType: response.buildingMaterialType ?? '',
    buildingStyleType: response.buildingStyleType ?? '',
    buildingStyleTypeOther: response.buildingStyleTypeOther ?? '',
    isResidential: response.isResidential ?? false,
    buildingAge: response.buildingAge ?? null,
    residentialRemark: response.residentialRemark ?? '',
    constructionStyleRemark: response.constructionStyleRemark ?? '',
    constructionStyleType: response.constructionStyleType ?? '',
    structureType: response.structureType ?? [],
    structureTypeOther: response.structureTypeOther ?? '',
    roofFrameType: response.roofFrameType ?? [],
    roofFrameTypeOther: response.roofFrameTypeOther ?? '',
    roofType: response.roofType ?? [],
    roofTypeOther: response.roofTypeOther ?? '',
    ceilingType: response.ceilingType ?? [],
    ceilingTypeOther: response.ceilingTypeOther ?? '',
    buildingWidth: response.buildingWidth ?? null,
    buildingLength: response.buildingLength ?? null,
    spaceDivision: response.spaceDivision ?? '',
    maintenanceType: response.maintenanceType ?? '',
    maintenanceTypeOther: response.maintenanceTypeOther ?? '',
    doorType: response.doorType ?? [],
    doorTypeOther: response.doorTypeOther ?? '',
    windowType: response.windowType ?? [],
    windowTypeOther: response.windowTypeOther ?? '',
    sanitaryType: response.sanitaryType ?? [],
    sanitaryTypeOther: response.sanitaryTypeOther ?? '',
    buildingSystemType: response.buildingSystemType ?? [],
    buildingSystemTypeOther: response.buildingSystemTypeOther ?? '',
    interiorWallType: response.interiorWallType ?? [],
    interiorWallTypeOther: response.interiorWallTypeOther ?? '',
    exteriorWallType: response.exteriorWallType ?? [],
    exteriorWallTypeOther: response.exteriorWallTypeOther ?? '',
    fenceType: response.fenceType ?? [],
    fenceTypeOther: response.fenceTypeOther ?? '',
    constructionType: response.constructionType ?? '',
    constructionTypeOther: response.constructionTypeOther ?? '',
    utilizationType: response.utilizationType ?? '',
    utilizationTypeOther: response.utilizationTypeOther ?? '',
    totalBuildingArea: response.totalBuildingArea ?? null,
    buildingInsurancePrice: enteredBuildingInsurance(
      response.buildingInsurancePrice,
      response.depreciationDetails,
    ),
    buildingCostValue: enteredBuildingCostValue(
      response.buildingCostValue,
      response.depreciationDetails as Record<string, unknown>[] | null | undefined,
    ),
    remark: response.remark ?? '',
    surfaces: response.surfaces ?? [],
    depreciationDetails: (response.depreciationDetails ?? []).map((item: any) => ({
      ...item,
      depreciationMethod: item.depreciationMethod ?? 'Gross',
      depreciationPeriods: item.depreciationPeriods ?? [],
    })),
    ...mapConstructionInspectionResponseToForm(response.constructionInspection),
  };
};

export const mapMachineryPropertyResponseToForm = (
  response: GetMachineryPropertyResponseType,
): createMachineryFormType => {
  // Must agree with createMachineryFormDefault field for field: react-hook-form takes whatever
  // this returns as the reset() baseline, and a text field seeded null never compares equal to
  // the '' its input emits — which is what left the form permanently "unsaved".
  return {
    // One name field on the form now, but two columns behind it: a machine entered through the
    // old form may carry its name in MachineName only. Reading that here also migrates it —
    // the next save writes it into PropertyName, where everything else looks.
    propertyName: response.propertyName?.trim() || response.machineName?.trim() || '',
    // GetMachineryPropertyResponse calls it verifiableOwner — reading isOwnerVerified here got
    // undefined and fell through to `true`, so the toggle claimed every machine's ownership had
    // been verified, and saving wrote that back.
    isOwnerVerified: response.verifiableOwner ?? true,
    ownerName: response.ownerName ?? '',
    registrationNumber: response.registrationNumber ?? '',
    installationStatus: response.installationStatus ?? '',
    machineType: response.machineType ?? '',
    registrationStatus: response.registrationStatus ?? false,
    invoiceNumber: response.invoiceNumber ?? '',
    isPriceCertified: response.isPriceCertified ?? true,
    isOperational: response.isOperational ?? true,
    brand: response.brand ?? '',
    model: response.model ?? '',
    series: response.series ?? '',
    yearOfManufacture: response.yearOfManufacture ?? null,
    manufacturer: response.manufacturer ?? '',
    purchaseDate: response.purchaseDate ?? null,
    purchasePrice: response.purchasePrice ?? null,
    quantity: response.quantity ?? null,
    capacity: response.capacity ?? '',
    width: response.width ?? null,
    length: response.length ?? null,
    height: response.height ?? null,
    machineDimensions: response.machineDimensions ?? '',
    energyUse: response.energyUse ?? '',
    location: response.location ?? '',
    conditionUse: response.conditionUse ?? '',
    machineCondition: response.machineCondition ?? '',
    machineAge: response.machineAge ?? null,
    machineEfficiency: response.machineEfficiency ?? '',
    machineTechnology: response.machineTechnology ?? '',
    usagePurpose: response.usagePurpose ?? '',
    machineParts: response.machineParts ?? '',
    replacementValue: response.replacementValue ?? null,
    conditionValue: response.conditionValue ?? null,
    other: response.other ?? '',
    remark: response.remark ?? '',
    appraiserOpinion: response.appraiserOpinion ?? '',
  };
};

export const mapCondoPMAPropertyResponseToForm = (
  response: GetCondoPMAPropertyResponseType,
): createCondoPMAFormType => {
  const addressLookup = response.subDistrict
    ? findAddressBySubDistrictCode(response.subDistrict)
    : undefined;
  return {
    buildingInsurancePrice: response.buildingInsurancePrice ?? null,
    sellingPrice: response.sellingPrice ?? null,
    forcedSalePrice: response.forcedSalePrice ?? null,
    titleNumber: response.titleNumber ?? '',
    condoRegistrationNumber: response.condoRegistrationNumber ?? '',
    roomNumber: response.roomNumber ?? '',
    // A string, like every other text field here: the API binds FloorNumber as string?, and the
    // draft posts getValues() without validation, so a 0 reached it as a JSON number and the
    // whole draft was refused with a 400.
    floorNumber: response.floorNumber ?? '',
    buildingNumber: response.buildingNumber ?? '',
    condoName: response.condoName ?? '',
    subDistrict: response.subDistrict ?? '',
    subDistrictName: addressLookup?.subDistrictName ?? '',
    district: response.district ?? '',
    districtName: addressLookup?.districtName ?? '',
    province: response.province ?? '',
    provinceName: addressLookup?.provinceName ?? '',
  };
};

const mapDepreciationDetailsToApi = (depreciationDetails: any[]) => {
  return depreciationDetails.map(({ seq, ...item }) => ({
    ...item,
    id: item.id ?? null,
    depreciationMethod: item.depreciationMethod ?? 'Gross',
    depreciationPeriods: (item.depreciationPeriods ?? []).map(({ ...period }: any) => ({
      ...period,
      id: period.id ?? null,
    })),
  }));
};

export const mapSurfacesToApi = (surfaces: any[]) => {
  let nextFloorNumber = surfaces.reduce(
    (max, item) =>
      Math.max(max, item.fromFloorNumber ?? -Infinity, item.toFloorNumber ?? -Infinity),
    0,
  );

  return surfaces.map(({ ...item }) => {
    let fromFloorNumber = item.fromFloorNumber;
    let toFloorNumber = item.toFloorNumber;

    if (fromFloorNumber == null && toFloorNumber == null) {
      nextFloorNumber += 1;
      fromFloorNumber = nextFloorNumber;
      toFloorNumber = nextFloorNumber;
    } else if (fromFloorNumber == null) {
      fromFloorNumber = toFloorNumber;
    } else if (toFloorNumber == null) {
      toFloorNumber = fromFloorNumber;
    }

    return {
      ...item,
      id: item.id ?? null,
      fromFloorNumber,
      toFloorNumber,
    };
  });
};

const mapConstructionInspectionFormToApi = (data: any) => {
  const {
    constructionSubItems,
    constructionSummary,
    constructionRemark,
    constructionEnterDetail,
    isUnderConstruction,
    depreciationDetails,
    buildingCostValue,
  } = data;

  if (!isUnderConstruction) return null;

  // Rounded to match what the inspection screen showed while the figures were being entered.
  // The server rounds this on save anyway, but it rounds decimals and the screen rounds doubles,
  // so sending the raw sum let the two land a baht apart at half-baht boundaries.
  //
  // The building's Building Cost Value — the appraiser's typed figure when they entered
  // one, otherwise the depreciated schedule rounded to the nearest thousand. The same figure
  // ConstructionInspectionTab shows as TOTAL VALUE and the same helper the pricing screen uses, so
  // what is saved is what was on screen. Summing the schedule here alone meant a building priced by
  // hand was inspected against the table it replaced, and the typed figure never reached the summary
  // book, the Decision Summary card, the engagement's frozen value or the regulatory export.
  //
  // A condo unit has no depreciation table and no keyed figure, so this stays 0 — that zero is what
  // tells the server the inspection has no value base of its own, and the screen substituting the
  // appraised value for display must still not leak into the payload.
  //
  // Inspections saved before this rule keep their raw-sum base until they are next saved, and then
  // move to it (at most 500 baht x progress). Decided 2026-09-24: no backfill.
  const totalValue = roundBaht(buildingFinalCostValue({ buildingCostValue, depreciationDetails }));

  const isFullDetail = constructionEnterDetail ?? true;

  return {
    isFullDetail,
    totalValue,
    // Remark is mode-independent: the backend keeps it on both Summary and Full Detail rows.
    remark: constructionRemark ?? null,
    // Without a value base there is nothing to override (a condo), whatever the form still holds.
    currentValueOverride:
      totalValue > 0 ? (constructionSummary?.currentValueOverride ?? null) : null,
    ...(isFullDetail
      ? {
          workDetails: (constructionSubItems ?? []).map((item: any, idx: number) => ({
            id: item.id ?? null,
            constructionWorkGroupId: item.constructionWorkGroupId,
            constructionWorkItemId: item.constructionWorkItemId ?? null,
            workItemName: item.workItemName,
            displayOrder: item.displayOrder ?? idx + 1,
            proportionPct: item.proportionPct ?? 0,
            previousProgressPct: item.previousProgressPct ?? 0,
            currentProgressPct: item.currentProgressPct ?? 0,
          })),
        }
      : {
          summaryDetail: constructionSummary?.summaryDetail ?? null,
          summaryPreviousProgressPct: constructionSummary?.summaryPreviousProgressPct ?? null,
          summaryPreviousValue: constructionSummary?.summaryPreviousValue ?? null,
          summaryCurrentProgressPct: constructionSummary?.summaryCurrentProgressPct ?? null,
          summaryCurrentValue: constructionSummary?.summaryCurrentValue ?? null,
          documentId: constructionSummary?.documentId ?? null,
          fileName: constructionSummary?.fileName ?? null,
          filePath: constructionSummary?.filePath ?? null,
          fileExtension: constructionSummary?.fileExtension ?? null,
          mimeType: constructionSummary?.mimeType ?? null,
          fileSizeBytes: constructionSummary?.fileSizeBytes ?? null,
        }),
  };
};

export const mapCondoFormDataToApiPayload = (data: createCondoFormType): any => {
  const {
    constructionSubItems,
    constructionSummary,
    constructionRemark,
    constructionEnterDetail,
    ...rest
  } = data;
  return {
    ...rest,
    constructionInspection: mapConstructionInspectionFormToApi(data),
  };
};

export const mapBuildingFormDataToApiPayload = (data: createBuildingFormType): any => {
  const {
    surfaces,
    depreciationDetails,
    constructionSubItems,
    constructionSummary,
    constructionRemark,
    constructionEnterDetail,
    ...rest
  } = data;
  return {
    ...rest,
    surfaces: mapSurfacesToApi(surfaces ?? []),
    depreciationDetails: mapDepreciationDetailsToApi(depreciationDetails ?? []),
    constructionInspection: mapConstructionInspectionFormToApi(data),
  };
};

export const mapLandAndBuildingFormDataToApiPayload = (
  data: createLandAndBuildingFormType,
): any => {
  const {
    surfaces,
    depreciationDetails,
    constructionSubItems,
    constructionSummary,
    constructionRemark,
    constructionEnterDetail,
    ...rest
  } = data;
  return {
    ...rest,
    surfaces: mapSurfacesToApi(surfaces ?? []),
    depreciationDetails: mapDepreciationDetailsToApi(depreciationDetails ?? []),
    constructionInspection: mapConstructionInspectionFormToApi(data),
  };
};

export const mapAssignmentResponseToForm = (response: CurrentAssignment) => {
  // The backend stores only Internal/External on AssignmentType — the off-system variant is
  // distinguished by AssignmentMethod = 'Offline'. Re-derive the third radio value here, or
  // reopening an offline draft would show plain "External Company" and the admin's choice
  // (and its EXTO routing) would be silently lost on the next Assign.
  const isOffline = response.assignmentMethod?.toLowerCase() === 'offline';

  return {
    assignmentType: (isOffline ? 'external-offline' : response.assignmentType.toLowerCase()) as
      | 'internal'
      | 'external'
      | 'external-offline',
    // An offline row stores 'Offline' in AssignmentMethod as the TYPE marker, so the admin's
    // manual-vs-roundrobin choice has to be recovered another way. It is implied by the data:
    // manual means a specific keyer was named, round-robin means the activity picks one.
    assignmentMethod: (isOffline
      ? response.assigneeUserId
        ? 'manual'
        : 'roundrobin'
      : response.assignmentMethod.toLowerCase()) as 'manual' | 'roundrobin' | 'quotation',
    staffId: response.assigneeUserId ?? null,
    companyId: response.assigneeCompanyId ?? null,
    followupStaffId: response.internalAppraiserId ?? null,
    followupStaffMethod: (response.internalFollowupAssignmentMethod?.toLowerCase() ??
      (response.internalAppraiserId ? 'manual' : 'manual')) as 'manual' | 'roundrobin',
    selectedStaff: null as null,
    selectedCompany: null as null,
    selectedFollowupStaff: null as null,
    remarks: response.remark ?? '',
  };
};

type LandPMATitle = NonNullable<GetLandPMAPropertyResponseType['titles']>[number];

/**
 * savedTitles are the titles as loaded. The form edits only the first, as flat fields. The backend
 * replaces the title list with what is sent (rows matched by id, unsent rows deleted) and updates a
 * matched row's fields but never its title number. So the loaded rows go back with all their
 * fields, the first with the form's edits on top: with its id while the title number is unchanged
 * (ignoring padding), and as a new row when it changed, which is how the land page's title modal
 * changes one (its schema drops the id). Built
 * from the form alone, each save recreated the title, dropped any other title and cleared the
 * fields this form does not show.
 */
export const mapLandAndBuildingPMAFormToPayload = (
  data: createLandAndBuildingPMAFormType,
  savedTitles: LandPMATitle[] = [],
) => {
  const {
    sellingPrice,
    forcedSalePrice,
    buildingInsurancePrice,
    subDistrict,
    district,
    province,
    titleNumber,
    rawang,
    landNumber,
    surveyNumber,
    bookNumber,
    pageNumber,
    areaRai,
    areaNgan,
    areaSquareWa,
    ...rest
  } = data;

  const [savedFirst, ...savedOthers] = savedTitles;
  // Padding is not a change of title number.
  const editedNumber = (titleNumber ?? '').trim();
  const keepFirstId = !!savedFirst && editedNumber === savedFirst.titleNumber.trim();
  const first =
    editedNumber || rawang || landNumber || surveyNumber
      ? [
          {
            ...savedFirst,
            id: keepFirstId ? (savedFirst.id ?? null) : null,
            titleNumber: editedNumber,
            titleType: savedFirst?.titleType ?? 'DEED',
            rawang: rawang ?? null,
            landParcelNumber: landNumber ?? null,
            surveyNumber: surveyNumber ?? null,
            bookNumber: bookNumber ?? null,
            pageNumber: pageNumber ?? null,
            rai: areaRai ?? null,
            ngan: areaNgan ?? null,
            squareWa: areaSquareWa ?? null,
          },
        ]
      : [];
  const titles = [...first, ...savedOthers];

  return {
    ...rest,
    sellingPrice: sellingPrice ?? null,
    forcedSalePrice: forcedSalePrice ?? null,
    buildingInsurancePrice: buildingInsurancePrice ?? null,
    subDistrict: subDistrict || null,
    district: district || null,
    province: province || null,
    titles,
  };
};

export const mapLandAndBuildingPMAPropertyResponseToForm = (
  response: GetLandPMAPropertyResponseType,
): createLandAndBuildingPMAFormType => {
  const addressLookup = response.subDistrict
    ? findAddressBySubDistrictCode(response.subDistrict)
    : undefined;

  const title = response.titles?.[0];

  return {
    buildingInsurancePrice: response.buildingInsurancePrice ?? null,
    sellingPrice: response.sellingPrice ?? null,
    forcedSalePrice: response.forcedSalePrice ?? null,
    titleNumber: title?.titleNumber ?? '',
    rawang: title?.rawang ?? '',
    landNumber: title?.landParcelNumber ?? '',
    surveyNumber: title?.surveyNumber ?? '',
    bookNumber: title?.bookNumber ?? '',
    pageNumber: title?.pageNumber ?? '',
    areaRai: title?.rai ?? 0,
    areaNgan: title?.ngan ?? 0,
    areaSquareWa: title?.squareWa ?? 0,
    subDistrict: response.subDistrict ?? '',
    subDistrictName: addressLookup?.subDistrictName ?? '',
    district: response.district ?? '',
    districtName: addressLookup?.districtName ?? '',
    province: response.province ?? '',
    provinceName: addressLookup?.provinceName ?? '',
  };
};

/**
 * Map the appraisal-level machinery summary response into form values.
 * A null response (nothing saved yet) yields empty defaults.
 */
// Partial: Save draft also passes the form's own values through here to turn undefined into null.
export const mapMachinerySummaryResponseToForm = (
  response: Partial<MachinerySummaryResponse> | null | undefined,
): machinerySummaryFormType => {
  return {
    // Section 3.1 — general
    inIndustrial: response?.inIndustrial ?? null,
    surveyedNumber: response?.surveyedNumber ?? null,
    appraisalNumber: response?.appraisalNumber ?? null,
    installedAndUseCount: response?.installedAndUseCount ?? null,
    appraisalScrapCount: response?.appraisalScrapCount ?? null,
    appraisedByDocumentCount: response?.appraisedByDocumentCount ?? null,
    notInstalledCount: response?.notInstalledCount ?? null,
    maintenance: response?.maintenance ?? null,
    exterior: response?.exterior ?? null,
    performance: response?.performance ?? null,
    marketDemandAvailable: response?.marketDemandAvailable ?? null,
    marketDemand: response?.marketDemand ?? null,
    marketDemandLevel: response?.marketDemandLevel ?? null,
    marketDemandLevelOther: response?.marketDemandLevelOther ?? null,
    // Section 3.3 — rights & legal
    proprietor: response?.proprietor ?? null,
    owner: response?.owner ?? null,
    machineAddress: response?.machineAddress ?? null,
    latitude: response?.latitude ?? null,
    longitude: response?.longitude ?? null,
    obligation: response?.obligation ?? null,
    other: response?.other ?? null,
  };
};
