import type {
  Activity,
  FanOutTaskProperties,
  ForkProperties,
  JoinProperties,
  Transition,
  ValidationIssue,
  WorkflowSchema,
} from '../types';
import { FORK_TYPES, JOIN_TIMEOUT_ACTIONS, MERGE_STRATEGIES } from '../types';
import { normalizeBranches } from '../mappers/fork';
import { toNumber } from '../mappers/shared';
import { getHandleIds, hasForbiddenOutcomeChars } from './activityHandles';
import { switchCaseOperatorFix } from './conditionBuilder';
import { rowsHaveIssues, type VariableRow } from '../mappers/variables';
import { makeIssue } from './issues';

export interface GraphLintResult {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

/** Activity types the BE refuses inside a Fork branch (ForkBranchActivityNotSupported). */
const FORK_BRANCH_FORBIDDEN = new Set([
  'ApprovalActivity',
  'FanOutTaskActivity',
  'MeetingActivity',
  'CompanySelectionActivity',
  'InternalFollowupSelectionActivity',
  'ForkActivity', // no nested forks
]);

/**
 * The lint as the UI shows it: errors, the warnings (each its own row) and the counts. Badge,
 * strip header and Publish reason all count from here.
 */
export function groupIssues(result: GraphLintResult) {
  const warningRows = result.warnings;
  const visibleWarnings = warningRows.length;
  return {
    errors: result.errors,
    warningRows,
    visibleWarnings,
    visibleIssueCount: result.errors.length + visibleWarnings,
  };
}

/**
 * Client-side structural lint of a workflow schema. Pure; same issue shape as
 * the backend's `validationErrors` so both can be rendered by one component.
 */
export function validateGraph(
  schema: Pick<WorkflowSchema, 'activities' | 'transitions'>,
  /** `activityId -> activityName` of published versions (the store's `lockedActivityNames`). */
  lockedActivityNames: Record<string, string> = {},
  /** The variables editor's rows (UI only): rows that cannot be written are not in the schema. */
  variableRows?: VariableRow[] | null,
): GraphLintResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  if (rowsHaveIssues(variableRows)) {
    errors.push(makeIssue('VARIABLES_INVALID', 'variablesInvalid'));
  }
  const { activities, transitions } = schema;
  const byId = new Map(activities.map(a => [a.id, a]));
  // `<id with '-' as '_'>`: what the engine puts in front of `_decisionTaken` / `_decision`
  const known = new Set(activities.map(a => a.id.replace(/-/g, '_')));
  // effective name -> first activity that has it (an activity's name is its activityName, else its id)
  const nameOwner = new Map<string, string>();

  const starts = activities.filter(a => a.type === 'StartActivity' || a.isStartActivity);
  const ends = activities.filter(a => a.type === 'EndActivity' || a.isEndActivity);
  if (starts.length !== 1) {
    errors.push(makeIssue('START_COUNT', 'startCount', { count: starts.length }));
  }
  if (ends.length === 0) {
    errors.push(makeIssue('NO_END', 'noEnd'));
  }

  const outgoing = new Map<string, Transition[]>();
  for (const t of transitions) {
    if (!byId.has(t.from) || !byId.has(t.to)) {
      errors.push(
        makeIssue(
          'DANGLING_TRANSITION',
          'danglingTransition',
          { id: t.id },
          { transitionId: t.id },
        ),
      );
      continue;
    }
    outgoing.set(t.from, [...(outgoing.get(t.from) ?? []), t]);

    if (t.type === 'Conditional' && !t.condition?.trim()) {
      errors.push(
        makeIssue('CONDITION_REQUIRED', 'conditionRequired', { id: t.id }, { transitionId: t.id }),
      );
    }

    for (const variable of unknownDecisionVariables(t.condition, known)) {
      errors.push(
        makeIssue(
          'UNKNOWN_DECISION_VARIABLE',
          'unknownDecisionVariableTransition',
          { id: t.id, variable },
          { transitionId: t.id },
        ),
      );
    }

    const handle = t.properties?._uiSourceHandle;
    if (typeof handle === 'string' && handle && !getHandleIds(byId.get(t.from)!).includes(handle)) {
      errors.push(
        makeIssue(
          'UNKNOWN_HANDLE',
          'unknownHandle',
          { id: t.id, handle, name: byId.get(t.from)!.name },
          { transitionId: t.id },
        ),
      );
    }
  }

