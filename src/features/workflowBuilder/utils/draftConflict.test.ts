import { describe, it, expect } from 'vitest';
import { toDraftConflict } from './draftConflict';

describe('toDraftConflict', () => {
  it('maps the 409 body from PUT …/schema', () => {
    expect(
      toDraftConflict({
        isSuccess: false,
        isConcurrencyConflict: true,
        errorMessage: 'Draft was modified by bkk.staff2 at 2026-10-07 10:15. Reload before saving.',
        currentUpdatedOn: '2026-10-07T10:15:00.1234567',
        updatedBy: 'bkk.staff2',
      }),
    ).toEqual({
      errorMessage: 'Draft was modified by bkk.staff2 at 2026-10-07 10:15. Reload before saving.',
      currentUpdatedOn: '2026-10-07T10:15:00.1234567',
      updatedBy: 'bkk.staff2',
    });
  });

  it('still yields a conflict when the rest of the body is missing', () => {
    expect(toDraftConflict({ isConcurrencyConflict: true })).toEqual({
      errorMessage: null,
      currentUpdatedOn: null,
      updatedBy: null,
    });
  });

  it('ignores bodies without the flag (validation 400/422 share the record shape)', () => {
    expect(
      toDraftConflict({ isSuccess: false, errorMessage: 'bad', validationErrors: [] }),
    ).toBeNull();
    expect(toDraftConflict({ isConcurrencyConflict: false })).toBeNull();
    expect(toDraftConflict(undefined)).toBeNull();
    expect(toDraftConflict('Conflict')).toBeNull();
  });
});
