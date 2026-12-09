export const ActivityType = {
  START: 'StartActivity',
  END: 'EndActivity',
  TASK: 'TaskActivity',
  ROUTING: 'RoutingActivity',
  COMPANY_SELECTION: 'CompanySelectionActivity',
  IF_ELSE: 'IfElseActivity',
  SWITCH: 'SwitchActivity',
  FORK: 'ForkActivity',
  JOIN: 'JoinActivity',
  REQUEST_SUBMISSION: 'RequestSubmission',
  ADMIN_REVIEW: 'AdminReview',
  // Phase 2 — new activity types
  APPROVAL: 'ApprovalActivity',
  MEETING: 'MeetingActivity',
  AWAIT_SIGNAL: 'AwaitSignalActivity',
  INTERNAL_FOLLOWUP_SELECTION: 'InternalFollowupSelectionActivity',
  FAN_OUT_TASK: 'FanOutTaskActivity',
} as const;

export type ActivityType = (typeof ActivityType)[keyof typeof ActivityType];

export const TransitionType = {
  NORMAL: 'Normal',
  CONDITIONAL: 'Conditional',
  EXCEPTION: 'Exception',
  TIMEOUT: 'Timeout',
} as const;

export type TransitionType = (typeof TransitionType)[keyof typeof TransitionType];

export const AssignmentStrategy = {
  STARTED_BY: 'started_by',
  ROUND_ROBIN: 'round_robin',
  PREVIOUS_OWNER: 'previous_owner',
  RANDOM: 'random',
  WORKLOAD_BASED: 'workload_based',
  SUPERVISOR: 'supervisor',
  MANUAL: 'manual',
  TEAM_CONSTRAINED: 'team_constrained',
  POOL: 'pool',
  VARIABLE_ASSIGNEE: 'variable_assignee',
  SAME_ASSIGNEE_AS_ACTIVITY: 'same_assignee_as_activity',
} as const;

export type AssignmentStrategy = (typeof AssignmentStrategy)[keyof typeof AssignmentStrategy];

/** Every name `AssigneeSelectionStrategy.FromString` accepts (snake_case only). */
export const ASSIGNMENT_STRATEGIES: AssignmentStrategy[] = Object.values(AssignmentStrategy);

export const VersionStatus = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  DEPRECATED: 'Deprecated',
  ARCHIVED: 'Archived',
} as const;

export type VersionStatus = (typeof VersionStatus)[keyof typeof VersionStatus];

export interface Position {
  x: number;
  y: number;
}

// Type-specific properties

export interface StartProperties {
  [key: string]: unknown;
}

export interface TaskAction {
  value: string;
  label: string;
  assignmentMode: 'system' | 'user';
  movement: 'F' | 'B' | 'C';
  condition?: string;
}

export interface TaskProperties {
  /** `system` skips the assignment pipeline (no group needed); absent = `human`. */
  taskType?: 'human' | 'system';
  /** Absent = the engine uses the activity id; when present it must be non-empty text. */
  activityName?: string;
  assigneeRole?: string;
  assigneeGroup: string;
  /** Legacy single value (`initial[0]`); written only when the definition already carries it. */
  assignmentStrategies?: string;
  initialAssignmentStrategies: string[];
  revisitAssignmentStrategies: string[];
  timeoutDuration: string;
  decisionConditions: Record<string, string>;
  actions?: TaskAction[];
  canRaiseFollowup?: boolean;
  canRaiseQuotation?: boolean;
  teamIdVariable?: string;
  assignmentRules?: {
    teamConstrained?: boolean;
    /** Activity ids, or `activityId:stage` for fan-out stages. */
    excludeAssigneesFrom?: string[];
    [key: string]: unknown;
  };
  /** `manual`: a fixed user code. */
  assignee?: string;
  /** `variable_assignee`: workflow variable that holds the user (or group) code. */
  assigneeVariable?: string;
  assignedTypeVariable?: string;
  /** `same_assignee_as_activity`: id of the earlier activity whose assignee is reused. */
  sameAssigneeAsActivity?: string;
  inputMappings?: Record<string, string>;
  outputMappings?: Record<string, string>;
}

export interface RoutingProperties {
  routingConditions: Record<string, string>;
  defaultDecision: string;
}

export interface CompanySelectionProperties {
  selectionMethod: 'roundrobin' | 'manual';
  loanTypeVariable: string;
}

export interface IfElseProperties {
  condition: string;
}

export interface SwitchProperties {
  expression: string;
  cases: string[];
}

/** One Fork branch. `id` is the source handle id AND the `branchId` on its outgoing transition. */
export interface ForkBranch {
  id: string;
  name: string;
  condition?: string;
  priority?: number;
}

