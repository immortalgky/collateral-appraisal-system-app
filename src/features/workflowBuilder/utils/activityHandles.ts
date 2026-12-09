import type {
  Activity,
  ApprovalProperties,
  ForkProperties,
  RoutingProperties,
  SwitchProperties,
  TaskProperties,
} from '../types';
import { normalizeBranches } from '../mappers/fork';

/**
 * The engine's outcome vocabulary for one activity = the ids of its labelled
 * output handles. Node components and the React Flow adapter MUST both use this
 * so an edge is never given a `sourceHandle` the node does not render.
 *
 * Empty array = the node has a single unnamed output handle.
 */
export function getHandleIds(activity: Pick<Activity, 'type' | 'properties'>): string[] {
  const props = activity.properties ?? {};
  switch (activity.type) {
    case 'TaskActivity':
      return Object.keys((props as Partial<TaskProperties>).decisionConditions ?? {});
    case 'RoutingActivity': {
      const p = props as Partial<RoutingProperties>;
      const keys = Object.keys(p.routingConditions ?? {});
      if (p.defaultDecision && !keys.includes(p.defaultDecision)) keys.push(p.defaultDecision);
      return keys;
    }
    case 'IfElseActivity':
      return ['true', 'false'];
    case 'SwitchActivity':
      return [...((props as Partial<SwitchProperties>).cases ?? []), 'default'];
    case 'ForkActivity':
      // one source handle per branch; the handle id is the branch id (= `branchId` on the edge)
      return normalizeBranches((props as Partial<ForkProperties>).branches).map(b => b.id);
    case 'ApprovalActivity': {
      // The engine emits only: majority.targetVote (default 'approve'), 'route_back' (a vote, so
      // only when voteOptions allows it; the default options include it), 'recall_to_meeting',
      // or a decisionConditions key. A 'reject' vote leaves the round pending, and voteMovements
      // only stamps a movement, so neither adds an outcome.
      const p = props as Partial<ApprovalProperties>;
      return unique([
        ...Object.keys(p.decisionConditions ?? {}),
        p.majority?.targetVote ?? 'approve',
        ...(offersRouteBack(p) ? ['route_back'] : []),
        'recall_to_meeting',
      ]);
    }
    case 'CompanySelectionActivity':
      return ['company_selected', 'no_match'];
    case 'InternalFollowupSelectionActivity':
      return ['staff_selected', 'no_match'];
    case 'MeetingActivity':
      // The engine writes `meetingOutcome`, not `decision`, for this node.
      return ['released', 'route_back'];
    default:
      return [];
  }
}

/**
 * Outcome keys are written into conditions as `var == 'key'` and read back by single-quote
 * patterns (ports, rename, labels), so a key may not contain a quote or a backslash.
 */
