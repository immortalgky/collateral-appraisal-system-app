import { NOT_FOUND_CONDITION_CODE } from '../schemas/costMachineForm';

/** The floor the residual life is held up to: a machine is worth something for at least this many years. */
const MIN_RESIDUAL_YEARS = 5;

/**
 * R, the residual life: N - n, floored to 5 years but never above N (a machine with a life span of
 * 3 years has 3 left at best, not 5: R above N would put P over C and FMV over RCN). A machine the
 * survey did not find ('03') is not floored. The screen and the load of a saved row both use this,
 * so they cannot drift apart.
 *
 * @param lifeSpan N, the physical life span in years
 * @param durationInUse n, the years in use
 */
export function residualLife(
  lifeSpan: number,
  durationInUse: number,
  conditionUse: string | null | undefined,
): number {
  const diff = lifeSpan - durationInUse;
  return diff < MIN_RESIDUAL_YEARS && (conditionUse ?? '') !== NOT_FOUND_CONDITION_CODE
    ? Math.min(MIN_RESIDUAL_YEARS, lifeSpan)
    : diff;
}
