import { afterEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { renderHook } from '@testing-library/react';
import { useFieldLabel, useFieldValue } from './useFieldLabel';

// Property names exactly as the history and Excel endpoints send them.
const BACKEND_FIELDS = [
  'RoomNumber',
  'CondoRegistrationNumber',
  'FloorNumber',
  'BuildingNumber',
  'BuildingRegisterNumber',
  'BuildingNumberOfFloors',
  'UsableArea',
  'ProjectName',
  'IsSold',
  'PurchaseBy',
  'LoanBankName',
];

describe('useFieldLabel', () => {
  afterEach(() => i18n.changeLanguage('en'));

  it.each(['en', 'th'])('labels every backend field name in %s, none raw', async lng => {
    await i18n.changeLanguage(lng);
    const { result } = renderHook(() => useFieldLabel('U'));
    for (const field of BACKEND_FIELDS) {
      const label = result.current(field);
      expect(label, field).not.toBe(field);
      expect(label, field).not.toMatch(/^fields\./);
    }
  });

  it('calls a condo project a condominium in Thai, and a village project a project', async () => {
    await i18n.changeLanguage('th');
    expect(renderHook(() => useFieldLabel('U')).result.current('ProjectName')).toBe('ชื่ออาคารชุด');
    expect(renderHook(() => useFieldLabel('LB')).result.current('ProjectName')).toBe('ชื่อโครงการ');
  });

  it('shows an unknown field as the server sent it', () => {
    expect(renderHook(() => useFieldLabel('U')).result.current('Mystery')).toBe('Mystery');
  });
});

describe('useFieldValue', () => {
  afterEach(() => i18n.changeLanguage('en'));

  it('translates sale values and leaves other values alone', async () => {
    await i18n.changeLanguage('en');
    const { result } = renderHook(() => useFieldValue());
    expect(result.current('IsSold', 'Yes')).toBe('Yes');
    expect(result.current('IsSold', 'No')).toBe('No');
    expect(result.current('IsSold', 'True')).toBe('Yes');
    expect(result.current('IsSold', 'false')).toBe('No');
    expect(result.current('PurchaseBy', 'Loan')).toBe('Loan');
    expect(result.current('RoomNumber', 'True')).toBe('True');
    await i18n.changeLanguage('th');
    expect(result.current('IsSold', 'Yes')).toBe('ใช่');
    expect(result.current('IsSold', 'No')).toBe('ไม่ใช่');
    expect(result.current('PurchaseBy', 'Cash')).toBe('เงินสด');
  });
});
