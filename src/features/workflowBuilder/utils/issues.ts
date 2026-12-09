import type { TFunction } from 'i18next';
import type { ValidationIssue } from '../types';

type Params = Record<string, string | number>;

/**
 * English text of every client-lint issue. It is the `message` fallback (what a display site that
 * has not moved to `formatIssue` still shows, and what the saved-failure dedupe key reads); the
 * localised text lives in `problems.issue.<key>` of the workflowBuilder locale. A test keeps the
 * two in step.
 */
export const ISSUE_EN = {
  startCount: 'Expected exactly one Start activity, found {{count}}',
  noEnd: 'Workflow has no End activity',
  danglingTransition: 'Transition {{id}} references a missing activity',
  conditionRequired: 'Conditional transition {{id}} has no condition',
  unknownHandle: "Transition {{id}} leaves from outcome '{{handle}}' which {{name}} does not have",
  noOutgoing: '{{name}} has no outgoing transition',
  outcomeUnrouted: "{{name}}: outcome '{{outcome}}' has no transition",
  duplicateCondition: '{{name}}: transitions {{first}} and {{second}} have the same condition',
  outcomeKeyChars: "{{name}}: outcome '{{key}}' must not contain quotes or backslashes",
  activityNameLocked:
    "{{name}}: activity name is '{{current}}' but must stay '{{locked}}': running configuration uses it",
  activityNameInvalid:
    '{{name}}: activity name must be non-empty text, or left out (the activity id is used then)',
  activityNameDuplicate: "{{name}}: activity name '{{effective}}' is already used by '{{other}}'",
  forkBranchActivity:
    "Activity '{{name}}' ({{type}}) cannot run inside a branch of Fork '{{fork}}' (before its Join)",
  forkJoinMismatch:
    "{{name}}: this Join waits for '{{forkId}}', but a branch of Fork '{{fork}}' reaches it",
  unreachable: '{{name}} is not reachable from Start',
  forkNoBranches: "Fork '{{name}}' needs at least one branch",
  forkBranchIdMissing: '{{name}}: every branch needs an id',
  forkBranchIdDuplicate: "{{name}}: duplicate branch id '{{branch}}'",
  forkBranchName: "{{name}}: branch '{{branch}}' needs a name",
  forkBranchUnrouted: "{{name}}: branch '{{branch}}' has no outgoing transition",
  forkEdgeBranch:
    "{{name}}: transition {{id}} does not start a known branch (branchId '{{branch}}')",
  forkType: '{{name}}: fork type must be {{allowed}}',
  forkMaxConcurrency: '{{name}}: max concurrency must be a number greater than 0',
  joinForkRequired: '{{name}}: choose the Fork this Join waits for',
  joinForkMissing: "{{name}}: '{{forkId}}' is not a Fork activity in this workflow",
  joinTypeOnlyAll: "{{name}}: join type '{{value}}' is not supported, only 'all' is",
  joinMerge: '{{name}}: merge strategy must be {{allowed}}',
  joinTimeoutAction: '{{name}}: timeout action must be {{allowed}}',
  joinTimeoutMinutes: '{{name}}: timeout minutes must be a number, 0 or more',
  fanOutInitialStage: "{{name}}: initial stage '{{stage}}' is not one of its stages",
  unknownDecisionVariable:
    "{{name}}: '{{variable}}' belongs to no activity in this workflow (it is built from an activity id, with '-' written as '_')",
  unknownDecisionVariableOwn:
    "{{name}}: '{{variable}}' belongs to no activity in this workflow. This activity's own variable is '{{suggestion}}'",
  unknownDecisionVariableTransition:
    "Transition {{id}}: '{{variable}}' belongs to no activity in this workflow (it is built from an activity id, with '-' written as '_')",
  invalidSwitchCaseOperator:
    "{{name}}: case '{{case}}' starts with a single '=', which is read as plain text and never matches. Use '{{suggestion}}'",
  forkBranchNeverJoins:
    'This step is inside a parallel branch but has no way out to the Join (the Join would wait forever)',
  forkWithoutJoin: 'No Join waits for this Fork: add a Join and choose this Fork in it',
  duplicateJoinForFork: 'Another Join already waits for this Fork: a Fork has exactly one Join',
  variablesInvalid:
    'Some workflow variables are not valid yet and are not saved: fix or remove them in the variables list',
  fanOutActionStage:
    "{{name}}: action '{{action}}' of stage '{{from}}' moves to '{{stage}}', which does not exist",
} as const;

export type IssueKey = keyof typeof ISSUE_EN;

/**
 * Backend validation codes that say what a client lint code says, with the translated text to show
 * for them (the server only sends English). Their params are none, so the text stands alone.
 */
export const SERVER_ISSUES: Record<string, { clientCode: string; key: IssueKey }> = {
  DuplicateJoinForFork: { clientCode: 'DUPLICATE_JOIN_FOR_FORK', key: 'duplicateJoinForFork' },
  ForkWithoutJoin: { clientCode: 'FORK_WITHOUT_JOIN', key: 'forkWithoutJoin' },
  ForkBranchNeverJoins: { clientCode: 'FORK_BRANCH_NEVER_JOINS', key: 'forkBranchNeverJoins' },
};

function fill(template: string, params: Params): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params[k] ?? ''));
}

/** A lint issue: English `message` fallback plus the key and params the UI translates. */
export function makeIssue(
  code: string,
  key: IssueKey,
  params: Params = {},
  at: { activityId?: string; transitionId?: string } = {},
): ValidationIssue {
  return { code, message: fill(ISSUE_EN[key], params), ...at, i18n: { key, params } };
}

/**
 * The text to show for an issue: the translated lint message when it has a key, otherwise the
 * server's own message (the backend returns English only).
 */
export function formatIssue(t: TFunction<'workflowBuilder'>, issue: ValidationIssue): string {
  const key = issue.i18n?.key ?? SERVER_ISSUES[issue.code]?.key;
  if (!key) return issue.message;
  // the key is a runtime string, so the typed `t` cannot check it
  const translate = t as unknown as (key: string, options: object) => string;
  return translate(`problems.issue.${key}`, {
    ...issue.i18n?.params,
    defaultValue: issue.message,
  });
}