  for (const a of activities) {
    const isEnd = a.type === 'EndActivity' || a.isEndActivity;
    const outs = outgoing.get(a.id) ?? [];
    if (!isEnd && outs.length === 0) {
      errors.push(makeIssue('NO_OUTGOING', 'noOutgoing', { name: a.name }, { activityId: a.id }));
    }

    // present means a non-empty string (the BE rejects "", whitespace, null and non-text); only a missing key falls back to the id
    const rawName = (a.properties as { activityName?: unknown } | undefined)?.activityName;
    const nameInvalid = rawName !== undefined && (typeof rawName !== 'string' || !rawName.trim());
    if (nameInvalid) {
      errors.push(
        makeIssue(
          'ACTIVITY_NAME_INVALID',
          'activityNameInvalid',
          { name: a.name },
          { activityId: a.id },
        ),
      );
    }

    // Two activities must not share an effective name; the second one of each group is flagged.
    // Compared as SQL Server does (ignoring case and trailing spaces); an activity whose name is
    // already invalid is skipped, it has its own error.
    if (!nameInvalid) {
      const effectiveName = typeof rawName === 'string' ? rawName : a.id;
      const key = effectiveName.replace(/ +$/, '').toLowerCase();
      const owner = nameOwner.get(key);
      if (owner === undefined) nameOwner.set(key, a.id);
      else {
        errors.push(
          makeIssue(
            'ACTIVITY_NAME_DUPLICATE',
            'activityNameDuplicate',
            { name: a.name, effective: effectiveName, other: owner },
            { activityId: a.id },
          ),
        );
      }
    }

    const locked = lockedActivityNames[a.id];
    // an invalid name is already reported once; do not add the locked error on top of it
    if (locked !== undefined && !nameInvalid) {
      // the engine falls back to the activity id when there is no activityName
      const current = (a.properties as { activityName?: string } | undefined)?.activityName || a.id;
      if (current !== locked) {
        errors.push(
          makeIssue(
            'ACTIVITY_NAME_LOCKED',
            'activityNameLocked',
            { name: a.name, current, locked },
            { activityId: a.id },
          ),
        );
      }
    }

    // outcome keys end up inside `var == 'key'` and are read back by single-quote patterns
    for (const key of getHandleIds(a)) {
      if (hasForbiddenOutcomeChars(key)) {
        errors.push(
          makeIssue(
            'OUTCOME_KEY_CHARS',
            'outcomeKeyChars',
            { name: a.name, key },
            { activityId: a.id },
          ),
        );
      }
    }
    // an outcome expression (decisionConditions / routingConditions) naming another activity's variable
    const own = a.id.replace(/-/g, '_');
    const reported = new Set<string>();
    for (const field of ['decisionConditions', 'routingConditions'] as const) {
      const map = (a.properties as Record<string, unknown> | undefined)?.[field];
      if (!map || typeof map !== 'object') continue;
      for (const expr of Object.values(map)) {
        for (const variable of unknownDecisionVariables(expr, known)) {
          if (reported.has(variable)) continue;
          reported.add(variable);
          const suffix = variable.slice(variable.lastIndexOf('_') + 1);
          errors.push(
            field === 'decisionConditions'
              ? makeIssue(
                  'UNKNOWN_DECISION_VARIABLE',
                  'unknownDecisionVariableOwn',
                  { name: a.name, variable, suggestion: `${own}_${suffix}` },
                  { activityId: a.id },
                )
              : makeIssue(
                  'UNKNOWN_DECISION_VARIABLE',
                  'unknownDecisionVariable',
                  { name: a.name, variable },
                  { activityId: a.id },
                ),
          );
        }
      }
    }
    if (a.type === 'SwitchActivity') {
      const cases = (a.properties as { cases?: unknown } | undefined)?.cases;
      for (const c of Array.isArray(cases) ? cases : []) {
        const suggestion = typeof c === 'string' ? switchCaseOperatorFix(c) : null;
        if (suggestion)
          errors.push(
            makeIssue(
              'INVALID_SWITCH_CASE_OPERATOR',
              'invalidSwitchCaseOperator',
              { name: a.name, case: c, suggestion },
              { activityId: a.id },
            ),
          );
      }
    }
    if (a.type === 'ForkActivity') {
      errors.push(...forkIssues(a, outs));
      // the Join names its Fork (`forkId`); a Fork nobody names can never be joined
      const joined = activities.some(
        j =>
          j.type === 'JoinActivity' &&
          (j.properties as { forkId?: string } | undefined)?.forkId === a.id,
      );
      if (!joined) {
        errors.push(
          makeIssue('FORK_WITHOUT_JOIN', 'forkWithoutJoin', { name: a.name }, { activityId: a.id }),
        );
      }
    }
    if (a.type === 'JoinActivity') errors.push(...joinIssues(a, byId));
    if (a.type === 'FanOutTaskActivity') errors.push(...fanOutIssues(a));

    // Every outcome needs a matching Conditional edge or a Normal fallback.
    // (A Fork's ports are routed by `branchId`, not by a condition: see forkIssues.)
    const outcomes = a.type === 'ForkActivity' ? [] : getHandleIds(a);
    if (outcomes.length > 0 && outs.length > 0) {
      const hasFallback = outs.some(t => t.type === 'Normal');
      if (!hasFallback) {
        for (const outcome of outcomes) {
          const covered = outs.some(t => conditionMentions(t.condition, outcome));
          if (!covered) {
            // Switch `default` is a handle the builder synthesises, not a declared case, and
            // `recall_to_meeting` only happens when a secretary recalls an item: leaving either
            // unrouted is a warning, every declared outcome is an error.
            const synthesized =
              (a.type === 'SwitchActivity' && outcome === 'default') ||
              (a.type === 'ApprovalActivity' && outcome === 'recall_to_meeting');
            (synthesized ? warnings : errors).push(
              makeIssue(
                'OUTCOME_UNROUTED',
                'outcomeUnrouted',
                { name: a.name, outcome },
                { activityId: a.id },
              ),
            );
          }
        }
      }
    }

    const seen = new Map<string, string>();
    for (const t of outs) {
      const key = t.condition?.replace(/\s+/g, ' ').trim();
      if (!key) continue;
      const dup = seen.get(key);
      if (dup) {
        warnings.push(
          makeIssue(
            'DUPLICATE_CONDITION',
            'duplicateCondition',
            { name: a.name, first: dup, second: t.id },
            { activityId: a.id, transitionId: t.id },
          ),
        );
      } else {
        seen.set(key, t.id);
      }
    }
  }

