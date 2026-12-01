// ─── Project Discriminator ────────────────────────────────────────────────────

export type ProjectType = 'U' | 'LB' | 'L';

/** True when the project is a Condominium (U). */
export const isCondo = (t: ProjectType): boolean => t === 'U';

/**
 * True for the two non-condo types, LB (Land and Building) and L (Land and Building (Construction)).
 * They share the village route and the land-based pricing; use `hasStructures` where L must differ.
 */
export const isLandAndBuildingLike = (t: ProjectType): boolean => t === 'LB' || t === 'L';

/**
 * True when the project holds buildings (U or LB), as BE `ProjectType.HasStructures()`. L (Land and
 * Building (Construction)) is appraised as land only: no models, no buildings.
 */
export const hasStructures = (t: ProjectType): boolean => t === 'U' || t === 'LB';

// ─── Project ──────────────────────────────────────────────────────────────────

/**
 * Unified project entity covering both Condo and LandAndBuilding project types.
 * The projectType field acts as a discriminator.
 * Type-specific fields (builtOnTitleDeedNumber / licenseExpirationDate) are
 * always present but will be null for the non-matching project type.
 */
export interface Project {
  id: string;
  appraisalId: string;
  projectType: ProjectType;
  // Project Info
  projectName?: string;
  projectDescription?: string;
  developer?: string;
  projectSaleLaunchDate?: string;
  // Land Area
  landAreaRai?: number;
  landAreaNgan?: number;
  landAreaSquareWa?: number;
  // Project Details
  unitForSaleCount?: number;
  numberOfPhase?: number;
  landOffice?: string;
  // Location
  latitude?: number;
  longitude?: number;
  subDistrict?: string;
  district?: string;
  province?: string;
  postcode?: string;
  houseNumber?: string;
  road?: string;
  soi?: string;
  // Utilities & Facilities
  utilities?: string[];
  utilitiesOther?: string;
  facilities?: string[];
  facilitiesOther?: string;
  // Other
  remark?: string;
  // Construction Progress (project-wide; every unit reports this figure to LOS)
  isUnderConstruction?: boolean | null;
  constructionProgressPercent?: number | null;
  // Type-specific (null for opposing type)
  /** Condo only — null for LandAndBuilding */
  builtOnTitleDeedNumber?: string;
  /** LandAndBuilding only — null for Condo */
  licenseNumber?: string;
  /** LandAndBuilding only — null for Condo */
  licenseExpirationDate?: string;
}

// ─── ProjectTower (Condo only) ────────────────────────────────────────────────

export interface ProjectTower {
  id: string;
  /** FK to Project.id */
  projectId: string;
  towerName?: string;
  numberOfUnits?: number;
  numberOfFloors?: number;
  condoRegistrationNumber?: string;
  conditionType?: string;
  obligationType?: string[];
  mortgageDetails?: string;
  obligationDetails?: string;
  documentValidationType?: string;
  isLocationCorrect?: boolean;
  distance?: number;
  roadWidth?: number;
  rightOfWay?: number;
  roadSurfaceType?: string;
  roadSurfaceTypeOther?: string;
  decorationType?: string;
  decorationTypeOther?: string;
  buildingAge?: number;
  buildingFormType?: string;
  constructionMaterialType?: string;
  roofType?: string[];
  roofTypeOther?: string;
  isExpropriated?: boolean;
  expropriationRemark?: string;
  isInExpropriationLine?: boolean;
  royalDecree?: string;
  isForestBoundary?: boolean;
  forestBoundaryRemark?: string;
  remark?: string;
  images?: Array<{
    id: string;
    galleryPhotoId: string;
    displaySequence: number;
    title?: string | null;
    description?: string | null;
    isThumbnail: boolean;
  }>;
}

// ─── ProjectModel ─────────────────────────────────────────────────────────────

export interface ProjectModelAreaDetail {
  id?: string;
  sequence?: number;
  areaDescription?: string;
  areaSize?: number;
}

/** LandAndBuilding only */
export interface ProjectModelSurface {
  id?: string;
  fromFloorNumber?: number;
  toFloorNumber?: number;
  floorType?: string;
  floorStructureType?: string;
  floorStructureTypeOther?: string;
  floorSurfaceType?: string;
  floorSurfaceTypeOther?: string;
}