export function hasForbiddenOutcomeChars(key: string): boolean {
  return /['"\\]/.test(key);
}

/**
 * Handles an activity has WITHOUT a row of the key list its form edits (Switch `default`, Approval
 * `route_back` / `recall_to_meeting`). No key row may rename from or to one of these: its edges
 * belong to the engine's outcome, not to a row that happens to share its name.
 */
export function getFixedHandleIds(activity: Pick<Activity, 'type' | 'properties'>): string[] {
  switch (activity.type) {
    case 'SwitchActivity':
      return ['default'];
    case 'ApprovalActivity':
      return [
        ...(offersRouteBack(activity.properties as Partial<ApprovalProperties>)
          ? ['route_back']
          : []),
        'recall_to_meeting',
      ];
    default:
      return [];
  }
}

const DEFAULT_VOTE_OPTIONS = ['approve', 'reject', 'route_back'];

/** `route_back` is an outcome only when voteOptions allows it (votes match case-insensitively). */
function offersRouteBack(p: Partial<ApprovalProperties> | undefined): boolean {
  return (p?.voteOptions ?? DEFAULT_VOTE_OPTIONS).some(v => v.toLowerCase() === 'route_back');
}

function unique(ids: string[]): string[] {
  return Array.from(new Set(ids));
}

/** Variable the engine writes the outcome into; null = single unnamed output. */
export function getOutcomeVariable(type: string): 'decision' | 'case' | 'meetingOutcome' | null {
  switch (type) {
    case 'TaskActivity':
    case 'ApprovalActivity':
    case 'RoutingActivity':
    case 'CompanySelectionActivity':
    case 'InternalFollowupSelectionActivity':
      return 'decision';
    case 'SwitchActivity':
      return 'case';
    case 'MeetingActivity':
      return 'meetingOutcome';
    default:
      return null;
  }
}

/** Condition pre-filled when a transition is dragged out of outcome port `handle`. */
export function portCondition(type: string, handle: string | null | undefined): string | null {
  if (!handle) return null;
  if (type === 'IfElseActivity') return `result == ${handle}`;
  const v = getOutcomeVariable(type);
  return v ? `${v} == '${handle}'` : null;
}

const CLAUSE_VARS = '(?:decision|case|meetingOutcome|result)';

/**
 * Edge label = the clauses that are NOT the port clause (the port row already names
 * the outcome). `decision == 'proceed' && a == 'B'` from port `proceed` → `a == 'B'`.
 */
export function edgeLabel(condition: string | null | undefined, handle?: string | null): string {
  const text = (condition ?? '').trim();
  if (!text) return '';
  if (!handle) return text;
  const port = new RegExp(
    `^\\(?\\s*${CLAUSE_VARS}\\s*==\\s*(?:'${escapeRe(handle)}'|${escapeRe(handle)})\\s*\\)?$`,
  );
  return text
    .split('&&')
    .map(c => c.trim())
    .filter(c => c && !port.test(c))
    .join(' · ');
}

/** Rewrites `decision == 'old'` → `decision == 'new'` (any outcome variable). */
export function renameOutcomeInCondition(
  condition: string | null,
  oldKey: string,
  newKey: string,
): string | null {
  if (!condition) return condition;
  const re = new RegExp(`(${CLAUSE_VARS}\\s*==\\s*')${escapeRe(oldKey)}(')`, 'g');
  return condition.replace(re, `$1${newKey.replace(/\$/g, '$$$$')}$2`);
}

/** Outcomes that send the flow backwards; auto layout ranks on the others only. */
export const BACK_PORTS = new Set([
  'route_back',
  'route_back_ext_admin',
  'route_back_ext_checker',
  'cancel',
  'request_more_info',
  'recall_to_meeting',
  'no_match',
]);

/** Human label for a port: Task actions carry one, everything else humanises the key. */
export function portLabel(activity: Pick<Activity, 'type' | 'properties'>, handle: string): string {
  if (activity.type === 'TaskActivity') {
    const p = activity.properties as Partial<TaskProperties>;
    const expr = p.decisionConditions?.[handle];
    const m = /==\s*'([^']*)'/.exec(expr ?? '');
    const action = m ? p.actions?.find(a => a.value === m[1]) : undefined;
    if (action?.label) return action.label;
  }
  if (activity.type === 'RoutingActivity') {
    const p = activity.properties as Partial<RoutingProperties>;
    if (p.defaultDecision === handle) return `${humanize(handle)} (default)`;
  }
  if (activity.type === 'SwitchActivity') return handle;
  if (activity.type === 'ForkActivity') {
    const branch = normalizeBranches(
      (activity.properties as Partial<ForkProperties>).branches,
    ).find(b => b.id === handle);
    return branch?.name || handle;
  }
  return humanize(handle);
}

export function portMovement(
  activity: Pick<Activity, 'type' | 'properties'>,
  handle: string,
): string | undefined {
  if (activity.type === 'TaskActivity') {
    const p = activity.properties as Partial<TaskProperties>;
    const expr = p.decisionConditions?.[handle];
    const m = /==\s*'([^']*)'/.exec(expr ?? '');
    return m ? p.actions?.find(a => a.value === m[1])?.movement : undefined;
  }
  if (activity.type === 'ApprovalActivity') {
    return (activity.properties as Partial<ApprovalProperties>).voteMovements?.[handle];
  }
  return undefined;
}

export function humanize(key: string): string {
  const s = key.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** `PT72H` → `72h`, `P2DT4H` → `2d 4h`. */
export function formatDuration(iso: string | undefined): string {
  if (!iso) return '';
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso);
  if (!m) return iso;
  const out = [m[1] && `${m[1]}d`, m[2] && `${m[2]}h`, m[3] && `${m[3]}m`, m[4] && `${m[4]}s`]
    .filter(Boolean)
    .join(' ');
  return out || iso;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Distinct strategies across the legacy string + initial + revisit lists. */
export function strategyCount(props: Partial<TaskProperties> | undefined): number {
  const set = new Set<string>();
  String(props?.assignmentStrategies ?? '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .forEach(s => set.add(s));
  props?.initialAssignmentStrategies?.forEach(s => set.add(s));
  props?.revisitAssignmentStrategies?.forEach(s => set.add(s));
  return set.size;
}
