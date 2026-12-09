import type { ValidationIssue } from '../types';
import { SERVER_ISSUES } from './issues';

/** Body of the 422 that save / create return when the schema is structurally invalid. */
export interface SaveValidationFailure {
  errorMessage: string | null;
  validationErrors: ValidationIssue[];
}

/**
 * Map a 422 response to its validation issues, or null for any other failure.
 * Keyed on the status: the same record shape comes back on 400 without issues.
 */
export function toSaveValidationFailure(
  status: number | undefined,
  body: unknown,
): SaveValidationFailure | null {
  if (status !== 422) return null;
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const raw = Array.isArray(b.validationErrors) ? b.validationErrors : [];
  return {
    errorMessage: typeof b.errorMessage === 'string' && b.errorMessage ? b.errorMessage : null,
    validationErrors: raw.filter(
      (e): e is ValidationIssue =>
        !!e && typeof e === 'object' && typeof (e as ValidationIssue).message === 'string',
    ),
  };
}

/** `errorMessage` / `error` / ProblemDetails `detail` from a 4xx body, for toasts; null when absent. */
export function bodyErrorMessage(err: unknown): string | null {
  const data = (err as { response?: { data?: unknown } })?.response?.data;
  const b = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const m = b.errorMessage ?? b.error ?? b.detail;
  return typeof m === 'string' && m ? m : null;
}

// a server code that mirrors a client lint code counts as the same issue (their English differs)
const MIRRORED = new Set(Object.values(SERVER_ISSUES).map(s => s.clientCode));
const issueKey = (i: ValidationIssue) => {
  const code = SERVER_ISSUES[i.code]?.clientCode ?? i.code;
  return `${code}|${i.activityId ?? ''}|${i.transitionId ?? ''}|${MIRRORED.has(code) ? '' : i.message}`;
};

/**
 * Server-validator issues are all errors (the API has no severity). Append them to the client
 * lint's errors for the Problems strip, dropping exact repeats.
 */
export function mergeServerIssues(
  clientErrors: ValidationIssue[],
  serverIssues: ValidationIssue[],
): ValidationIssue[] {
  const seen = new Set(clientErrors.map(issueKey));
  const extra = serverIssues.filter(i => {
    const k = issueKey(i);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return extra.length ? [...clientErrors, ...extra] : clientErrors;
}
