import type { ActivityNodeData } from '../adapters/toReactFlow';
import type { FanOutStage, FanOutTaskProperties } from '../types';
import type { FanOutTaskFormValues } from '../schemas';
import {
  boolOrAbsent,
  csvToList,
  listToCsv,
  nameOrAbsent,
  nextFreeId,
  textOrAbsent,
} from './shared';

/**
 * Stages are referenced by NAME in the definition (`initialStage`, `actions[].to`), but a name is
 * what the user edits. In the form every stage has a stable `key` and references hold the key, so
 * renaming a stage (or reordering/removing others) cannot break a reference: names are written
 * back from the keys on commit. A stage that is still referenced cannot be removed in the form, so
 * a key never dangles; a reference loaded from JSON to a stage that does not exist is kept as
 * `missing:<name>` so it shows up (and lints) instead of silently becoming "no stage".
 *
 * A loaded stage's key is `s<index+1>` (which also finds its previous definition for the keys the
 * form does not edit); a stage added in the form gets `n<k>`.
 */
const MISSING = 'missing:';
const loadedKey = (index: number) => `s${index + 1}`;
export const isMissingStageRef = (ref: string) => ref.startsWith(MISSING);
export const missingStageName = (ref: string) => ref.slice(MISSING.length);

export function newStageKey(rows: readonly { key: string }[]): string {
  return nextFreeId(
    'n',
    rows.map(r => r.key),
  );
}

function refFromName(name: string | undefined, stages: readonly FanOutStage[]): string {
  if (!name) return '';
  const i = stages.findIndex(s => s.name === name);
  return i >= 0 ? loadedKey(i) : `${MISSING}${name}`;
}

function nameFromRef(ref: string, rows: FanOutTaskFormValues['stages']): string | undefined {
  if (!ref) return undefined;
  if (isMissingStageRef(ref)) return missingStageName(ref);
  return textOrAbsent(rows.find(r => r.key === ref)?.name);
}

export function fanOutToForm(
  data: Pick<ActivityNodeData, 'name' | 'description'> | undefined,
  props: Partial<FanOutTaskProperties> | undefined,
): FanOutTaskFormValues {
  return {
    name: data?.name ?? '',
    description: data?.description ?? '',
    fanOutVariable: props?.fanOutVariable ?? '',
    activityName: props?.activityName ?? '',
    dueAtVariable: props?.dueAtVariable ?? '',
    initialStage: refFromName(props?.initialStage, props?.stages ?? []),
    assigneeGroup: props?.assigneeGroup ?? '',
    onTimeoutComplete: props?.onTimeout?.complete ?? '',
    stages: (props?.stages ?? []).map((s, i) => ({
      key: loadedKey(i),
      name: s.name ?? '',
      assigneeGroup: s.assigneeGroup ?? '',
      initialAssignmentStrategies: s.initialAssignmentStrategies ?? [],
      revisitAssignmentStrategies: s.revisitAssignmentStrategies ?? [],
      teamConstrained: s.assignmentRules?.teamConstrained ?? false,
      excludeAssigneesFromText: listToCsv(s.assignmentRules?.excludeAssigneesFrom),
      actions: (s.actions ?? []).map(a => ({
        value: a.value ?? '',
        label: a.label ?? '',
        to: refFromName(a.to, props?.stages ?? []),
        complete: a.complete ?? '',
      })),
    })),
  };
}

function buildStage(
  v: FanOutTaskFormValues['stages'][number],
  prev: FanOutStage | undefined,
  rows: FanOutTaskFormValues['stages'],
): FanOutStage {
  const exclude = csvToList(v.excludeAssigneesFromText);
  const teamConstrained = boolOrAbsent(v.teamConstrained, prev?.assignmentRules?.teamConstrained);
  const rules = {
    ...prev?.assignmentRules,
    teamConstrained,
    excludeAssigneesFrom: exclude.length > 0 ? exclude : undefined,
  };
  const hasRules =
    prev?.assignmentRules !== undefined ||
    rules.teamConstrained !== undefined ||
    rules.excludeAssigneesFrom !== undefined;
  return {
    ...prev,
    name: v.name,
    assigneeGroup: v.assigneeGroup,
    initialAssignmentStrategies:
      v.initialAssignmentStrategies.length > 0 || prev?.initialAssignmentStrategies
        ? v.initialAssignmentStrategies
        : undefined,
    revisitAssignmentStrategies:
      v.revisitAssignmentStrategies.length > 0 || prev?.revisitAssignmentStrategies
        ? v.revisitAssignmentStrategies
        : undefined,
    assignmentRules: hasRules ? rules : undefined,
    actions: v.actions.map(a => ({
      value: a.value,
      label: textOrAbsent(a.label),
      to: nameFromRef(a.to, rows),
      complete: textOrAbsent(a.complete),
    })),
  };
}

/**
 * `keyedFrom` is the `stages` array the row keys (`s1`, `s2`...) were built from (`fanOutToForm`'s
 * input). It is not the current props once earlier commits have removed or reordered stages, so the
 * caller keeps it from the last reset.
 */
export function formToFanOut(
  values: FanOutTaskFormValues,
  props: Partial<FanOutTaskProperties> | undefined,
  keyedFrom: FanOutStage[] | undefined = props?.stages,
) {
  const prevStages = keyedFrom ?? [];
  const onTimeoutComplete = textOrAbsent(values.onTimeoutComplete);
  const properties: FanOutTaskProperties = {
    ...(props as FanOutTaskProperties),
    fanOutVariable: values.fanOutVariable,
    activityName: nameOrAbsent(values.activityName),
    dueAtVariable: textOrAbsent(values.dueAtVariable),
    initialStage: nameFromRef(values.initialStage, values.stages),
    assigneeGroup: textOrAbsent(values.assigneeGroup),
    onTimeout:
      onTimeoutComplete !== undefined || props?.onTimeout !== undefined
        ? { ...props?.onTimeout, complete: onTimeoutComplete }
        : undefined,
    stages:
      values.stages.length > 0 || props?.stages !== undefined
        ? values.stages.map(s =>
            buildStage(
              s,
              // a loaded stage finds its previous definition by key, whatever its name is now
              s.key.startsWith('s') ? prevStages[Number(s.key.slice(1)) - 1] : undefined,
              values.stages,
            ),
          )
        : undefined,
  };
  return { name: values.name, description: values.description, properties };
}