  // Two Joins naming the same Fork: the second can never be the one the Fork waits for
  const joinFor = new Map<string, string>();
  for (const a of activities) {
    if (a.type !== 'JoinActivity') continue;
    const forkId = (a.properties as { forkId?: string } | undefined)?.forkId;
    if (!forkId?.trim()) continue;
    if (!joinFor.has(forkId)) joinFor.set(forkId, a.id);
    else
      errors.push(
        makeIssue('DUPLICATE_JOIN_FOR_FORK', 'duplicateJoinForFork', {}, { activityId: a.id }),
      );
  }

  // Everything reachable from a Fork's branch transitions (those carrying a branchId, of any type)
  // up to a Join runs in parallel with its siblings, so it must not need a human decision of its
  // own kind, fan out per company, or fork again. Each activity is reported once, whatever forks
  // reach it. Activities that run BEFORE the Fork (reachable from Start without passing through
  // it) are never part of a branch, so a route-back to one of them is not followed.
  const reportedInBranch = new Set<string>();
  const reportedJoins = new Set<string>();
  const reportedDeadEnd = new Set<string>();
  for (const fork of activities.filter(a => a.type === 'ForkActivity')) {
    const preFork = new Set<string>();
    const pre = starts.map(a => a.id).filter(id => id !== fork.id);
    while (pre.length) {
      const id = pre.shift()!;
      if (preFork.has(id) || id === fork.id) continue;
      preFork.add(id);
      for (const t of outgoing.get(id) ?? []) pre.push(t.to);
    }

    const seen = new Set<string>();
    const queue = (outgoing.get(fork.id) ?? [])
      .filter(t => typeof t.properties?.branchId === 'string')
      .map(t => t.to);
    while (queue.length) {
      const id = queue.shift()!;
      const act = byId.get(id);
      if (seen.has(id) || !act || id === fork.id || preFork.has(id)) continue;
      seen.add(id);
      if (act.type === 'JoinActivity') {
        // a branch may only end at ITS Join
        const forkId = (act.properties as { forkId?: string } | undefined)?.forkId;
        // a blank forkId is already JOIN_FORK_REQUIRED
        if (forkId?.trim() && forkId !== fork.id && !reportedJoins.has(id)) {
          reportedJoins.add(id);
          errors.push(
            makeIssue(
              'FORK_JOIN_MISMATCH',
              'forkJoinMismatch',
              { name: act.name, forkId, fork: fork.name },
              { activityId: act.id },
            ),
          );
        }
        continue;
      }
      if (FORK_BRANCH_FORBIDDEN.has(act.type) && !reportedInBranch.has(id)) {
        reportedInBranch.add(id);
        errors.push(
          makeIssue(
            'FORK_BRANCH_ACTIVITY',
            'forkBranchActivity',
            { name: act.name, type: act.type, fork: fork.name },
            { activityId: act.id },
          ),
        );
      }
      // a step with no Normal/Conditional way out can end the branch without reaching its Join
      // (Exception / Timeout edges are not followed in the normal flow): the Join waits forever
      const hasWayOut = (outgoing.get(id) ?? []).some(
        t => t.type === 'Normal' || t.type === 'Conditional',
      );
      if (!hasWayOut && !reportedDeadEnd.has(id)) {
        reportedDeadEnd.add(id);
        errors.push(
          makeIssue(
            'FORK_BRANCH_NEVER_JOINS',
            'forkBranchNeverJoins',
            { name: act.name },
            { activityId: act.id },
          ),
        );
      }
      for (const t of outgoing.get(id) ?? []) queue.push(t.to);
    }
  }