/** LandAndBuilding only */
export interface ProjectModelDepreciationPeriod {
  id?: string;
  atYear?: number;
  toYear?: number;
  depreciationPerYear?: number;
  totalDepreciationPct?: number;
  priceDepreciation?: number;
}

/** LandAndBuilding only */
export interface ProjectModelDepreciationDetail {
  id?: string;
  depreciationMethod?: string;
  areaDescription?: string;
  area?: number;
  year?: number;
  isBuilding?: boolean;
  pricePerSqMBeforeDepreciation?: number;
  priceBeforeDepreciation?: number;
  pricePerSqMAfterDepreciation?: number;
  priceAfterDepreciation?: number;
  depreciationYearPct?: number;
  totalDepreciationPct?: number;
  priceDepreciation?: number;
  depreciationPeriods?: ProjectModelDepreciationPeriod[];
}

/**
 * Superset model DTO for both Condo and LandAndBuilding.
 * Pricing (both): startingPriceMin, startingPriceMax.
 * Condo-specific: roomLayoutType, roomLayoutTypeOther.
 * LB-specific: numberOfHouse, landAreaMin/landAreaMax/standardLandArea (all Sq.Wa),
 *   buildingType, buildingTypeOther, numberOfFloors, decorationType,
 *   buildingMaterialType, buildingStyleType, isResidential, buildingAge,
 *   constructionYear, constructionStyleType, structureType, roofFrameType,
 *   roofType, ceilingType, interiorWallType, exteriorWallType, fenceType,
 *   constructionType, utilizationType, surfaces, depreciationDetails.
 */
export interface ProjectModel {
  id: string;
  projectId: string;
  /** Condo: required FK to ProjectTower. Village: null. */
  projectTowerId?: string | null;
  // Common
  modelName?: string;
  modelDescription?: string;
  pricingAnalysisId?: string;
  pricingAnalysisStatus?: string;
  finalAppraisedValue?: number;
  hasMezzanine?: boolean;
  usableAreaMin?: number;
  usableAreaMax?: number;
  standardUsableArea?: number;
  fireInsuranceCode?: string;
  groundFloorMaterialType?: string;
  groundFloorMaterialTypeOther?: string;
  upperFloorMaterialType?: string;
  upperFloorMaterialTypeOther?: string;
  bathroomFloorMaterialType?: string;
  bathroomFloorMaterialTypeOther?: string;
  images?: Array<{
    id: string;
    galleryPhotoId: string;
    displaySequence: number;
    title?: string | null;
    description?: string | null;
    isThumbnail: boolean;
  }>;
  remark?: string;
  areaDetails?: ProjectModelAreaDetail[];
  // Pricing range — used by both Condo and LB
  startingPriceMin?: number;
  startingPriceMax?: number;
  // Condo-only
  roomLayoutType?: string;
  roomLayoutTypeOther?: string;
  // LandAndBuilding-only
  numberOfHouse?: number;
  // LB land area is a min/max range (Sq.Wa) plus a standard.
  landAreaMin?: number;
  landAreaMax?: number;
  standardLandArea?: number;
  buildingType?: string;
  buildingTypeOther?: string;
  numberOfFloors?: number;
  decorationType?: string;
  decorationTypeOther?: string;
  isEncroachingOthers?: boolean;
  encroachingOthersRemark?: string;
  encroachingOthersArea?: number;
  buildingMaterialType?: string;
  buildingStyleType?: string;
  isResidential?: boolean;
  buildingAge?: number;
  constructionYear?: number;
  residentialRemark?: string;
  constructionStyleType?: string;
  constructionStyleRemark?: string;
  structureType?: string[];
  structureTypeOther?: string;
  roofFrameType?: string[];
  roofFrameTypeOther?: string;
  roofType?: string[];
  roofTypeOther?: string;
  ceilingType?: string[];
  ceilingTypeOther?: string;
  interiorWallType?: string[];
  interiorWallTypeOther?: string;
  exteriorWallType?: string[];
  exteriorWallTypeOther?: string;
  fenceType?: string[];
  fenceTypeOther?: string;
  constructionType?: string;
  constructionTypeOther?: string;
  utilizationType?: string;
  utilizationTypeOther?: string;
  // LandAndBuilding-only collections
  surfaces?: ProjectModelSurface[];
  depreciationDetails?: ProjectModelDepreciationDetail[];
}

