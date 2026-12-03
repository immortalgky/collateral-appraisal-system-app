import { describe, expect, it } from 'vitest';
import {
  composeMachineRegistration,
  countMachines,
  isRangeOutOfOrder,
  machineQuantityLocked,
  parseMachineRegistration,
} from './machineRegistration';

describe('parseMachineRegistration', () => {
  it('splits a single machine', () => {
    expect(parseMachineRegistration('41-310-306-0001')).toEqual({
      mode: 'single',
      prefix: '41-310-306',
      start: '0001',
      end: '',
    });
  });

  it('splits a run of machines', () => {
    expect(parseMachineRegistration('41-310-306-0001-0010')).toEqual({
      mode: 'multiple',
      prefix: '41-310-306',
      start: '0001',
      end: '0010',
    });
  });

  it('keeps an older format whole', () => {
    for (const old of ['11-0518/2559', 'สบ-0214/2564', 'R-1000-2569', '41-310-306-1'])
      expect(parseMachineRegistration(old)).toEqual({
        mode: 'legacy',
        prefix: old,
        start: '',
        end: '',
      });
  });

  it('reads blank as an empty single', () => {
    for (const blank of ['', '  ', null, undefined])
      expect(parseMachineRegistration(blank)).toEqual({
        mode: 'single',
        prefix: '',
        start: '',
        end: '',
      });
  });
});

describe('composeMachineRegistration', () => {
  it('round-trips every pattern value', () => {
    for (const v of ['41-310-306-0001', '41-310-306-0001-0010'])
      expect(composeMachineRegistration(parseMachineRegistration(v))).toBe(v);
  });

  it('gives the legacy text back as it was', () => {
    expect(composeMachineRegistration(parseMachineRegistration('11-0518/2559'))).toBe(
      '11-0518/2559',
    );
  });

  it('writes nothing for a half-typed number', () => {
    const base = { prefix: '41-310-306', start: '0001', end: '' };
    expect(composeMachineRegistration({ ...base, mode: 'multiple' })).toBe('');
    expect(composeMachineRegistration({ ...base, mode: 'single', start: '01' })).toBe('');
    expect(composeMachineRegistration({ ...base, mode: 'single', prefix: '41-310' })).toBe('');
  });
});

describe('countMachines and range order', () => {
  it('counts one for a single number and end - start + 1 for a run', () => {
    expect(countMachines('41-310-306-0001')).toBe(1);
    expect(countMachines('41-310-306-0001-0010')).toBe(10);
  });

  it('has no count for blank, legacy, or an end at or below the start', () => {
    for (const v of ['', '11-0518/2559', '41-310-306-0010-0010', '41-310-306-0010-0002'])
      expect(countMachines(v)).toBeNull();
  });

  it('flags only a run whose end is not above its start', () => {
    expect(isRangeOutOfOrder('41-310-306-0010-0010')).toBe(true);
    expect(isRangeOutOfOrder('41-310-306-0010-0002')).toBe(true);
    expect(isRangeOutOfOrder('41-310-306-0001-0002')).toBe(false);
    expect(isRangeOutOfOrder('41-310-306-0001')).toBe(false);
    expect(isRangeOutOfOrder('11-0518/2559')).toBe(false);
    expect(isRangeOutOfOrder('')).toBe(false);
  });
});

describe('machineQuantityLocked', () => {
  const locked = (
    registrationStatus: boolean,
    registrationNumber: string,
    quantity: unknown,
    field = 'quantity',
  ) =>
    (machineQuantityLocked(field) as (v: Record<string, unknown>) => boolean)({
      registrationStatus,
      registrationNumber,
      [field]: quantity,
    });

  it('locks a registered machine whose quantity is the count its number gives', () => {
    expect(locked(true, '41-310-306-0001', 1)).toBe(true);
    expect(locked(true, '41-310-306-0001-0010', 10)).toBe(true);
    expect(locked(true, '41-310-306-0001-0010', '10')).toBe(true);
  });

  it('leaves a stored quantity that disagrees with its number free to correct', () => {
    expect(locked(true, '41-310-306-0001', 5)).toBe(false);
    expect(locked(true, '41-310-306-0001-0010', 3)).toBe(false);
    expect(locked(true, '41-310-306-0001', null)).toBe(false);
    expect(locked(true, '41-310-306-0001', '')).toBe(false);
  });

  it('is free when unregistered, blank, non-standard or out of order', () => {
    expect(locked(false, '41-310-306-0001', 1)).toBe(false);
    expect(locked(true, '', 1)).toBe(false);
    expect(locked(true, '11-0518/2559', 1)).toBe(false);
    expect(locked(true, '41-310-306-0010-0002', 1)).toBe(false);
  });

  it('reads the quantity field it is given, and re-evaluates when it changes', () => {
    expect(locked(true, '41-310-306-0001', 1, 'numberOfMachine')).toBe(true);
    expect(machineQuantityLocked('numberOfMachine').deps).toContain('numberOfMachine');
  });
});