  // Reachability from Start
  if (starts.length === 1) {
    const reached = new Set<string>([starts[0].id]);
    const queue = [starts[0].id];
    while (queue.length) {
      for (const t of outgoing.get(queue.shift()!) ?? []) {
        if (!reached.has(t.to)) {
          reached.add(t.to);
          queue.push(t.to);
        }
      }
    }
    for (const a of activities) {
      if (!reached.has(a.id)) {
        errors.push(
          makeIssue('UNREACHABLE', 'unreachable', { name: a.name }, { activityId: a.id }),
        );
      }
    }
  }

  return { errors, warnings };
}

/**
 * Mirrors ForkActivity.ValidateAsync plus the routing the engine needs: it starts a branch only
 * through an outgoing transition whose `properties.branchId` equals the branch id.
 */
function forkIssues(a: Activity, outs: Transition[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const props = (a.properties ?? {}) as Partial<ForkProperties>;
  const at = { activityId: a.id };

  const branches = normalizeBranches(props.branches);
  if (branches.length === 0) {
    issues.push(makeIssue('FORK_NO_BRANCHES', 'forkNoBranches', { name: a.name }, at));
  }
  const seen = new Set<string>();
  for (const b of branches) {
    if (!b.id?.trim()) {
      issues.push(makeIssue('FORK_BRANCH_ID', 'forkBranchIdMissing', { name: a.name }, at));
    } else if (seen.has(b.id)) {
      issues.push(
        makeIssue('FORK_BRANCH_ID', 'forkBranchIdDuplicate', { name: a.name, branch: b.id }, at),
      );
    }
    seen.add(b.id);
    if (!b.name?.trim()) {
      issues.push(
        makeIssue('FORK_BRANCH_NAME', 'forkBranchName', { name: a.name, branch: b.id }, at),
      );
    }
    if (!outs.some(t => t.properties?.branchId === b.id)) {
      issues.push(
        makeIssue(
          'FORK_BRANCH_UNROUTED',
          'forkBranchUnrouted',
          { name: a.name, branch: b.name || b.id },
          at,
        ),
      );
    }
  }
  for (const t of outs) {
    const branchId = t.properties?.branchId;
    if (typeof branchId !== 'string' || !seen.has(branchId)) {
      issues.push(
        makeIssue(
          'FORK_EDGE_BRANCH',
          'forkEdgeBranch',
          { name: a.name, id: t.id, branch: String(branchId ?? '') },
          { ...at, transitionId: t.id },
        ),
      );
    }
  }
  if (
    props.forkType !== undefined &&
    !(FORK_TYPES as readonly unknown[]).includes(props.forkType)
  ) {
    issues.push(
      makeIssue('FORK_TYPE', 'forkType', { name: a.name, allowed: FORK_TYPES.join(', ') }, at),
    );
  }
  if (props.maxConcurrency !== undefined) {
    const n = toNumber(props.maxConcurrency);
    if (n === undefined || n <= 0) {
      issues.push(makeIssue('FORK_MAX_CONCURRENCY', 'forkMaxConcurrency', { name: a.name }, at));
    }
  }
  return issues;
}

/** Mirrors JoinActivity.ValidateAsync; `forkId` is the id of a Fork activity in this graph. */
function joinIssues(a: Activity, byId: Map<string, Activity>): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const props = (a.properties ?? {}) as Partial<JoinProperties>;
  const at = { activityId: a.id };

  if (!props.forkId?.trim()) {
    issues.push(makeIssue('JOIN_FORK_REQUIRED', 'joinForkRequired', { name: a.name }, at));
  } else if (byId.get(props.forkId)?.type !== 'ForkActivity') {
    issues.push(
      makeIssue('JOIN_FORK_MISSING', 'joinForkMissing', { name: a.name, forkId: props.forkId }, at),
    );
  }
  const oneOf = (
    value: unknown,
    allowed: readonly string[],
    key: 'joinMerge' | 'joinTimeoutAction',
  ) => {
    if (value !== undefined && !allowed.includes(value as string)) {
      issues.push(makeIssue('JOIN_VALUE', key, { name: a.name, allowed: allowed.join(', ') }, at));
    }
  };
  // Every branch opens its task at once, so a Join that continues after fewer would orphan the rest.
  if (props.joinType !== undefined && props.joinType !== 'all') {
    issues.push(
      makeIssue(
        'JOIN_VALUE',
        'joinTypeOnlyAll',
        { name: a.name, value: String(props.joinType) },
        at,
      ),
    );
  }
  oneOf(props.mergeStrategy, MERGE_STRATEGIES, 'joinMerge');
  oneOf(props.timeoutAction, JOIN_TIMEOUT_ACTIONS, 'joinTimeoutAction');
  if (props.timeoutMinutes !== undefined && (toNumber(props.timeoutMinutes) ?? -1) < 0) {
    issues.push(makeIssue('JOIN_VALUE', 'joinTimeoutMinutes', { name: a.name }, at));
  }
  return issues;
}