export const FORK_TYPES = ['all', 'any', 'conditional'] as const;
export type ForkType = (typeof FORK_TYPES)[number];

export interface ForkProperties {
  branches: ForkBranch[];
  forkType: ForkType;
  /** Omitted = unlimited; the engine rejects values <= 0. */
  maxConcurrency?: number;
}

export const JOIN_TYPES = ['all', 'any', 'first', 'majority'] as const;
export const MERGE_STRATEGIES = ['combine', 'override', 'first', 'last'] as const;
export const JOIN_TIMEOUT_ACTIONS = ['fail', 'proceed'] as const;

export interface JoinProperties {
  /** Id of the Fork activity this Join waits for (the engine uses the Fork's activity id). */
  forkId: string;
  joinType: (typeof JOIN_TYPES)[number];
  /** 0 = no timeout. */
  timeoutMinutes?: number;
  mergeStrategy: (typeof MERGE_STRATEGIES)[number];
  timeoutAction: (typeof JOIN_TIMEOUT_ACTIONS)[number];
}

export interface FanOutStageAction {
  value: string;
  label?: string;
  /** Move the company's task to this stage. */
  to?: string;
  /** Finish the company's task with this result. */
  complete?: string;
}

export interface FanOutStage {
  name: string;
  assigneeGroup: string;
  initialAssignmentStrategies?: string[];
  revisitAssignmentStrategies?: string[];
  assignmentRules?: { teamConstrained?: boolean; excludeAssigneesFrom?: string[] };
  actions?: FanOutStageAction[];
}

export interface FanOutTaskProperties {
  /** Workflow variable holding the company ids (Guid[]) to fan out to. */
  fanOutVariable: string;
  activityName?: string;
  /** Workflow variable holding the due date. */
  dueAtVariable?: string;
  /** Must be one of `stages[].name`. */
  initialStage?: string;
  /** Legacy single-group path (used only when there are no stages). */
  assigneeGroup?: string;
  onTimeout?: { complete?: string };
  stages?: FanOutStage[];
}

export interface EndProperties {
  completionMessage: string;
}

export interface GenericProperties {
  [key: string]: unknown;
}

// Phase 2 — new activity property interfaces

export const MEMBER_SOURCE_TYPES = ['inline', 'committee', 'threshold'] as const;
/** `QuorumRule` / `MajorityType` names; the engine rejects anything else. */
export const QUORUM_TYPES = ['Fixed', 'Percentage'] as const;
export const MAJORITY_TYPES = ['Simple', 'TwoThirds', 'Unanimous', 'FixedCount'] as const;

export interface ApprovalProperties {
  activityName?: string;
  memberSource: {
    type: string;
    /** inline: usernames. */
    members?: string[];
    /** committee: code (or `committeeId` for a Guid). */
    committeeCode?: string;
    committeeId?: string;
    /** threshold */
    valueExpression?: string;
    thresholds?: Array<{ maxValue: number | null; committeeCode: string }>;
    parameters?: Record<string, unknown>;
  };
  /** inline only; a committee brings its own. */
  quorum?: { type: string; value: number };
  majority?: { type: string; value?: number; targetVote?: string };
  voteOptions: string[];
  voteMovements?: Record<string, string>;
  decisionConditions: Record<string, string>;
  timeoutDuration: string;
}

export interface MeetingProperties {
  meetingName: string;
  notes: string;
}

export interface AwaitSignalProperties {
  signalName: string;
  correlationKey: string;
  completionVariable: string;
}

export interface InternalFollowupSelectionProperties {
  [key: string]: unknown;
}

export type ActivityProperties =
  | StartProperties
  | TaskProperties
  | RoutingProperties
  | CompanySelectionProperties
  | IfElseProperties
  | SwitchProperties
  | ForkProperties
  | JoinProperties
  | EndProperties
  | ApprovalProperties
  | MeetingProperties
  | AwaitSignalProperties
  | InternalFollowupSelectionProperties
  | FanOutTaskProperties
  | GenericProperties;

export interface Activity {
  id: string;
  name: string;
  type: ActivityType | string;
  description: string;
  properties: ActivityProperties;
  position: Position;
  requiredRoles: string[];
  isStartActivity: boolean;
  isEndActivity: boolean;
}

export interface Transition {
  id: string;
  from: string;
  to: string;
  condition: string | null;
  properties: Record<string, unknown>;
  type: TransitionType;
}

export interface WorkflowMetadata {
  author: string;
  createdDate: string;
  version: string;
  tags: string[];
  customProperties: Record<string, unknown>;
}

