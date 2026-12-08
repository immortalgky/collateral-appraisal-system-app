import type { TFunction } from 'i18next';
import { isAxiosError } from '@/shared/utils/errorUtils';

/**
 * 404 = no such number; 400 = not a block book, or not Completed (our text, not the server's English). Anything
 * else (network, 5xx) is a plain load failure, not a verdict on the number.
 */
export const lookupErrorText = (err: unknown, t: TFunction<'blockUnitMaintenance'>): string => {
  const status = isAxiosError(err) ? err.response?.status : undefined;
  if (status === 403) return t('errors.noAccess');
  if (status === 404) return t('errors.notFound');
  if (status === 400) return t('errors.notBlockBook');
  return t('errors.loadFailed');
};
