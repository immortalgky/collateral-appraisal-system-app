import { z } from 'zod';
import type { TFunction } from 'i18next';
import { tokenT } from '@/shared/components/form/validationMessage';
import { toNumber } from '../mappers/shared';
import { switchCaseOperatorFix } from '../utils/conditionBuilder';
import {
  FORK_TYPES,
  JOIN_TYPES,
  JOIN_TIMEOUT_ACTIONS,
  MAJORITY_TYPES,
  MEMBER_SOURCE_TYPES,
  MERGE_STRATEGIES,
  QUORUM_TYPES,
} from '../types';

/** ISO-8601 duration as `XmlConvert.ToTimeSpan` takes it (`PT72H`, `P2DT4H`); `72` or `72h` would be ignored. */
// at least one component, and one after `T` (`P` and `PT` are not durations)
const ISO_DURATION = /^P(?=\d|T\d)(?:\d+D)?(?:T(?=\d)(?:\d+H)?(?:\d+M)?(?:\d+S)?)?$/;
/** Two outcome rows must not share a key: the record keeps one and the other's condition is lost. */
const rejectDuplicateKeys =
  (field: string, message: string) => (v: Record<string, unknown>, ctx: z.RefinementCtx) => {
    const seen = new Set<string>();
    (v[field] as { key: string }[]).forEach((row, i) => {
      if (row.key && seen.has(row.key)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field, i, 'key'], message });
      }
      seen.add(row.key);
    });
  };

const durationText = (t: TFunction<'workflowBuilder'>, required: string) =>
  z.string().min(1, required).regex(ISO_DURATION, t('validation.durationFormat'));

/**
 * Numeric inputs are held as text and converted by the mapper (`toNumber`) on commit.
 * Blank is allowed (the property is then omitted); anything else must be a number >= `min`.
 */
const optionalNumberText = (t: TFunction<'workflowBuilder'>, min = 0) =>
  z.string().refine(v => v.trim() === '' || (toNumber(v) !== undefined && toNumber(v)! >= min), {
    message: t('validation.numberMin', { min }),
  });

// Form schema factories (t-parameterised for i18n validation messages)

export const makeStartFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z.object({
    name: z.string().min(1, t('validation.nameRequired')),
    description: z.string(),
  });

export const makeTaskFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z
    .object({
      name: z.string().min(1, t('validation.nameRequired')),
      description: z.string(),
      // optional: blank leaves the key out and the engine uses the activity id
      activityName: z.string(),
      taskType: z.enum(['human', 'system']),
      assigneeRole: z.string().optional(),
      assigneeGroup: z.string(),
      assignee: z.string().optional(),
      initialAssignmentStrategies: z.array(z.string()),
      revisitAssignmentStrategies: z.array(z.string()),
      timeoutDuration: durationText(t, t('validation.timeoutRequired')),
      decisionConditions: z.array(
        z.object({
          key: z.string().min(1, t('validation.decisionNameRequired')),
          value: z.string().min(1, t('validation.conditionRequired')),
        }),
      ),
      requiredRolesText: z.string(),
      actions: z.array(
        z.object({
          value: z.string(),
          label: z.string(),
          assignmentMode: z.enum(['system', 'user']),
          movement: z.enum(['F', 'B', 'C']),
          condition: z.string().optional(),
        }),
      ),
      canRaiseFollowup: z.boolean().optional(),
      canRaiseQuotation: z.boolean().optional(),
      teamIdVariable: z.string().optional(),
      teamConstrained: z.boolean().optional(),
      excludeAssigneesFromText: z.string(),
      assigneeVariable: z.string().optional(),
      assignedTypeVariable: z.string().optional(),
      sameAssigneeAsActivity: z.string().optional(),
      inputMappings: z.array(z.object({ key: z.string(), value: z.string() })),
      outputMappings: z.array(z.object({ key: z.string(), value: z.string() })),
    })
    .superRefine((v, ctx) => {
      rejectDuplicateKeys('decisionConditions', t('validation.duplicateOutcomeKey'))(v, ctx);
      rejectDuplicateKeys('inputMappings', t('validation.duplicateKey'))(v, ctx);
      rejectDuplicateKeys('outputMappings', t('validation.duplicateKey'))(v, ctx);
      // The engine skips group/strategy validation for a system task only.
      if (v.taskType !== 'system' && !v.assigneeGroup) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['assigneeGroup'],
          message: t('validation.assigneeGroupRequired'),
        });
      }
    });