export interface WorkflowSchema {
  id: string;
  name: string;
  description: string;
  category: string;
  activities: Activity[];
  transitions: Transition[];
  /** Seed values of the workflow variables; the engine accepts any JSON value. */
  variables: Record<string, unknown>;
  metadata: WorkflowMetadata;
}

// Backend API response types

/** One graph problem — same shape the backend returns in `validationErrors`. */
export interface ValidationIssue {
  code: string;
  /** English text; the backend sends only this. Client lint also sets `i18n`: see `formatIssue`. */
  message: string;
  /** Client-lint issues: key under `problems.issue.*` plus its interpolation params. */
  i18n?: { key: string; params?: Record<string, string | number> };
  activityId?: string;
  transitionId?: string;
}

export interface SaveDraftSchemaResponse {
  isSuccess: boolean;
  errorMessage: string | null;
  validationErrors?: ValidationIssue[];
  /** New concurrency token after a successful save; echo it back as `expectedUpdatedOn`. */
  updatedOn?: string | null;
}

export interface ValidateWorkflowResponse {
  isValid: boolean;
  errors: ValidationIssue[];
}

export interface WorkflowDefinitionSummary {
  id: string;
  name: string;
  description: string;
  version: number;
  isActive: boolean;
  category: string;
  createdOn: string;
  createdBy: string;
  /** The engine starts these by name, so they cannot be deactivated or deleted. */
  isSystem: boolean;
  hasPublishedVersion: boolean;
  /** Instances still in progress. */
  inFlightCount: number;
}

export interface WorkflowDefinitionVersion {
  id: string;
  definitionId: string;
  version: number;
  name: string;
  description: string;
  status: VersionStatus;
  category: string;
  publishedAt: string | null;
  publishedBy: string | null;
  createdAt: string | null;
  createdBy: string;
  /** Concurrency token for draft saves (falls back to createdAt on the backend). */
  updatedOn?: string | null;
  updatedBy?: string | null;
  jsonSchema?: string;
  /**
   * `activityId -> activityName` of every activity in a non-draft version. Those names key running
   * configuration (pipeline configs, round-robin, task lookup), so they cannot change.
   */
  lockedActivityNames?: Record<string, string>;
}

export interface ActivityTypeDefinition {
  type: string;
  name: string;
  description: string;
  category: string;
  /** The list endpoint does not send these; never read `.length` without a guard. */
  properties?: ActivityPropertyDefinition[];
  icon: string;
  color: string;
}

export interface ActivityPropertyDefinition {
  name: string;
  displayName: string;
  type: string;
  required: boolean;
  defaultValue: string | null;
  description: string | null;
  options: string[] | null;
}

// === Versioning & Migration types ===

export type BreakingChangeType = 'ActivityRemoved' | 'PropertyChanged' | 'TransitionRemoved';

export type ChangeImpact = 'Low' | 'Medium' | 'High' | 'Critical';

export interface BreakingChange {
  type: BreakingChangeType;
  description: string;
  affectedComponent: string;
  impact: ChangeImpact;
  migrationData?: Record<string, unknown>;
}

export type InstanceImpact = 'Safe' | 'Unsafe';

export interface InstanceClassification {
  instanceId: string;
  currentActivityId: string;
  startedOn: string;
  classification: InstanceImpact;
}

export interface PublishImpactReport {
  breakingChanges: BreakingChange[];
  breakingChangeHash: string;
  safeCount: number;
  unsafeCount: number;
  sample: InstanceClassification[];
  /** Version that was Published before this publish (now Deprecated); null on a first publish. */
  previousPublishedVersionId?: string | null;
}

export interface PublishVersionResponse {
  isSuccess: boolean;
  version: number;
  versionId: string;
  errorMessage: string | null;
  impactReport: PublishImpactReport;
  previousPublishedVersionId?: string | null;
}

export interface RunningInstanceSummary {
  id: string;
  name: string;
  currentActivityId: string;
  startedOn: string;
  workflowDefinitionVersionId: string;
  status: string;
  /** Present only when the list was requested with `targetVersionId`; null otherwise. */
  impact?: InstanceImpact | null;
}

/** `GET …/instances?versionId=&take=` — a page of in-flight instances plus the exact count. */
export interface RunningInstancesPage {
  items: RunningInstanceSummary[];
  totalCount: number;
  take: number;
}

export interface MigrateInstancesRequest {
  targetVersionId: string;
  safeInstanceIds: string[];
  /** Cross-id remap is gone (activity ids never change); always sent empty. */
  manualRemaps: Record<string, string>;
}

