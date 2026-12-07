import { describe, expect, it } from 'vitest';
import { unitSaleSchema } from '../schemas';
import type { BlockUnit } from '../types';
import {
  buildPayloadUnit,
  bulkColumnsFor,
  columnsFor,
  EMPTY_VALUES,
  effectiveValue,
  fieldLabelKey,
  groupUnits,
  parseInput,
  unitLabelOf,
} from './units';

const unit = (over: Partial<BlockUnit> = {}): BlockUnit => ({
  projectUnitId: 'u1',
  sequenceNumber: 1,
  towerName: 'A',
  modelType: null,
  book: { ...EMPTY_VALUES, roomNumber: '101', floorNumber: '1', usableArea: 30 },
  override: { ...EMPTY_VALUES, usableArea: 32, projectName: 'New Name' },
  isSold: true,
  purchaseBy: 'Cash',
  loanBankName: null,
  ...over,
});

describe('buildPayloadUnit (bulk merge)', () => {
  it('lays the dialog values over the unit override and keeps the fields it did not fill', () => {
    const payload = buildPayloadUnit(unit(), { buildingRegisterNumber: 'REG-9' });
    expect(payload.override).toEqual({
      ...EMPTY_VALUES,
      usableArea: 32, // existing override survives
      projectName: 'New Name', // existing override survives
      buildingRegisterNumber: 'REG-9', // the patch
    });
  });

  it('lets the patch win over an existing override of the same field', () => {
    expect(buildPayloadUnit(unit(), { usableArea: 40 }).override?.usableArea).toBe(40);
  });

  it('sends sale null (leave unchanged) when the dialog sets no sale field', () => {
    const payload = buildPayloadUnit(unit(), { usableArea: 40 });
    expect(payload.sale).toBeNull();
    expect(payload.override).toEqual({ ...unit().override, usableArea: 40 }); // field edit: merged, full
  });

  it('merges a sale patch over the current sale and leaves the override alone', () => {
    const payload = buildPayloadUnit(unit(), {}, { purchaseBy: 'Loan', loanBankName: 'KBank' });
    expect(payload.sale).toEqual({ isSold: true, purchaseBy: 'Loan', loanBankName: 'KBank' });
    expect(payload.override).toBeNull(); // sale-only: the server keeps the current overrides
  });

  it('applies the same patch to every selected unit independently', () => {
    const a = unit({ projectUnitId: 'a', override: { ...EMPTY_VALUES, landArea: 1 } });
    const b = unit({ projectUnitId: 'b', override: { ...EMPTY_VALUES, houseNumber: 'H2' } });
    const [pa, pb] = [a, b].map(u => buildPayloadUnit(u, { numberOfFloors: 2 }));
    expect(pa.override).toMatchObject({ landArea: 1, houseNumber: null, numberOfFloors: 2 });
    expect(pb.override).toMatchObject({ landArea: null, houseNumber: 'H2', numberOfFloors: 2 });
  });
});

describe('unit helpers', () => {
  it('shows the override over the book, and the book where there is none', () => {
    expect(effectiveValue(unit(), 'usableArea')).toBe(32);
    expect(effectiveValue(unit(), 'roomNumber')).toBe('101');
  });

  it('parses input: blank clears, anything the server would refuse is rejected', () => {
    expect(parseInput('roomNumber', '  ')).toBeNull();
    expect(parseInput('roomNumber', ' 12A ')).toBe('12A');
    expect(parseInput('usableArea', '35.5')).toBe(35.5);
    for (const bad of ['abc', '-1', '0', '32,5', '1e3'])
      expect(parseInput('usableArea', bad)).toBeUndefined();
    expect(parseInput('landArea', '0')).toBeUndefined();
    expect(parseInput('numberOfFloors', '3')).toBe(3);
    for (const bad of ['0', '2.5', '10000', 'x'])
      expect(parseInput('buildingNumberOfFloors', bad)).toBeUndefined();
  });

  it('keeps unique keys out of the bulk dialog', () => {
    expect(bulkColumnsFor('U')).not.toContain('roomNumber');
    expect(bulkColumnsFor('LB')).not.toContain('plotNumber');
  });

  it('groups condo units by tower and land units by model, in book order', () => {
    const units = [
      unit({ projectUnitId: '2', sequenceNumber: 2, towerName: 'B', modelType: 'M1' }),
      unit({ projectUnitId: '1', sequenceNumber: 1, towerName: 'A', modelType: 'M1' }),
      unit({ projectUnitId: '3', sequenceNumber: 3, towerName: 'A', modelType: 'M2' }),
    ];
    expect(groupUnits(units, 'U').map(g => [g.name, g.units.map(u => u.projectUnitId)])).toEqual([
      ['A', ['1', '3']],
      ['B', ['2']],
    ]);
    expect(groupUnits(units, 'LB').map(g => g.name)).toEqual(['M1', 'M2']);
  });
});

