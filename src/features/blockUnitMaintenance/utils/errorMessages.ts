import { errorText } from '@/shared/utils/errorUtils';

/**
 * What to show for a failed write. A 400 from the bulk endpoints carries `rowErrors` (already
 * prefixed "Row N: …" / "Unit N: …") next to a generic `detail` that only counts them, so the
 * row messages win; `detail` is the fallback for any other failure.
 */
export const errorMessages = (err: unknown, fallback: string): string[] => {
  const rowErrors = (err as { response?: { data?: { rowErrors?: unknown } } } | null)?.response
    ?.data?.rowErrors;
  if (Array.isArray(rowErrors)) {
    const messages = rowErrors
      .map(e => (e as { message?: unknown } | null)?.message)
      .filter((m): m is string => typeof m === 'string' && m !== '');
    if (messages.length > 0) return messages;
  }
  return [errorText(err, fallback)];
};
