import { isCondo } from '@/features/blockProject/types';
import type {
  BlockUnit,
  FieldValue,
  OverrideField,
  ProjectType,
  UnitPayload,
  UnitSale,
  UnitValues,
} from '../types';

export const EMPTY_VALUES: UnitValues = {
  projectName: null,
  roomNumber: null,
  condoRegistrationNumber: null,
  floorNumber: null,
  usableArea: null,
  buildingNumber: null,
  buildingRegisterNumber: null,
  buildingNumberOfFloors: null,
  plotNumber: null,
  houseNumber: null,
  landArea: null,
  numberOfFloors: null,
};

const NUMERIC_FIELDS: readonly OverrideField[] = [
  'usableArea',
  'landArea',
  'buildingNumberOfFloors',
  'numberOfFloors',
];

export const isNumericField = (f: OverrideField) => NUMERIC_FIELDS.includes(f);

const CONDO_FIELDS: readonly OverrideField[] = [
  'roomNumber',
  'condoRegistrationNumber',
  'floorNumber',
  'buildingNumber',
  'projectName',
  'buildingRegisterNumber',
  'usableArea',
  'buildingNumberOfFloors',
];

const LAND_FIELDS: readonly OverrideField[] = [
  'plotNumber',
  'houseNumber',
  'landArea',
  'usableArea',
  'numberOfFloors',
  'projectName',
];

/** The columns (in display order) that apply to a project type. */
export const columnsFor = (projectType: ProjectType): readonly OverrideField[] =>
  isCondo(projectType) ? CONDO_FIELDS : LAND_FIELDS;

/** Unit identity: a bulk edit would give every selected unit the same value, which the book's lookup key forbids. */
const KEY_FIELDS: readonly OverrideField[] = [
  'roomNumber',
  'condoRegistrationNumber',
  'plotNumber',
  'houseNumber',
];

export const bulkColumnsFor = (projectType: ProjectType): readonly OverrideField[] =>
  columnsFor(projectType).filter(f => !KEY_FIELDS.includes(f));

/** What LOS gets for this field: the override when there is one, else the book. */
export const effectiveValue = (unit: BlockUnit, f: OverrideField): FieldValue =>
  unit.override[f] ?? unit.book[f];

export const isOverridden = (unit: BlockUnit, f: OverrideField): boolean =>
  unit.override[f] != null;

export const hasAnyOverride = (unit: BlockUnit): boolean =>
  (Object.keys(unit.override) as OverrideField[]).some(f => unit.override[f] != null);

export const saleOf = (unit: BlockUnit): UnitSale => ({
  isSold: unit.isSold,
  purchaseBy: unit.purchaseBy,
  loanBankName: unit.loanBankName,
});

/** Longest text the server accepts for the fields that have a limit. */
export const MAX_LENGTH: Partial<Record<OverrideField, number>> = {
  roomNumber: 50,
  condoRegistrationNumber: 100,
  buildingNumber: 200,
  floorNumber: 10,
  buildingRegisterNumber: 100,
  plotNumber: 100,
  houseNumber: 100,
  projectName: 500,
};

/** Longest bank name the server accepts (checked by `unitSaleSchema`). */
export const MAX_BANK_LENGTH = 200;

const WHOLE_NUMBER = /^\d+$/;
const DECIMAL = /^\d+(\.\d+)?$/;
const FLOOR_FIELDS: readonly OverrideField[] = ['numberOfFloors', 'buildingNumberOfFloors'];

/**
 * Text typed in an input -> the field's value. Blank is null; anything the server would refuse is
 * `undefined` (as the server checks it: areas above 0, floor counts whole numbers 1-9999, text
 * within MAX_LENGTH). The
 * inputs are plain text so "32,5" reaches here as typed instead of being reported as blank.
 */
export const parseInput = (f: OverrideField, raw: string): FieldValue | undefined => {
  const text = raw.trim();
  if (!text) return null;
  if (!isNumericField(f)) return text.length <= (MAX_LENGTH[f] ?? Infinity) ? text : undefined;
  if (FLOOR_FIELDS.includes(f)) {
    const n = WHOLE_NUMBER.test(text) ? Number(text) : NaN;
    return n >= 1 && n <= 9999 ? n : undefined;
  }
  const n = DECIMAL.test(text) ? Number(text) : NaN;
  return n > 0 ? n : undefined;
};

/**
 * One unit's PUT entry. The endpoint replaces the listed unit's override wholesale, so the fields
 * the caller did not touch must travel along with their current value: starting from the unit's
 * own override and laying the patch over it is what keeps a bulk edit from wiping the rest.
 */
export const buildPayloadUnit = (
  unit: BlockUnit,
  overridePatch: Partial<UnitValues> = {},
  salePatch: Partial<UnitSale> = {},
): UnitPayload => ({
  projectUnitId: unit.projectUnitId,
  // A sale-only edit sends no override at all, so it cannot overwrite one written meanwhile.
  override: Object.keys(overridePatch).length === 0 ? null : { ...unit.override, ...overridePatch },
  // An empty patch sends no sale at all: the server then leaves the sale status as it is.
  sale: Object.keys(salePatch).length === 0 ? null : { ...saleOf(unit), ...salePatch },
});

export interface UnitGroup {
  key: string;
  /** Tower (condo) or model (land); null when the book has none. */
  name: string | null;
  units: BlockUnit[];
}

/** Units in book order, grouped by tower (condo) or model (land and building). */
export const groupUnits = (units: BlockUnit[], projectType: ProjectType): UnitGroup[] => {
  const groups = new Map<string, UnitGroup>();
  for (const u of [...units].sort((a, b) => a.sequenceNumber - b.sequenceNumber)) {
    const name = (isCondo(projectType) ? u.towerName : u.modelType) ?? null;
    const key = name ?? '';
    const g = groups.get(key) ?? { key, name, units: [] };
    g.units.push(u);
    groups.set(key, g);
  }
  return [...groups.values()];
};

/** What names a unit in titles and messages: its registered number (condo), room or plot, else its order number. */
export const unitLabelOf = (unit: BlockUnit, projectType: ProjectType): string => {
  const keys: OverrideField[] = isCondo(projectType)
    ? ['condoRegistrationNumber', 'roomNumber']
    : ['plotNumber'];
  for (const f of keys) {
    const v = effectiveValue(unit, f);
    if (v != null && v !== '') return String(v);
  }
  return `#${unit.sequenceNumber}`;
};

/** Table columns: checkbox, #, the type's field columns, sold, purchase by, bank, actions. */
export const columnCountFor = (fieldColumns: number) => fieldColumns + 6;

export type FieldLabelKey = OverrideField | 'condoProjectName';

/** The i18n key (under `fields`) for a field: a condo's project is a "condominium", a village's is not. */
export const fieldLabelKey = (f: OverrideField, projectType: ProjectType): FieldLabelKey =>
  f === 'projectName' && isCondo(projectType) ? 'condoProjectName' : f;