export interface MigrateInstanceResult {
  instanceId: string;
  success: boolean;
  error: string | null;
  newCurrentActivityId: string | null;
  /** Already on the target version: counted in skippedCount, not failedCount. */
  skipped: boolean;
}

export interface MigrateInstancesResult {
  migratedCount: number;
  failedCount: number;
  skippedCount: number;
  results: MigrateInstanceResult[];
  migratedBy?: string | null;
}

export type MigrationAction = { kind: 'skip' } | { kind: 'bump' };

// === Default properties factories ===

/** `task-1` -> `Task1`: a readable, non-empty `activityName` (an empty one blocks the engine's fallback to the id). */
export function activityNameFromId(id: string): string {
  return id
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
}

/**
 * A fresh Task already has one action and one outcome port. The decision variable is
 * `<id with '-' as '_'>_decisionTaken` (the engine's `NormalizeActivityId`), compared with
 * single quotes so the task UI can map the button to the port.
 */
export function createDefaultTaskProperties(id = 'task'): TaskProperties {
  return {
    activityName: activityNameFromId(id) || 'Task',
    assigneeGroup: '',
    initialAssignmentStrategies: ['round_robin'],
    revisitAssignmentStrategies: ['previous_owner'],
    timeoutDuration: 'PT72H',
    decisionConditions: {
      proceed: `${id.replace(/-/g, '_')}_decisionTaken == 'P'`,
    },
    actions: [{ value: 'P', label: 'Proceed', assignmentMode: 'system', movement: 'F' }],
  };
}

export function createDefaultRoutingProperties(): RoutingProperties {
  return {
    routingConditions: {},
    defaultDecision: '',
  };
}

export function createDefaultCompanySelectionProperties(): CompanySelectionProperties {
  return {
    selectionMethod: 'roundrobin',
    loanTypeVariable: 'loanType',
  };
}

export function createDefaultIfElseProperties(): IfElseProperties {
  return {
    condition: '',
  };
}

export function createDefaultSwitchProperties(): SwitchProperties {
  return {
    expression: '',
    cases: [],
  };
}

export function createDefaultForkProperties(): ForkProperties {
  return {
    branches: [
      { id: 'branch-1', name: 'Branch 1' },
      { id: 'branch-2', name: 'Branch 2' },
    ],
    forkType: 'all',
  };
}

export function createDefaultJoinProperties(): JoinProperties {
  return {
    forkId: '',
    joinType: 'all',
    timeoutMinutes: 0,
    mergeStrategy: 'combine',
    timeoutAction: 'fail',
  };
}

export function createDefaultFanOutTaskProperties(): FanOutTaskProperties {
  return { fanOutVariable: '' };
}

export function createDefaultEndProperties(): EndProperties {
  return {
    completionMessage: '',
  };
}

export function createDefaultApprovalProperties(): ApprovalProperties {
  return {
    memberSource: { type: 'inline', members: [] },
    quorum: { type: 'Fixed', value: 1 },
    majority: { type: 'Simple' },
    voteOptions: ['approve', 'reject', 'route_back'],
    voteMovements: {},
    decisionConditions: {},
    timeoutDuration: 'PT72H',
  };
}

export function createDefaultMeetingProperties(): MeetingProperties {
  return {
    meetingName: '',
    notes: '',
  };
}

export function createDefaultAwaitSignalProperties(): AwaitSignalProperties {
  return {
    signalName: '',
    correlationKey: '',
    completionVariable: '',
  };
}

export function createDefaultPropertiesForType(
  type: ActivityType | string,
  id?: string,
): ActivityProperties {
  switch (type) {
    case ActivityType.START:
      return {};
    case ActivityType.TASK:
      return createDefaultTaskProperties(id);
    case ActivityType.ROUTING:
      return createDefaultRoutingProperties();
    case ActivityType.COMPANY_SELECTION:
      return createDefaultCompanySelectionProperties();
    case ActivityType.IF_ELSE:
      return createDefaultIfElseProperties();
    case ActivityType.SWITCH:
      return createDefaultSwitchProperties();
    case ActivityType.FORK:
      return createDefaultForkProperties();
    case ActivityType.JOIN:
      return createDefaultJoinProperties();
    case ActivityType.END:
      return createDefaultEndProperties();
    case ActivityType.APPROVAL:
      return createDefaultApprovalProperties();
    case ActivityType.MEETING:
      return createDefaultMeetingProperties();
    case ActivityType.AWAIT_SIGNAL:
      return createDefaultAwaitSignalProperties();
    case ActivityType.INTERNAL_FOLLOWUP_SELECTION:
      return {};
    case ActivityType.FAN_OUT_TASK:
      return createDefaultFanOutTaskProperties();
    default:
      return {};
  }
}
