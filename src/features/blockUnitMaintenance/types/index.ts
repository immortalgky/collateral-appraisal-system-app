import type { ProjectType } from '@/features/blockProject/types';

export type { ProjectType };

export type PurchaseMethod = 'Cash' | 'Loan';

/**
 * The twelve fields LOS can read from the book and an admin can override per unit. Which ones apply
 * depends on the project type (see `columnsFor`).
 */
export type OverrideField =
  | 'projectName'
  | 'roomNumber'
  | 'condoRegistrationNumber'
  | 'floorNumber'
  | 'usableArea'
  | 'buildingNumber'
  | 'buildingRegisterNumber'
  | 'buildingNumberOfFloors'
  | 'plotNumber'
  | 'houseNumber'
  | 'landArea'
  | 'numberOfFloors';

/** Areas and floor counts are numbers; everything else (room, floor label, plot…) is text. */
export type FieldValue = string | number | null;
export type UnitValues = Record<OverrideField, FieldValue>;

export interface UnitSale {
  isSold: boolean;
  purchaseBy: PurchaseMethod | null;
  loanBankName: string | null;
}

export interface BlockUnit extends UnitSale {
  projectUnitId: string;
  sequenceNumber: number;
  towerName: string | null;
  modelType: string | null;
  /** What the book says. */
  book: UnitValues;
  /** What an admin has changed; null = use the book. */
  override: UnitValues;
}

export interface BlockBook {
  appraisalId: string;
  appraisalNumber: string;
  projectType: ProjectType;
  projectName: string | null;
  developer: string | null;
  status: string;
  totalUnits: number;
  soldUnits: number;
  units: BlockUnit[];
}

// ─── Write payload (PUT /units) ───────────────────────────────────────────────

export interface UnitPayload {
  projectUnitId: string;
  /** `null` keeps the unit's current overrides (a sale-only edit); an object replaces them all. */
  override: UnitValues | null;
  /** `null` leaves the unit's sale status unchanged. */
  sale: UnitSale | null;
}

// ─── Excel ────────────────────────────────────────────────────────────────────

export interface ExcelChange {
  projectUnitId: string;
  sequenceNumber: number;
  unitLabel: string;
  field: string;
  from: string | null;
  to: string | null;
}

export interface ExcelRowError {
  row: number | null;
  message: string;
}

export interface ExcelPreview {
  changes: ExcelChange[];
  errors: ExcelRowError[];
}

export interface ExcelApplyResult {
  changedUnits: number;
  changedFields: number;
}

// ─── History ──────────────────────────────────────────────────────────────────

export interface UnitHistoryEntry {
  field: string;
  oldValue: string | null;
  newValue: string | null;
  changedBy: string | null;
  changedOn: string;
  /** "Screen" | "Upload" | "Clear" */
  source: string;
}