// ─── ProjectUnit ──────────────────────────────────────────────────────────────

/**
 * Superset unit DTO for both Condo and LandAndBuilding.
 * Condo-side: floorNumber, floorLevel, towerName, condoRegistrationNumber, roomNumber.
 * LB-side: plotNumber, houseNumber, numberOfFloors, landArea.
 */
export interface ProjectUnit {
  id: string;
  projectId: string;
  uploadBatchId: string;
  sequenceNumber: number;
  // Common
  modelType?: string;
  usableArea?: number;
  sellingPrice?: number;
  // Condo-only
  /** Display / report floor name ("12A"). Show this to humans. */
  floorNumber?: string | null;
  /** Calculation-only floor (floor increment) and the sort key. */
  floorLevel?: number | null;
  towerName?: string;
  condoRegistrationNumber?: string;
  roomNumber?: string;
  /** Condo: the tower / model this unit belongs to. null on units not matched to one yet. */
  projectTowerId?: string | null;
  projectModelId?: string | null;
  // LandAndBuilding-only
  plotNumber?: string;
  houseNumber?: string;
  numberOfFloors?: number;
  landArea?: number;
  /** Marked sold by a re-match upload or on the Block Unit Maintenance screen. */
  isSold: boolean;
}

export interface ProjectUnitUpload {
  id: string;
  projectId: string;
  fileName: string;
  uploadedAt: string;
  isUsed: boolean;
  documentId?: string;
  /** Seeded by the system (the reappraisal copy of the collateral master), not uploaded. */
  isSystemGenerated: boolean;
  /** Units the batch brought in — every kind of batch reports this. */
  addedUnits: number;
  /** Re-match only; null for any other batch and for rows written before this was recorded. */
  matchedUnsoldUnits: number | null;
  autoSoldUnits: number | null;
  updatedUnits: number | null;
}

// ─── ProjectUnitPrice ─────────────────────────────────────────────────────────

/**
 * Superset unit-price DTO for both Condo and LandAndBuilding.
 * Condo-only flags: isPoolView, isSouth.
 * Condo-only calculated: priceIncrementPerFloor.
 * LB-only flags: isNearGarden.
 * LB-only calculated: landIncreaseDecreaseAmount.
 */
export interface ProjectUnitPrice {
  id?: string;
  projectUnitId: string;
  sequenceNumber: number;
  // Common unit fields (denormalized)
  projectModelId?: string;
  modelType?: string;
  usableArea?: number;
  sellingPrice?: number;
  /** Sold units still carry a price and count in every total. */
  isSold: boolean;
  // Condo-only unit fields
  floorNumber?: string | null;
  floorLevel?: number | null;
  towerName?: string;
  condoRegistrationNumber?: string;
  roomNumber?: string;
  // LB-only unit fields
  plotNumber?: string;
  houseNumber?: string;
  numberOfFloors?: number;
  landArea?: number;
  // Common location flags
  isCorner: boolean;
  isEdge: boolean;
  isOther: boolean;
  // Condo-only flags
  isPoolView: boolean;
  isSouth: boolean;
  // LB-only flags
  isNearGarden: boolean;
  // Calculated values (common)
  adjustPriceLocation?: number;
  standardPrice?: number;
  totalAppraisalValue?: number;
  totalAppraisalValueRounded?: number;
  forceSellingPrice?: number;
  /** Per-unit TOTAL baht (rate x usable area, rounded to 1000), not a per-sq.m. rate. */
  coverageAmount?: number;
  // Condo-only calculated
  priceIncrementPerFloor?: number;
  // LB-only calculated
  landIncreaseDecreaseAmount?: number;
  landAreaDifference?: number;
}

// ─── Unit price import (Excel) ────────────────────────────────────────────────

export type UnitPriceSource = 'Calculated' | 'Imported';