export const makeRoutingFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z
    .object({
      name: z.string().min(1, t('validation.nameRequired')),
      description: z.string(),
      routingConditions: z.array(
        z.object({
          key: z.string().min(1, t('validation.conditionNameRequired')),
          value: z.string().min(1, t('validation.conditionExpressionRequired')),
        }),
      ),
      defaultDecision: z.string(),
    })
    .superRefine(rejectDuplicateKeys('routingConditions', t('validation.duplicateOutcomeKey')));

export const makeEndFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z.object({
    name: z.string().min(1, t('validation.nameRequired')),
    description: z.string(),
    completionMessage: z.string(),
  });

export const makeCompanySelectionFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z.object({
    name: z.string().min(1, t('validation.nameRequired')),
    description: z.string(),
    selectionMethod: z.enum(['roundrobin', 'manual']),
    loanTypeVariable: z.string(),
  });

export const makeIfElseFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z.object({
    name: z.string().min(1, t('validation.nameRequired')),
    description: z.string(),
    condition: z.string().min(1, t('validation.conditionRequired')),
  });

export const makeSwitchFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z.object({
    name: z.string().min(1, t('validation.nameRequired')),
    description: z.string(),
    expression: z.string().min(1, t('validation.expressionRequired')),
    cases: z.array(
      z
        .string()
        .min(1, t('validation.caseValueRequired'))
        .refine(
          v => !switchCaseOperatorFix(v),
          v => ({
            message: t('validation.switchCaseOperator', { suggestion: switchCaseOperatorFix(v) }),
          }),
        ),
    ),
  });

export const makeForkFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z.object({
    name: z.string().min(1, t('validation.nameRequired')),
    description: z.string(),
    branches: z.array(
      z.object({
        id: z.string(),
        name: z.string().min(1, t('validation.branchNameRequired')),
        condition: z.string(),
        priority: optionalNumberText(t, 0),
      }),
    ),
    forkType: z.enum(FORK_TYPES),
    // blank = unlimited; the engine rejects 0 or less
    maxConcurrency: optionalNumberText(t, 1),
  });

export const makeJoinFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z.object({
    name: z.string().min(1, t('validation.nameRequired')),
    description: z.string(),
    forkId: z.string().min(1, t('validation.forkRequired')),
    joinType: z.enum(JOIN_TYPES),
    timeoutMinutes: optionalNumberText(t, 0),
    mergeStrategy: z.enum(MERGE_STRATEGIES),
    timeoutAction: z.enum(JOIN_TIMEOUT_ACTIONS),
  });

export const makeFanOutTaskFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z.object({
    name: z.string().min(1, t('validation.nameRequired')),
    description: z.string(),
    fanOutVariable: z.string().min(1, t('validation.fanOutVariableRequired')),
    activityName: z.string(),
    dueAtVariable: z.string(),
    initialStage: z.string(),
    assigneeGroup: z.string(),
    onTimeoutComplete: z.string(),
    stages: z.array(
      z.object({
        // stable identity of the row; references hold it (see mappers/fanOut.ts)
        key: z.string(),
        name: z.string().min(1, t('validation.stageNameRequired')),
        assigneeGroup: z.string().min(1, t('validation.assigneeGroupRequired')),
        initialAssignmentStrategies: z.array(z.string()),
        revisitAssignmentStrategies: z.array(z.string()),
        teamConstrained: z.boolean(),
        excludeAssigneesFromText: z.string(),
        actions: z.array(
          z.object({
            value: z.string().min(1, t('validation.actionValueRequired')),
            label: z.string(),
            to: z.string(),
            complete: z.string(),
          }),
        ),
      }),
    ),
  });

export const makeDynamicPropertyFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z.object({
    name: z.string().min(1, t('validation.nameRequired')),
    description: z.string(),
  });

export const makeTransitionFormSchema = () =>
  z.object({
    type: z.enum(['Normal', 'Conditional', 'Exception', 'Timeout']),
    condition: z.string().nullable(),
  });

