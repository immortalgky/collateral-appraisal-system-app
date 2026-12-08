import type { ActivityNodeData } from '../adapters/toReactFlow';
import type { ForkBranch, ForkProperties, ForkType } from '../types';
import { FORK_TYPES } from '../types';
import type { ForkFormValues } from '../schemas';
import { keepAbsentIfDefault, nextFreeId, numberText, textOrAbsent, toNumber } from './shared';

/** Older builds wrote `branches: string[]`; the engine needs `{id, name}` objects. */
export function normalizeBranches(raw: unknown): ForkBranch[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((b, i): ForkBranch[] => {
    if (typeof b === 'string') return b ? [{ id: b, name: b }] : [];
    if (b && typeof b === 'object') {
      const o = b as Partial<ForkBranch>;
      return [{ ...(b as ForkBranch), id: String(o.id ?? `branch-${i + 1}`), name: o.name ?? '' }];
    }
    return [];
  });
}

const LEGACY_FORK_TYPE: Record<string, ForkType> = { parallel: 'all', inclusive: 'any' };

export function normalizeForkType(raw: unknown): ForkType {
  if ((FORK_TYPES as readonly unknown[]).includes(raw)) return raw as ForkType;
  return LEGACY_FORK_TYPE[String(raw)] ?? 'all';
}

export function forkToForm(
  data: Pick<ActivityNodeData, 'name' | 'description'> | undefined,
  props: Partial<ForkProperties> | undefined,
): ForkFormValues {
  return {
    name: data?.name ?? '',
    description: data?.description ?? '',
    branches: normalizeBranches(props?.branches).map(b => ({
      id: b.id,
      name: b.name,
      condition: b.condition ?? '',
      priority: numberText(b.priority),
    })),
    forkType: normalizeForkType(props?.forkType),
    maxConcurrency: numberText(props?.maxConcurrency),
  };
}

/** Id for a new branch: stable for its lifetime, because edges reference it. */
export function newBranchId(branches: readonly { id: string }[]): string {
  return nextFreeId(
    'branch-',
    branches.map(b => b.id),
  );
}

export function formToFork(values: ForkFormValues, props: Partial<ForkProperties> | undefined) {
  const existing = normalizeBranches(props?.branches);
  const properties: ForkProperties = {
    ...(props as ForkProperties),
    branches: values.branches.map(b => {
      // keep unknown per-branch keys (description, properties...) from the definition
      const prev = existing.find(e => e.id === b.id);
      return {
        ...prev,
        id: b.id,
        name: b.name,
        condition: textOrAbsent(b.condition),
        priority: toNumber(b.priority),
      };
    }),
    forkType: keepAbsentIfDefault(values.forkType, props?.forkType, 'all') as ForkType,
    maxConcurrency: toNumber(values.maxConcurrency),
  };
  return { name: values.name, description: values.description, properties };
}
