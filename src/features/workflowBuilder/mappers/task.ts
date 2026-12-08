import type { ActivityNodeData } from '../adapters/toReactFlow';
import type { TaskProperties } from '../types';
import type { TaskFormValues } from '../schemas';
import {
  boolOrAbsent,
  csvToList,
  keepAbsentIfDefault,
  listToCsv,
  nameOrAbsent,
  recordOrAbsent,
  recordToRows,
  textOrAbsent,
} from './shared';

const DEFAULT_INITIAL = ['round_robin'];
const DEFAULT_REVISIT = ['previous_owner'];
const DEFAULT_TIMEOUT = 'PT72H';

export function taskToForm(
  data: Pick<ActivityNodeData, 'name' | 'description' | 'requiredRoles'> | undefined,
  props: TaskProperties | undefined,
): TaskFormValues {
  return {
    name: data?.name ?? '',
    description: data?.description ?? '',
    activityName: props?.activityName ?? '',
    taskType: props?.taskType === 'system' ? 'system' : 'human',
    assigneeRole: props?.assigneeRole ?? '',
    assigneeGroup: props?.assigneeGroup ?? '',
    assignee: props?.assignee ?? '',
    initialAssignmentStrategies: props?.initialAssignmentStrategies ?? DEFAULT_INITIAL,
    revisitAssignmentStrategies: props?.revisitAssignmentStrategies ?? DEFAULT_REVISIT,
    timeoutDuration: props?.timeoutDuration ?? DEFAULT_TIMEOUT,
    decisionConditions: recordToRows(props?.decisionConditions),
    requiredRolesText: listToCsv(data?.requiredRoles),
    actions: (props?.actions ?? []).map(a => ({
      value: a.value ?? '',
      label: a.label ?? '',
      assignmentMode: a.assignmentMode ?? 'system',
      movement: a.movement ?? 'F',
      condition: a.condition ?? '',
    })),
    canRaiseFollowup: props?.canRaiseFollowup ?? false,
    canRaiseQuotation: props?.canRaiseQuotation ?? false,
    teamIdVariable: props?.teamIdVariable ?? '',
    teamConstrained: props?.assignmentRules?.teamConstrained ?? false,
    excludeAssigneesFromText: listToCsv(props?.assignmentRules?.excludeAssigneesFrom),
    assigneeVariable: props?.assigneeVariable ?? '',
    assignedTypeVariable: props?.assignedTypeVariable ?? '',
    sameAssigneeAsActivity: props?.sameAssigneeAsActivity ?? '',
    inputMappings: recordToRows(props?.inputMappings),
    outputMappings: recordToRows(props?.outputMappings),
  };
}

/** Only `teamConstrained` and `excludeAssigneesFrom` are edited; every other assignmentRules key stays. */
function mergeAssignmentRules(
  existing: TaskProperties['assignmentRules'],
  values: Pick<TaskFormValues, 'teamConstrained' | 'excludeAssigneesFromText'>,
): TaskProperties['assignmentRules'] {
  const next: NonNullable<TaskProperties['assignmentRules']> = { ...existing };
  const teamConstrained = boolOrAbsent(values.teamConstrained, existing?.teamConstrained);
  if (teamConstrained === undefined) delete next.teamConstrained;
  else next.teamConstrained = teamConstrained;
  const exclude = csvToList(values.excludeAssigneesFromText);
  if (exclude.length > 0) next.excludeAssigneesFrom = exclude;
  else delete next.excludeAssigneesFrom;
  return Object.keys(next).length > 0 || existing !== undefined ? next : undefined;
}

/**
 * An action the definition wrote without `assignmentMode`/`movement` keeps them absent while the
 * form still shows the engine defaults (system / F); a row the user added writes both.
 */
function buildAction(
  a: TaskFormValues['actions'][number],
  existing: TaskProperties['actions'],
): NonNullable<TaskProperties['actions']>[number] {
  const prev = existing?.find(x => x.value === a.value);
  const keep = <K extends 'assignmentMode' | 'movement'>(
    key: K,
    value: string,
    fallback: string,
  ) => (!prev || prev[key] !== undefined || value !== fallback ? { [key]: value } : {});
  return {
    value: a.value,
    label: a.label,
    ...keep('assignmentMode', a.assignmentMode, 'system'),
    ...keep('movement', a.movement, 'F'),
    ...(a.condition ? { condition: a.condition } : {}),
  } as NonNullable<TaskProperties['actions']>[number];
}

export function formToTask(values: TaskFormValues, props: TaskProperties | undefined) {
  const existing = props ?? ({} as Partial<TaskProperties>);
  const initial = keepAbsentIfDefault(
    values.initialAssignmentStrategies,
    existing.initialAssignmentStrategies,
    DEFAULT_INITIAL,
  );
  const properties: TaskProperties = {
    ...(props as TaskProperties),
    // 'human' is the engine default: only written when the key was already there
    taskType:
      values.taskType === 'system'
        ? 'system'
        : existing.taskType !== undefined
          ? 'human'
          : undefined,
    activityName: nameOrAbsent(values.activityName),
    assigneeRole: textOrAbsent(values.assigneeRole),
    assigneeGroup: values.assigneeGroup,
    assignee: textOrAbsent(values.assignee),
    // legacy single value: kept in step with initial[0], but never introduced
    assignmentStrategies:
      existing.assignmentStrategies !== undefined
        ? (values.initialAssignmentStrategies[0] ?? existing.assignmentStrategies)
        : undefined,
    initialAssignmentStrategies: initial as string[],
    revisitAssignmentStrategies: keepAbsentIfDefault(
      values.revisitAssignmentStrategies,
      existing.revisitAssignmentStrategies,
      DEFAULT_REVISIT,
    ) as string[],
    timeoutDuration: keepAbsentIfDefault(
      values.timeoutDuration,
      existing.timeoutDuration,
      DEFAULT_TIMEOUT,
    ) as string,
    decisionConditions: recordOrAbsent(
      values.decisionConditions,
      existing.decisionConditions,
    ) as Record<string, string>,
    actions:
      values.actions.length > 0
        ? values.actions.map(a => buildAction(a, existing.actions))
        : existing.actions !== undefined
          ? []
          : undefined,
    canRaiseFollowup: boolOrAbsent(values.canRaiseFollowup, existing.canRaiseFollowup),
    canRaiseQuotation: boolOrAbsent(values.canRaiseQuotation, existing.canRaiseQuotation),
    teamIdVariable: textOrAbsent(values.teamIdVariable),
    assignmentRules: mergeAssignmentRules(existing.assignmentRules, values),
    assigneeVariable: textOrAbsent(values.assigneeVariable),
    assignedTypeVariable: textOrAbsent(values.assignedTypeVariable),
    sameAssigneeAsActivity: textOrAbsent(values.sameAssigneeAsActivity),
    inputMappings: recordOrAbsent(values.inputMappings, existing.inputMappings),
    outputMappings: recordOrAbsent(values.outputMappings, existing.outputMappings),
  };
  return {
    name: values.name,
    description: values.description,
    requiredRoles: csvToList(values.requiredRolesText),
    properties,
  };
}
