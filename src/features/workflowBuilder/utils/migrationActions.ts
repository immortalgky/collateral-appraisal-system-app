import type {
  InstanceImpact,
  MigrationAction,
  PublishImpactReport,
  RunningInstanceSummary,
} from '../types';

/** What a row does until the operator picks something: only a Safe-classified row migrates; Unsafe and unclassified rows stay pinned. */
export function effectiveAction(
  action: MigrationAction | undefined,
  classification: InstanceImpact | undefined,
): MigrationAction {
  // a stored 'bump' only counts while the row is Safe: it may have turned Unsafe after a refetch
  if (classification !== 'Safe') return { kind: 'skip' };
  return action ?? { kind: 'bump' };
}

/**
 * Footer counts and the ids to migrate, from one place so "what the screen says" and "what is
 * sent" cannot drift. Every other row stays pinned.
 */
export function summarizeActions(
  ids: string[],
  classifications: Partial<Record<string, InstanceImpact>>,
  actions: Record<string, MigrationAction>,
): { bump: number; skip: number; safeInstanceIds: string[] } {
  const safeInstanceIds = ids.filter(
    id => effectiveAction(actions[id], classifications[id]).kind === 'bump',
  );
  return {
    bump: safeInstanceIds.length,
    skip: ids.length - safeInstanceIds.length,
    safeInstanceIds,
  };
}

/** Row classification: the list's own `impact` wins; the preview sample is the fallback. */
export function classifyRows(
  instances: Pick<RunningInstanceSummary, 'id' | 'impact'>[],
  sample: PublishImpactReport['sample'],
): Partial<Record<string, InstanceImpact>> {
  const fromSample = new Map(sample.map(c => [c.instanceId, c.classification]));
  const out: Partial<Record<string, InstanceImpact>> = {};
  for (const i of instances) {
    const c = i.impact ?? fromSample.get(i.id);
    if (c) out[i.id] = c;
  }
  return out;
}