export interface UnitPriceSourceInfo {
  source: UnitPriceSource;
  fileName: string | null;
  importedAt: string | null;
  importedBy: string | null;
  /** Units that currently hold a price, whichever way it got there. */
  pricedUnitCount: number;
  /** Sum of the rounded appraisal values. null when no unit is priced (never 0). */
  totalAppraisalValueRounded?: number | null;
  /** Sum of the force-selling prices. Same null rule. */
  totalForceSellingPrice?: number | null;
}

export type UnitPriceImportErrorCode =
  | 'MissingHeader'
  | 'UnitNotFound'
  | 'AmbiguousMatch'
  | 'DuplicateUnit'
  | 'InvalidNumber'
  | 'MissingAppraisalValue'
  | 'MissingPrice';

export interface UnitPriceImportTotals<T = number> {
  appraisalValue: T;
  forceSellingPrice: T;
  coverageAmount: T;
}

export interface UnitPriceImportPreview {
  fileName: string;
  projectType: 'Condo' | 'LandAndBuilding' | 'Land';
  rowCount: number;
  matchedCount: number;
  matchedByPrimaryKey: number;
  matchedBySecondaryKey: number;
  unitsInProject: number;
  errors: { rowNumber: number; key: string | null; code: string; message: string }[];
  attributeDiffs: {
    rowNumber: number;
    key: string;
    column: string;
    systemValue: string | null;
    fileValue: string | null;
  }[];
  unitsMissingFromFile: { projectUnitId: string; key: string | null }[];
  rows: {
    rowNumber: number;
    key: string;
    projectUnitId: string | null;
    previousAppraisalValue: number | null;
    newAppraisalValue: number | null;
  }[];
  totals: UnitPriceImportTotals;
  sheetTotals: UnitPriceImportTotals<number | null> | null;
  sheetTotalsMatch: boolean | null;
  canImport: boolean;
}

/** Request shape for saving location flags on unit prices. */
export interface ProjectUnitPriceFlagData {
  projectUnitId: string;
  isCorner: boolean;
  isEdge: boolean;
  isOther: boolean;
  /** Condo-only — defaults to false for LandAndBuilding */
  isPoolView: boolean;
  /** Condo-only — defaults to false for LandAndBuilding */
  isSouth: boolean;
  /** LandAndBuilding-only — defaults to false for Condo */
  isNearGarden: boolean;
}

// ─── ProjectPricingAssumption ─────────────────────────────────────────────────

/** Per-model pricing assumption. StandardLandPrice is LandAndBuilding-only. */
export interface ProjectModelAssumption {
  projectModelId: string;
  modelType?: string;
  modelDescription?: string;
  usableAreaFrom?: number;
  usableAreaTo?: number;
  pricingAnalysisId?: string;
  pricingAnalysisStatus?: string;
  finalAppraisedValue?: number;
  /** LandAndBuilding-only */
  standardLandPrice?: number;
  coverageAmount?: number;
  fireInsuranceCode?: string;
  /** Condo-only */
  towerName?: string;
}

/**
 * Unified pricing assumption for both Condo and LandAndBuilding.
 * Condo-only: poolViewAdjustment, southAdjustment, floorIncrementEveryXFloor, floorIncrementAmount.
 * LB-only: nearGardenAdjustment, landIncreaseDecreaseRate.
 */
export interface ProjectPricingAssumption {
  id: string;
  projectId: string;
  projectType: string;
  locationMethod?: string;
  // Common adjustments
  cornerAdjustment?: number;
  edgeAdjustment?: number;
  otherAdjustment?: number;
  forceSalePercentage?: number;
  /** What the BE applies when the saved percentage is null or outside 0..100. */
  systemDefaultForceSalePercentage?: number;
  // Condo-only
  poolViewAdjustment?: number;
  southAdjustment?: number;
  floorIncrementEveryXFloor?: number;
  floorIncrementAmount?: number;
  // LandAndBuilding-only
  nearGardenAdjustment?: number;
  landIncreaseDecreaseRate?: number;
  // Per-model assumptions
  modelAssumptions: ProjectModelAssumption[];
}

// ─── ProjectLand (LandAndBuilding only) ──────────────────────────────────────