/**
 * Fan-out stages are referenced by name (`initialStage`, `actions[].to`); the engine throws on
 * an initial stage that does not exist and cannot move a company to a missing one.
 */
function fanOutIssues(a: Activity): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const props = (a.properties ?? {}) as Partial<FanOutTaskProperties>;
  const stages = props.stages ?? [];
  if (stages.length === 0) return issues;
  const names = new Set(stages.map(s => s.name));
  const at = { activityId: a.id };
  if (props.initialStage && !names.has(props.initialStage)) {
    issues.push(
      makeIssue(
        'FANOUT_STAGE_REF',
        'fanOutInitialStage',
        { name: a.name, stage: props.initialStage },
        at,
      ),
    );
  }
  for (const s of stages) {
    for (const act of s.actions ?? []) {
      if (act.to && !names.has(act.to)) {
        issues.push(
          makeIssue(
            'FANOUT_STAGE_REF',
            'fanOutActionStage',
            { name: a.name, action: act.value, from: s.name, stage: act.to },
            at,
          ),
        );
      }
    }
  }
  return issues;
}

/**
 * Identifiers `<prefix>_decisionTaken` / `<prefix>_decision` outside quotes whose prefix is not
 * the normalised id of an activity. Same rule as the backend's UnknownDecisionVariable check.
 */
function unknownDecisionVariables(expr: unknown, known: Set<string>): string[] {
  if (typeof expr !== 'string') return [];
  const code = expr.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, "''");
  const found = new Set<string>();
  for (const m of code.matchAll(/\b([A-Za-z0-9_]+?)_(decisionTaken|decision)\b/g)) {
    if (!known.has(m[1])) found.add(m[0]);
  }
  return [...found];
}

/** `decision == 'X'`, `case == 'X'`, `meetingOutcome == 'X'`, `result == true` … */
function conditionMentions(condition: string | null, outcome: string): boolean {
  if (!condition) return false;
  const re = new RegExp(
    `==\\s*(?:'${escape(outcome)}'|"${escape(outcome)}"|${escape(outcome)}\\b)`,
  );
  return re.test(condition);
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
