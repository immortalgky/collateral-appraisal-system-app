import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { lookupErrorText } from './lookupErrorText';

const t = i18n.getFixedT('en', 'blockUnitMaintenance');
const http = (status: number, detail?: string) => ({
  isAxiosError: true,
  response: { status, data: { detail } },
});

describe('lookupErrorText', () => {
  it('uses our own text for every status, never the server detail', () => {
    expect(lookupErrorText(http(404), t)).toBe(t('errors.notFound'));
    expect(lookupErrorText(http(403), t)).toBe(t('errors.noAccess'));
    expect(lookupErrorText(http(400, 'Appraisal is not a block book'), t)).toBe(
      t('errors.notBlockBook'),
    );
    expect(lookupErrorText(http(500), t)).toBe(t('errors.loadFailed'));
  });
});