export interface ProjectLandTitle {
  id?: string;
  titleNumber: string;
  titleType: string;
  bookNumber?: string;
  pageNumber?: string;
  landParcelNumber?: string;
  surveyNumber?: string;
  mapSheetNumber?: string;
  rawang?: string;
  aerialMapName?: string;
  aerialMapNumber?: string;
  rai?: number;
  ngan?: number;
  squareWa?: number;
  boundaryMarkerType?: string;
  boundaryMarkerRemark?: string;
  documentValidationResultType?: string;
  isMissingFromSurvey?: boolean;
  governmentPricePerSqWa?: number;
  governmentPrice?: number;
  remark?: string;
}

/**
 * LandAndBuilding-only aggregate — project land details.
 * Mirrors GetProjectLandResult from the backend (FK is now projectId not appraisalId).
 */
export interface ProjectLand {
  id: string;
  projectId: string;
  propertyName?: string;
  landDescription?: string;
  latitude?: number;
  longitude?: number;
  subDistrict?: string;
  district?: string;
  province?: string;
  landOffice?: string;
  ownerName?: string;
  isOwnerVerified?: boolean;
  obligationType?: string[];
  mortgageDetails?: string;
  obligationDetails?: string;
  isLandLocationVerified?: boolean;
  landCheckMethodType?: string[];
  landCheckMethodTypeOther?: string;
  landLocationRemark?: string;
  street?: string;
  soi?: string;
  distanceFromMainRoad?: number;
  village?: string;
  addressLocation?: string;
  landShapeType?: string;
  urbanPlanningType?: string;
  urbanPlanningColor?: string;
  urbanPlanningColorOther?: string;
  landZoneType?: string[];
  landZoneTypeOther?: string;
  environmentType?: string[];
  environmentTypeOther?: string;
  plotLocationType?: string[];
  plotLocationTypeOther?: string;
  landFillType?: string;
  landFillTypeOther?: string;
  landFillPercent?: number;
  soilLevel?: number;
  carriagewayWidth?: number;
  rightOfWayWidth?: number;
  numberOfLanes?: number;
  roadFrontage?: number;
  numberOfSidesFacingRoad?: number;
  roadPassInFrontOfLand?: string;
  landAccessibilityType?: string;
  landAccessibilityRemark?: string;
  roadSurfaceType?: string;
  roadSurfaceTypeOther?: string;
  hasElectricity?: boolean;
  electricityDistance?: number;
  publicUtilityType?: string[];
  publicUtilityTypeOther?: string;
  landUseType?: string[];
  landUseTypeOther?: string;
  landEntranceExitType?: string[];
  landEntranceExitTypeOther?: string;
  transportationAccessType?: string[];
  transportationAccessTypeOther?: string;
  propertyAnticipationType?: string;
  propertyAnticipationTypeOther?: string;
  developmentSuitabilityType?: string;
  isExpropriated?: boolean;
  expropriationRemark?: string;
  isInExpropriationLine?: boolean;
  expropriationLineRemark?: string;
  royalDecree?: string;
  isEncroached?: boolean;
  encroachmentRemark?: string;
  encroachmentArea?: number;
  isLandlocked?: boolean;
  landlockedRemark?: string;
  isForestBoundary?: boolean;
  forestBoundaryRemark?: string;
  otherLegalLimitations?: string;
  evictionType?: string[];
  evictionTypeOther?: string;
  evictionRemark?: string;
  allocationType?: string;
  northAdjacentArea?: string;
  northBoundaryLength?: number;
  southAdjacentArea?: string;
  southBoundaryLength?: number;
  eastAdjacentArea?: string;
  eastBoundaryLength?: number;
  westAdjacentArea?: string;
  westBoundaryLength?: number;
  pondArea?: number;
  pondDepth?: number;
  hasBuilding?: boolean;
  hasBuildingOther?: string;
  remark?: string;
  totalLandAreaInSqWa: number;
  titles: ProjectLandTitle[];
}

// ─── Unit Listing Summary ─────────────────────────────────────────────────────

export interface UnitListingSummary {
  towers: string[];
  models: string[];
  totalUnits: number;
}
