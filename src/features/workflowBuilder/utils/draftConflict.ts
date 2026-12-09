/** Body of the 409 that `PUT …/versions/{vid}/schema` returns when `expectedUpdatedOn` is stale. */
export interface DraftConflict {
  errorMessage: string | null;
  currentUpdatedOn: string | null;
  updatedBy: string | null;
}

/**
 * Map a save failure body to a draft conflict, or null when it is anything else.
 * Keyed on the `isConcurrencyConflict` flag: 400/422 bodies share the record shape without it.
 */
export function toDraftConflict(body: unknown): DraftConflict | null {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (b.isConcurrencyConflict !== true) return null;
  const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
  return {
    errorMessage: str(b.errorMessage),
    currentUpdatedOn: str(b.currentUpdatedOn),
    updatedBy: str(b.updatedBy),
  };
}
