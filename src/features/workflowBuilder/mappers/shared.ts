/**
 * Pure helpers shared by the property-form mappers (`xToForm` / `formToX`).
 *
 * The forms hold every numeric input as a string and convert once, here, on commit, so a
 * property is never stored as text (the engine's `GetProperty<int>` silently falls back to its
 * default for a string). The mappers are also written so that an untouched form maps back to
 * exactly the properties it was built from: that is what keeps the live definitions
 * (Collateral Appraisal, Quotation, Fee Appointment) byte-stable when someone opens and saves them.
 */

/** `''`/blank/non-numeric -> undefined; a finite number or numeric string -> number. */
export function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

/** number -> input text. */
export function numberText(value: unknown): string {
  const n = toNumber(value);
  return n === undefined ? '' : String(n);
}

export function csvToList(text: string | undefined): string[] {
  return (text ?? '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

export function listToCsv(list: readonly string[] | undefined): string {
  return (list ?? []).join(', ');
}

export interface KeyValueRow {
  key: string;
  value: string;
}

export function recordToRows(record: Record<string, string> | undefined): KeyValueRow[] {
  return Object.entries(record ?? {}).map(([key, value]) => ({ key, value }));
}

/** Two rows with the same key: the record would silently keep only the last one. */
export function hasDuplicateKeys(rows: KeyValueRow[]): boolean {
  const keys = rows.map(r => r.key).filter(Boolean);
  return new Set(keys).size !== keys.length;
}

/** Rows -> record, dropping rows without a key. */
export function rowsToRecord(rows: KeyValueRow[]): Record<string, string> {
  const record: Record<string, string> = {};
  for (const { key, value } of rows) if (key) record[key] = value;
  return record;
}

/** Empty record stays absent unless the definition already had one. */
export function recordOrAbsent(
  rows: KeyValueRow[],
  existing: Record<string, string> | undefined,
): Record<string, string> | undefined {
  // while two rows share a key nothing new is written: the stored record stays as it was
  if (hasDuplicateKeys(rows)) return existing;
  const record = rowsToRecord(rows);
  return Object.keys(record).length > 0 || existing !== undefined ? record : undefined;
}

/** A value equal to the engine's default is not written unless the key was already there. */
export function keepAbsentIfDefault<T>(
  value: T,
  existing: T | undefined,
  fallback: T,
): T | undefined {
  return existing === undefined && JSON.stringify(value) === JSON.stringify(fallback)
    ? undefined
    : value;
}

/** Checkbox -> true; an unchecked box only writes `false` when the key already existed. */
export function boolOrAbsent(value: boolean | undefined, existing: boolean | undefined) {
  if (value) return true;
  return existing === undefined ? undefined : false;
}

/** `''` -> undefined so an empty text field removes its key instead of writing `""`. */
export function textOrAbsent(value: string | undefined): string | undefined {
  return value ? value : undefined;
}

/** First `${prefix}${n}` not in `taken`. */
export function nextFreeId(prefix: string, taken: readonly string[]): string {
  const used = new Set(taken);
  let n = 1;
  while (used.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

/**
 * An activity name that is blank is not written: the engine then uses the activity id. (The BE
 * rejects a present-but-empty or non-text activityName.)
 */
export function nameOrAbsent(value: string | undefined): string | undefined {
  // Not trimmed: the BE locks a published name exactly as stored ("Review " stays "Review ")
  return value?.trim() ? value : undefined;
}