describe('unitSaleSchema', () => {
  it('requires a method when sold and a bank for a loan', () => {
    const ok = (s: object) => unitSaleSchema.safeParse(s).success;
    expect(ok({ isSold: true, purchaseBy: null, loanBankName: null })).toBe(false);
    expect(ok({ isSold: true, purchaseBy: 'Loan', loanBankName: ' ' })).toBe(false);
    expect(ok({ isSold: true, purchaseBy: 'Loan', loanBankName: 'KBank' })).toBe(true);
    expect(ok({ isSold: true, purchaseBy: 'Cash', loanBankName: null })).toBe(true);
    expect(ok({ isSold: false, purchaseBy: null, loanBankName: null })).toBe(true);
  });
});

describe('condo number fields', () => {
  it('shows room, registered unit and building as separate condo columns', () => {
    expect(columnsFor('U')).toEqual(
      expect.arrayContaining(['roomNumber', 'condoRegistrationNumber', 'buildingNumber']),
    );
    expect(columnsFor('LB')).not.toContain('buildingNumber');
  });

  it('keeps both room numbers out of the bulk dialog but offers the building', () => {
    expect(bulkColumnsFor('U')).toContain('buildingNumber');
    expect(bulkColumnsFor('U')).not.toContain('condoRegistrationNumber');
    expect(bulkColumnsFor('U')).not.toContain('roomNumber');
  });

  it('applies the server length limits: blank clears, over the limit is refused', () => {
    expect(parseInput('roomNumber', '')).toBeNull();
    expect(parseInput('roomNumber', 'x'.repeat(50))).toBe('x'.repeat(50));
    expect(parseInput('roomNumber', 'x'.repeat(51))).toBeUndefined();
    expect(parseInput('condoRegistrationNumber', 'x'.repeat(101))).toBeUndefined();
    expect(parseInput('buildingNumber', 'x'.repeat(200))).toBe('x'.repeat(200));
    expect(parseInput('buildingNumber', 'x'.repeat(201))).toBeUndefined();
  });

  it('names a condo unit by its effective registered number, then room, then order number', () => {
    const u = unit({
      sequenceNumber: 7,
      book: { ...EMPTY_VALUES, roomNumber: '101' },
      override: { ...EMPTY_VALUES, condoRegistrationNumber: 'REG-5' },
    });
    expect(unitLabelOf(u, 'U')).toBe('REG-5');
    expect(unitLabelOf({ ...u, override: EMPTY_VALUES }, 'U')).toBe('101');
    expect(unitLabelOf({ ...u, book: EMPTY_VALUES, override: EMPTY_VALUES }, 'U')).toBe('#7');
  });
});

describe('condo column order and labels', () => {
  it('orders the condo columns as the bank reads them', () => {
    expect(columnsFor('U')).toEqual([
      'roomNumber',
      'condoRegistrationNumber',
      'floorNumber',
      'buildingNumber',
      'projectName',
      'buildingRegisterNumber',
      'usableArea',
      'buildingNumberOfFloors',
    ]);
  });

  it('calls a condo project a condominium, and a village project a project', () => {
    expect(fieldLabelKey('projectName', 'U')).toBe('condoProjectName');
    expect(fieldLabelKey('projectName', 'LB')).toBe('projectName');
    expect(fieldLabelKey('roomNumber', 'U')).toBe('roomNumber');
  });
});
