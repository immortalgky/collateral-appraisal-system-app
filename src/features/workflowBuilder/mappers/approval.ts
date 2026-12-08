import type { ActivityNodeData } from '../adapters/toReactFlow';
import type { ApprovalProperties } from '../types';
import { MAJORITY_TYPES, QUORUM_TYPES } from '../types';
import type { ApprovalFormValues } from '../schemas';
import {
  csvToList,
  keepAbsentIfDefault,
  listToCsv,
  nameOrAbsent,
  numberText,
  recordOrAbsent,
  recordToRows,
  textOrAbsent,
  toNumber,
} from './shared';

type MemberSource = ApprovalProperties['memberSource'];
type MemberSourceType = ApprovalFormValues['memberSourceType'];

const DEFAULT_TIMEOUT = 'PT72H';
export const DEFAULT_TARGET_VOTE = 'approve';

/** Keys that belong to exactly one source type; switching type drops the other types' keys. */
const KEYS_BY_TYPE: Record<MemberSourceType, string[]> = {
  inline: ['members'],
  committee: ['committeeCode', 'committeeId'],
  threshold: ['valueExpression', 'thresholds'],
};

// Words older builds wrote for quorum/majority; the engine only knows the Pascal-case names.
function quorumType(raw: unknown): ApprovalFormValues['quorumType'] {
  if ((QUORUM_TYPES as readonly unknown[]).includes(raw)) return raw as 'Fixed' | 'Percentage';
  if (raw === 'count') return 'Fixed';
  if (raw === 'percent') return 'Percentage';
  return '';
}

function majorityType(raw: unknown): ApprovalFormValues['majorityType'] {
  if ((MAJORITY_TYPES as readonly unknown[]).includes(raw)) {
    return raw as ApprovalFormValues['majorityType'];
  }
  return raw === 'count' ? 'FixedCount' : 'Simple';
}

export function approvalToForm(
  data: Pick<ActivityNodeData, 'name' | 'description'> | undefined,
  props: ApprovalProperties | undefined,
): ApprovalFormValues {
  const source = props?.memberSource;
  const type = (source?.type ?? 'inline') as MemberSourceType;
  return {
    name: data?.name ?? '',
    description: data?.description ?? '',
    activityName: props?.activityName ?? '',
    memberSourceType: type,
    membersText: listToCsv(source?.members),
    committeeCode: source?.committeeCode ?? '',
    valueExpression: source?.valueExpression ?? '',
    thresholds: (source?.thresholds ?? []).map(th => ({
      committeeCode: th.committeeCode,
      maxValue: numberText(th.maxValue),
    })),
    quorumType: quorumType(props?.quorum?.type),
    quorumValue: numberText(props?.quorum?.value),
    majorityType: majorityType(props?.majority?.type),
    majorityValue: numberText(props?.majority?.value),
    targetVote: props?.majority?.targetVote ?? DEFAULT_TARGET_VOTE,
    voteMovements: recordToRows(props?.voteMovements),
    decisionConditions: recordToRows(props?.decisionConditions),
    timeoutDuration: props?.timeoutDuration ?? DEFAULT_TIMEOUT,
  };
}

/**
 * Builds on the existing source (never replaces it) so keys the form does not edit survive,
 * and removes only the keys of the other two types.
 */
function buildMemberSource(values: ApprovalFormValues, existing: MemberSource | undefined) {
  const next: Record<string, unknown> = { ...existing, type: values.memberSourceType };
  for (const [type, keys] of Object.entries(KEYS_BY_TYPE)) {
    if (type !== values.memberSourceType) for (const k of keys) delete next[k];
  }
  switch (values.memberSourceType) {
    case 'inline':
      next.members = csvToList(values.membersText);
      break;
    case 'committee':
      next.committeeCode = values.committeeCode;
      // a Guid committeeId from the definition stays; a typed code wins at runtime
      if (!existing?.committeeId) delete next.committeeId;
      break;
    case 'threshold':
      next.valueExpression = values.valueExpression;
      next.thresholds = values.thresholds.map(th => ({
        committeeCode: th.committeeCode,
        maxValue: toNumber(th.maxValue) ?? null,
      }));
      break;
  }
  return next as MemberSource;
}

export function formToApproval(values: ApprovalFormValues, props: ApprovalProperties | undefined) {
  const existing = props ?? ({} as Partial<ApprovalProperties>);
  const inline = values.memberSourceType === 'inline';

  // Quorum and majority only mean something for an inline group (a committee brings its own),
  // so for the other types the definition's values are left exactly as they were.
  let quorum = existing.quorum;
  let majority = existing.majority;
  if (inline) {
    quorum = values.quorumType
      ? {
          ...existing.quorum,
          type: values.quorumType,
          value: toNumber(values.quorumValue) as number,
        }
      : undefined;
    const targetVote = keepAbsentIfDefault(
      values.targetVote,
      existing.majority?.targetVote,
      DEFAULT_TARGET_VOTE,
    );
    const next: NonNullable<ApprovalProperties['majority']> = {
      ...existing.majority,
      type: values.majorityType,
      targetVote: textOrAbsent(targetVote),
      // `value` is only meaningful for FixedCount
      value:
        values.majorityType === 'FixedCount'
          ? toNumber(values.majorityValue)
          : existing.majority?.value,
    };
    // absent majority = Simple / approve: do not introduce a key that says the same thing
    const isDefault =
      existing.majority === undefined &&
      next.type === 'Simple' &&
      next.targetVote === undefined &&
      next.value === undefined;
    majority = isDefault ? undefined : next;
  }

  const properties: ApprovalProperties = {
    ...(props as ApprovalProperties),
    activityName: nameOrAbsent(values.activityName),
    memberSource: buildMemberSource(values, existing.memberSource),
    quorum,
    majority,
    voteMovements: recordOrAbsent(values.voteMovements, existing.voteMovements),
    decisionConditions: recordOrAbsent(
      values.decisionConditions,
      existing.decisionConditions,
    ) as Record<string, string>,
    timeoutDuration: keepAbsentIfDefault(
      values.timeoutDuration,
      existing.timeoutDuration,
      DEFAULT_TIMEOUT,
    ) as string,
  };
  return { name: values.name, description: values.description, properties };
}
