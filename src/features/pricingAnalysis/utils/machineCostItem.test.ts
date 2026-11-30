import { describe, expect, it } from 'vitest';
import { buildMachineryFormDefaults } from '../adapters/initializeCostMachineForm';
import type { MachineryRowFormType } from '../schemas/costMachineForm';
import { toSaveMachineCostItem } from './machineCostItem';

const machine = (over = {}) => ({
  appraisalPropertyId: 'p1',
  quantity: 1,
  machineName: 'Press',
  registrationNumber: null,
  manufacturer: null,
  conditionUse: '01',
  yearOfManufacture: 0,
  isPriceCertified: true,
  ...over,
});
const row = (over: Partial<MachineryRowFormType> = {}): MachineryRowFormType => ({
  id: 'r1',
  appraisalPropertyId: 'p1',
  machine: machine(),
  rcn: 1000,
  lifeSpan: 10,
  durationInUse: 0,
  residualLifeSpan: 10,
  conditionFactor: 1,
  physicalDeterioration: 1,
  functionalObsolescence: 1,
  economicObsolescence: 1,
  fmv: 1000,
  insuranceValue: 90,
  marketDemand: 'Y',
  notes: '',
  ...over,
});

describe('toSaveMachineCostItem', () => {
  it('sends an open row as it is', () => {
    expect(toSaveMachineCostItem(row(), 0)).toMatchObject({
      displaySequence: 1,
      fairMarketValue: 1000,
      insuranceValue: 90,
      rcnReplacementCost: 1000,
    });
  });

  it('a locked row sends no FMV but keeps its RCN and its insurance override', () => {
    for (const locked of [machine({ isPriceCertified: false }), machine({ conditionUse: '03' })]) {
      expect(toSaveMachineCostItem(row({ machine: locked }), 2)).toMatchObject({
        displaySequence: 3,
        fairMarketValue: null,
        rcnReplacementCost: 1000,
        insuranceValue: 90,
      });
    }
  });

  it('a cleared box is null, never 0', () => {
    expect(toSaveMachineCostItem(row({ insuranceValue: null }), 0).insuranceValue).toBeNull();
    expect(toSaveMachineCostItem(row({ insuranceValue: undefined }), 0).insuranceValue).toBeNull();
  });

  it('lock, save, unlock: the stored override comes back on the row', () => {
    const locked = toSaveMachineCostItem(row({ machine: machine({ isPriceCertified: false }) }), 0);
    const reloaded = buildMachineryFormDefaults(
      [machine({ isPriceCertified: true })],
      [{ ...locked, id: 'r1', propertyName: null } as never],
    );
    expect(reloaded[0].insuranceValue).toBe(90);
  });
});
