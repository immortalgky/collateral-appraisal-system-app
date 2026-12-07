import axios from 'axios';

/**
 * The global retry rule (rationale: the `retry` comment in app/queryClient.ts). `maxRetries` lets a caller keep the rule but retry less.
 */
export function shouldRetry(failureCount: number, error: unknown, maxRetries = 2): boolean {
  // Both shapes of "we stopped this on purpose": the raw axios cancellation, and the one
  // blobTransfer translates it into so screens can tell a cancelled transfer from a failed
  // one. No transfer sits in a queryFn today, so the second arm is a guard against the next
  // one that does rather than a live path. Matched by name on purpose: importing the class
  // from blobTransfer would close a cycle back through axiosInstance.
  if (axios.isCancel(error) || (error as Error)?.name === 'TransferCancelledError') return false;

  const RETRYABLE_4XX = [408, 425, 429];
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  if (status !== undefined && status >= 400 && status < 500 && !RETRYABLE_4XX.includes(status))
    return false;

  return failureCount < maxRetries;
}
