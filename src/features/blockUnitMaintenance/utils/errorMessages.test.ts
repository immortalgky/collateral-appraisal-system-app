import { describe, expect, it } from 'vitest';
import { errorMessages } from './errorMessages';

const err = (data: unknown) => ({ response: { status: 400, data } });

describe('errorMessages', () => {
  it('shows the row messages and never the generic detail', () => {
    const e = err({
      detail: 'The uploaded file contains 2 row error(s)',
      rowErrors: [
        { row: 3, message: 'Row 3: duplicate' },
        { row: null, message: 'Unit 5: bad' },
      ],
    });
    expect(errorMessages(e, 'fallback')).toEqual(['Row 3: duplicate', 'Unit 5: bad']);
  });

  it('falls back to detail when there are no row errors', () => {
    expect(errorMessages({ apiError: { detail: 'Boom' } }, 'fallback')).toEqual(['Boom']);
    expect(errorMessages(err({ rowErrors: [] }), 'fallback')).toEqual(['fallback']);
  });
});