export const makeApprovalFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z
    .object({
      name: z.string().min(1, t('validation.nameRequired')),
      description: z.string(),
      activityName: z.string().optional(),
      memberSourceType: z.enum(MEMBER_SOURCE_TYPES),
      membersText: z.string(),
      committeeCode: z.string(),
      valueExpression: z.string().optional(),
      thresholds: z.array(
        z.object({
          committeeCode: z.string(),
          // blank = unlimited (null)
          maxValue: optionalNumberText(t, 0),
        }),
      ),
      // '' = not set: every member must vote (the engine's default for an inline group)
      quorumType: z.enum(['', ...QUORUM_TYPES]),
      quorumValue: optionalNumberText(t, 1),
      majorityType: z.enum(MAJORITY_TYPES),
      majorityValue: optionalNumberText(t, 1),
      targetVote: z.string(),
      voteMovements: z.array(z.object({ key: z.string(), value: z.string() })),
      decisionConditions: z.array(z.object({ key: z.string(), value: z.string() })),
      timeoutDuration: durationText(t, t('validation.timeoutRequired2')),
    })
    .superRefine((v, ctx) => {
      rejectDuplicateKeys('decisionConditions', t('validation.duplicateOutcomeKey'))(v, ctx);
      rejectDuplicateKeys('voteMovements', t('validation.duplicateKey'))(v, ctx);
      const need = (path: string, message: string) =>
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
      if (v.memberSourceType === 'inline') {
        if (v.membersText.trim() === '') need('membersText', t('validation.membersRequired'));
        if (v.quorumType && toNumber(v.quorumValue) === undefined) {
          need('quorumValue', t('validation.numberMin', { min: 1 }));
        }
        if (v.majorityType === 'FixedCount' && toNumber(v.majorityValue) === undefined) {
          need('majorityValue', t('validation.numberMin', { min: 1 }));
        }
      }
      if (v.memberSourceType === 'committee' && v.committeeCode.trim() === '') {
        need('committeeCode', t('validation.committeeCodeRequired'));
      }
    });

export const makeMeetingFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z.object({
    name: z.string().min(1, t('validation.nameRequired')),
    description: z.string(),
    meetingName: z.string(),
    notes: z.string(),
  });

export const makeAwaitSignalFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z.object({
    name: z.string().min(1, t('validation.nameRequired')),
    description: z.string(),
    signalName: z.string().min(1, t('validation.signalNameRequired')),
    correlationKey: z.string().min(1, t('validation.correlationKeyRequired')),
    completionVariable: z.string(),
  });

export const makeInternalFollowupSelectionFormSchema = (t: TFunction<'workflowBuilder'>) =>
  z.object({
    name: z.string().min(1, t('validation.nameRequired')),
    description: z.string(),
    sameAssigneeAsActivity: z.string(),
  });

// Static schemas (kept for the inferred types and for callers without a `t`). The factories above,
// built with the token `t`, so each message is the token of the same key.
const tokens = tokenT('workflowBuilder');

export const startFormSchema = makeStartFormSchema(tokens);
export const taskFormSchema = makeTaskFormSchema(tokens);
export const routingFormSchema = makeRoutingFormSchema(tokens);
export const endFormSchema = makeEndFormSchema(tokens);
export const companySelectionFormSchema = makeCompanySelectionFormSchema(tokens);
export const ifElseFormSchema = makeIfElseFormSchema(tokens);
export const switchFormSchema = makeSwitchFormSchema(tokens);
export const forkFormSchema = makeForkFormSchema(tokens);
export const joinFormSchema = makeJoinFormSchema(tokens);
export const fanOutTaskFormSchema = makeFanOutTaskFormSchema(tokens);
export const dynamicPropertyFormSchema = makeDynamicPropertyFormSchema(tokens);
export const transitionFormSchema = makeTransitionFormSchema();
export const approvalFormSchema = makeApprovalFormSchema(tokens);
export const meetingFormSchema = makeMeetingFormSchema(tokens);
export const awaitSignalFormSchema = makeAwaitSignalFormSchema(tokens);
export const internalFollowupSelectionFormSchema = makeInternalFollowupSelectionFormSchema(tokens);

export type StartFormValues = z.infer<typeof startFormSchema>;
export type TaskFormValues = z.infer<typeof taskFormSchema>;
export type RoutingFormValues = z.infer<typeof routingFormSchema>;
export type EndFormValues = z.infer<typeof endFormSchema>;
export type CompanySelectionFormValues = z.infer<typeof companySelectionFormSchema>;
export type IfElseFormValues = z.infer<typeof ifElseFormSchema>;
export type SwitchFormValues = z.infer<typeof switchFormSchema>;
export type ForkFormValues = z.infer<typeof forkFormSchema>;
export type JoinFormValues = z.infer<typeof joinFormSchema>;
export type FanOutTaskFormValues = z.infer<typeof fanOutTaskFormSchema>;
export type DynamicPropertyFormValues = z.infer<typeof dynamicPropertyFormSchema>;
export type TransitionFormValues = z.infer<typeof transitionFormSchema>;
export type ApprovalFormValues = z.infer<typeof approvalFormSchema>;
export type MeetingFormValues = z.infer<typeof meetingFormSchema>;
export type AwaitSignalFormValues = z.infer<typeof awaitSignalFormSchema>;
export type InternalFollowupSelectionFormValues = z.infer<
  typeof internalFollowupSelectionFormSchema
>;
