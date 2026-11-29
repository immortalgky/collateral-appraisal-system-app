import type { ConditionFn } from '../components/form/types';

/** Thai machinery registration number (DIW): one machine, or a run of them under one entry. */
export const MACHINE_REGISTRATION_PATTERN = /^\d{2}-\d{3}-\d{3}-\d{4}(-\d{4})?$/;
const PREFIX_PATTERN = /^\d{2}-\d{3}-\d{3}$/;

export type MachineRegistrationMode = 'single' | 'multiple' | 'legacy';

export interface MachineRegistrationParts {
  mode: MachineRegistrationMode;
  /** `NN-NNN-NNN`. In `legacy` mode it holds the stored text as it is, so nothing is lost. */
  prefix: string;
  start: string;
  end: string;
}

/**
 * Splits a stored value into the boxes. Blank reads as an empty `single`; a value of any other
 * shape (`11-0518/2559`, `สบ-0214/2564`) is `legacy`: kept whole, never rewritten.
 */
export function parseMachineRegistration(
  value: string | null | undefined,
): MachineRegistrationParts {
  const text = (value ?? '').trim();
  if (!text) return { mode: 'single', prefix: '', start: '', end: '' };
  if (!MACHINE_REGISTRATION_PATTERN.test(text))
    return { mode: 'legacy', prefix: value ?? '', start: '', end: '' };
  const [a, b, c, start, end] = text.split('-');
  return { mode: end ? 'multiple' : 'single', prefix: `${a}-${b}-${c}`, start, end: end ?? '' };
}

/**
 * The boxes as one string, or '' while any box the mode needs is not a full number: a half-typed
 * number is never written to the form. `legacy` returns the text as it is. An end at or below the
 * start is composed anyway (it matches the pattern); the schema reports it.
 */
export function composeMachineRegistration({
  mode,
  prefix,
  start,
  end,
}: MachineRegistrationParts): string {
  if (mode === 'legacy') return prefix;
  if (!PREFIX_PATTERN.test(prefix) || !/^\d{4}$/.test(start)) return '';
  if (mode === 'single') return `${prefix}-${start}`;
  return /^\d{4}$/.test(end) ? `${prefix}-${start}-${end}` : '';
}

/** How many machines a value covers: 1 for a single number, end - start + 1 for a valid run, else null. */
export function countMachines(value: string | null | undefined): number | null {
  const { mode, start, end } = parseMachineRegistration(value);
  if (mode === 'single') return start ? 1 : null;
  if (mode !== 'multiple') return null;
  return Number(end) > Number(start) ? Number(end) - Number(start) + 1 : null;
}

/** A run whose end is not above its start. Anything that is not a run passes. */
export const isRangeOutOfOrder = (value: string | null | undefined): boolean => {
  const { mode, start, end } = parseMachineRegistration(value);
  return mode === 'multiple' && Number(end) <= Number(start);
};

/** Keeps digits only, at most `max` of them. */
export const digitsOnly = (raw: string, max: number) => raw.replace(/\D/g, '').slice(0, max);

/**
 * `disableWhen` for the quantity field: locked while the registration box says it owns the quantity
 * (the `machineLockKey` flag: the box set the quantity from a typed number, or the stored quantity
 * is the count its number gives) and the machine is registered. A stored quantity that disagrees with
 * its number (older data) stays free to correct and is not frozen mid-typing when the digits happen
 * to match: the flag is decided when the number is typed or the record loads, not per keystroke.
 */
export const machineQuantityLocked = (registrationField = 'registrationNumber'): ConditionFn =>
  Object.assign(
    (values: Record<string, unknown>) =>
      values.registrationStatus === true && values[machineLockKey(registrationField)] === true,
    { deps: ['registrationStatus', machineLockKey(registrationField)] },
  );

/**
 * The form-only flag beside a registration number field: set while the boxes hold a half-typed
 * number (the field itself then holds ''). The schema reads it to refuse the save, and strips it
 * from what the form submits, so it never reaches an API.
 */
export const machinePartialKey = (fieldName: string) => `${fieldName}Partial`;

/** The form-only flag beside a registration number field: the box owns the quantity, so it is locked. Stripped like the partial flag. */
export const machineLockKey = (fieldName: string) => `${fieldName}QuantityLocked`;
