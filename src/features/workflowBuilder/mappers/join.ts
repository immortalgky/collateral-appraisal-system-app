import type { ActivityNodeData } from '../adapters/toReactFlow';
import type { JoinProperties } from '../types';
import { JOIN_TIMEOUT_ACTIONS, JOIN_TYPES, MERGE_STRATEGIES } from '../types';
import type { JoinFormValues } from '../schemas';
import { keepAbsentIfDefault, numberText, toNumber } from './shared';

// Values older builds wrote, mapped to the engine's vocabulary for display.
const LEGACY_JOIN_TYPE: Record<string, JoinProperties['joinType']> = { n_of_m: 'majority' };
const LEGACY_MERGE: Record<string, JoinProperties['mergeStrategy']> = { merge: 'combine' };
const LEGACY_TIMEOUT: Record<string, JoinProperties['timeoutAction']> = {
  continue: 'proceed',
  cancel: 'fail',
  error: 'fail',
};

function pick<T extends string>(
  allowed: readonly T[],
  legacy: Record<string, T>,
  raw: unknown,
  fallback: T,
): T {
  if ((allowed as readonly unknown[]).includes(raw)) return raw as T;
  return legacy[String(raw)] ?? fallback;
}

/**
 * A legacy value the form shows as its engine equivalent (n_of_m as majority) is written back as it
 * was while the form still holds that equivalent; picking another value replaces it.
 */
function keepLegacy<T extends string>(
  formValue: T,
  existing: unknown,
  allowed: readonly T[],
  legacy: Record<string, T>,
): T | string {
  const isLegacy =
    typeof existing === 'string' && !(allowed as readonly string[]).includes(existing);
  return isLegacy && legacy[existing] === formValue ? existing : formValue;
}

export function joinToForm(
  data: Pick<ActivityNodeData, 'name' | 'description'> | undefined,
  props: Partial<JoinProperties> | undefined,
): JoinFormValues {
  return {
    name: data?.name ?? '',
    description: data?.description ?? '',
    forkId: props?.forkId ?? '',
    joinType: pick(JOIN_TYPES, LEGACY_JOIN_TYPE, props?.joinType, 'all'),
    timeoutMinutes: numberText(props?.timeoutMinutes),
    mergeStrategy: pick(MERGE_STRATEGIES, LEGACY_MERGE, props?.mergeStrategy, 'combine'),
    timeoutAction: pick(JOIN_TIMEOUT_ACTIONS, LEGACY_TIMEOUT, props?.timeoutAction, 'fail'),
  };
}

export function formToJoin(values: JoinFormValues, props: Partial<JoinProperties> | undefined) {
  type P = JoinProperties;
  const properties: JoinProperties = {
    ...(props as JoinProperties),
    forkId: values.forkId,
    joinType: keepLegacy(
      keepAbsentIfDefault(values.joinType, props?.joinType, 'all') as P['joinType'],
      props?.joinType,
      JOIN_TYPES,
      LEGACY_JOIN_TYPE,
    ) as P['joinType'],
    timeoutMinutes: toNumber(values.timeoutMinutes),
    mergeStrategy: keepLegacy(
      keepAbsentIfDefault(
        values.mergeStrategy,
        props?.mergeStrategy,
        'combine',
      ) as P['mergeStrategy'],
      props?.mergeStrategy,
      MERGE_STRATEGIES,
      LEGACY_MERGE,
    ) as P['mergeStrategy'],
    timeoutAction: keepLegacy(
      keepAbsentIfDefault(values.timeoutAction, props?.timeoutAction, 'fail') as P['timeoutAction'],
      props?.timeoutAction,
      JOIN_TIMEOUT_ACTIONS,
      LEGACY_TIMEOUT,
    ) as P['timeoutAction'],
  };
  return { name: values.name, description: values.description, properties };
}
