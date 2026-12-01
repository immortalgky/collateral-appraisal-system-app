import type { AppraisalType, ItemDecision, MeetingStatus } from './api/types';

/**
 * Permission strings for the Meeting feature.
 * These must match the policy names registered on the backend
 * (WorkflowModule.cs: MeetingAdmin, MeetingSecretary, CommitteeMember).
 */
export const MEETING_PERMISSIONS = {
  ADMIN: 'MEETING_ADMIN',
  SECRETARY: 'MEETING_SECRETARY',
  COMMITTEE_MEMBER: 'COMMITTEE_MEMBER',
} as const;

/**
 * Every position the backend enum can return, in display order.
 *
 * Risk / Appraisal / Credit / Member are RETIRED — they can no longer be assigned, but they remain
 * on the backend enum because Position is persisted as the enum name and existing rosters and
 * historical votes still hold them. Keep them here so those values still typecheck and render.
 * For what a user may CHOOSE, use `useSelectablePositions()`.
 *
 * `as const` preserves the tuple type so `CommitteeMemberPosition` stays derivable.
 */
export const POSITION_OPTIONS = [
  'Chairman',
  'Director',
  'Secretary',
  'UW',
  'Risk',
  'Appraisal',
  'Credit',
  'Member',
] as const;

/**
 * Positions a user may assign today. Mirrors `CommitteeMemberPositions.Selectable` on the backend
 * and the `MeetingPosition` general-parameter group.
 *
 * Used as the fallback when that parameter group has not been seeded yet, so the dropdown is never
 * empty; the group itself is the source of truth at runtime.
 */
export const SELECTABLE_POSITIONS = ['Chairman', 'Director', 'Secretary', 'UW'] as const;

/** The general-parameter group backing the position dropdowns. */
export const MEETING_POSITION_PARAMETER_GROUP = 'MeetingPosition';

/**
 * Preselected position when adding a member. Not `Member` — that position is retired, so the
 * backend would reject the default on save.
 */
export const DEFAULT_MEMBER_POSITION = 'Director';

/**
 * Positions that are on the roster but never cast an approval vote.
 *
 * Mirrors `CommitteeMemberPositions.CanVote` on the backend: the Secretary convenes the meeting and
 * releases its items, so `Meeting.ReleaseItem` leaves them out of the approver roster handed to the
 * approval round. They stay on the roster — the invitation and minutes still list them.
 */
export const NON_VOTING_POSITIONS: readonly string[] = ['Secretary'];

/** Whether a roster member with this position is one of the item's approvers. */
export const canVote = (position: string | null | undefined): boolean =>
  !!position && !NON_VOTING_POSITIONS.includes(position);

/** All 7 effective statuses in display order. */
export const MEETING_STATUS_OPTIONS: MeetingStatus[] = [
  'New',
  'InvitationSent',
  'InProgress',
  'RoutedBack',
  'AwaitingVotes',
  'Ended',
  'Cancelled',
];

export const MEETING_STATUS_LABELS: Record<MeetingStatus, string> = {
  New: 'New',
  InvitationSent: 'Invitation Sent',
  InProgress: 'In Progress',
  RoutedBack: 'Routed Back',
  AwaitingVotes: 'Awaiting votes',
  Ended: 'Ended',
  Cancelled: 'Cancelled',
};

export const MEETING_STATUS_BADGE_VARIANT: Record<
  MeetingStatus,
  'info' | 'primary' | 'warning' | 'secondary' | 'success' | 'danger'
> = {
  New: 'info',
  InvitationSent: 'primary',
  InProgress: 'warning',
  RoutedBack: 'secondary',
  AwaitingVotes: 'warning',
  Ended: 'success',
  Cancelled: 'danger',
};

/** Statuses in which cut-off is permitted. */
export const CUT_OFF_ELIGIBLE: ReadonlySet<MeetingStatus> = new Set(['New', 'InvitationSent']);

/** Statuses in which the meeting can be edited. */
export const EDIT_ELIGIBLE: ReadonlySet<MeetingStatus> = new Set(['New', 'InvitationSent']);

/** Statuses in which the meeting can be cancelled. */
export const CANCEL_ELIGIBLE: ReadonlySet<MeetingStatus> = new Set(['New', 'InvitationSent']);

/**
 * Statuses in which the meeting can be manually ended.
 * Mirrors the backend Meeting.EndNow guard — an in-progress meeting (InvitationSent + StartAt
 * passed, surfaced as InProgress) or one AwaitingVotes. From AwaitingVotes the backend answers 409
 * while any approval round is still open; it is the fallback if the automatic end misses a race.
 */
export const END_ELIGIBLE: ReadonlySet<MeetingStatus> = new Set(['InProgress', 'AwaitingVotes']);

/** Statuses in which the invitation can be re-sent (idempotent on the backend). */
export const RESEND_INVITATION_ELIGIBLE: ReadonlySet<MeetingStatus> = new Set([
  'InvitationSent',
  'InProgress',
]);

/**
 * Statuses in which Release / RouteBack item actions are shown.
 * Decisions only happen once the meeting has actually started (InProgress) or an
 * item has been routed back — not in InvitationSent where StartAt is still in the future.
 */
export const ITEM_ACTION_ELIGIBLE: ReadonlySet<MeetingStatus> = new Set([
  'InProgress',
  'RoutedBack',
]);

/**
 * Statuses in which an item can be removed from the meeting (returns the queue
 * item to the queue). Mirrors the backend's EnsureMutableStatus guard on
 * Meeting.RemoveItem — only allowed before the meeting actually starts.
 */
export const ITEM_REMOVE_ELIGIBLE: ReadonlySet<MeetingStatus> = new Set(['New', 'InvitationSent']);

/**
 * Statuses in which a Released decision item can be recalled back to Pending.
 * Includes `AwaitingVotes` and `Ended` — releasing the last item is the most likely accident, and
 * `Meeting.UndoRelease` reopens an Ended meeting as part of the recall.
 * Deliberately broader than `ITEM_ACTION_ELIGIBLE` (no `Ended` there): do not
 * "align" the two sets, they gate different actions with different rules.
 */
export const ITEM_RECALL_ELIGIBLE: ReadonlySet<MeetingStatus> = new Set([
  'InProgress',
  'RoutedBack',
  'AwaitingVotes',
  'Ended',
]);

// ── Detail page presentation ─────────────────────────────────────────────────
// Everything below is display-only. It must never be used to gate an action —
// the *_ELIGIBLE sets above are the single source of truth for that, because they
// mirror the backend's own guards.

/**
 * Which shape the detail page takes for a given status.
 * - `prep`    — before the meeting runs: readiness, roster, agenda, item curation
 * - `session` — live: progress, current-item focus, fast decisions, polling
 * - `minutes` — finished: outcome summary, totals, decision record, vote results
 * - `archived`— cancelled: muted read-only record
 */
export type MeetingMode = 'prep' | 'session' | 'minutes' | 'archived';

export const MEETING_MODE_BY_STATUS: Record<MeetingStatus, MeetingMode> = {
  New: 'prep',
  InvitationSent: 'prep',
  InProgress: 'session',
  RoutedBack: 'session',
  AwaitingVotes: 'session',
  Ended: 'minutes',
  Cancelled: 'archived',
};

export const getMeetingMode = (status: MeetingStatus): MeetingMode =>
  MEETING_MODE_BY_STATUS[status] ?? 'prep';

/** Poll interval for live session mode, in ms. */
export const SESSION_POLL_INTERVAL_MS = 15_000;

/** Hex colours for the decision donut/bars — recharts needs real colours, not Tailwind classes. */
export const DECISION_CHART_COLORS: Record<ItemDecision, string> = {
  Pending: '#9ca3af',
  Released: '#10b981',
  RoutedBack: '#ef4444',
};

/** Per-decision row accent + badge classes, so item state is scannable at a glance. */
/**
 * Per-decision row accent. Pending is transparent on purpose — it's the default state, and a
 * grey bar on every undecided row is noise rather than signal in a borderless table. Only
 * resolved states earn an accent.
 */
export const DECISION_ROW_ACCENT: Record<ItemDecision, string> = {
  Pending: 'border-l-transparent',
  Released: 'border-l-emerald-500',
  RoutedBack: 'border-l-red-500',
};

/** Colour per appraisal-type group for the value distribution bar. */
export const DECISION_GROUP_COLORS: Record<string, string> = {
  New: '#3b82f6',
  ReAppraisal: '#8b5cf6',
  Progressive: '#f59e0b',
  PreAppraisal: '#14b8a6',
};

/**
 * Accent per acknowledgement group — urgent reads warm, standard stays neutral.
 * Keyed by the raw grouping value on the wire ('2' = urgent, '1' = standard).
 */
export const ACK_GROUP_COLORS: Record<string, string> = {
  '2': '#f97316',
  '1': '#64748b',
};

/**
 * Colours for known workflow `voteOptions`. Vote keys are config-driven, so anything not
 * listed here falls back to a neutral colour rather than breaking the chart.
 */
export const VOTE_COLORS: Record<string, string> = {
  approve: '#10b981',
  reject: '#ef4444',
  route_back: '#f59e0b',
};

export const VOTE_FALLBACK_COLOR = '#9ca3af';

/**
 * Soft tinted button/pill recipes.
 *
 * The shared `Button` variants are solid fills, which is right for a page's primary action but
 * far too loud repeated down every row of a table. These are the muted counterparts: tinted
 * background, matching inset ring, 700-weight text for contrast. Declared once here so the
 * decision buttons and the secondary toolbar buttons can't drift apart.
 */
export const SOFT_TONES = {
  emerald:
    'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-200 dark:ring-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 focus-visible:ring-2 focus-visible:ring-emerald-400',
  red: 'bg-(--palette-req-wash) text-(--palette-req) ring-1 ring-inset ring-(--palette-req-line) hover:bg-red-100 dark:hover:bg-red-500/20 focus-visible:ring-2 focus-visible:ring-red-400',
  amber:
    'bg-(--palette-warn-wash) text-(--palette-warn) ring-1 ring-inset ring-amber-200 dark:ring-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/20 focus-visible:ring-2 focus-visible:ring-amber-400',
  primary:
    'bg-primary/10 text-(--palette-primary-text) ring-1 ring-inset ring-primary/20 hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-primary/40',
  info: 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 ring-1 ring-inset ring-blue-200 dark:ring-blue-500/30 hover:bg-blue-100 dark:hover:bg-blue-500/20 focus-visible:ring-2 focus-visible:ring-blue-400',
  slate:
    'bg-(--palette-surface-2) text-(--palette-ink) ring-1 ring-inset ring-(--palette-line) hover:bg-(--palette-surface-3) focus-visible:ring-2 focus-visible:ring-(--palette-line-strong)',
  /**
   * Quiet white-background action. For toolbar buttons that are always available regardless of
   * status (Documents, Resend Invitation) — a filled tint gives them more weight than they earn
   * beside the status's primary action. Colour is carried by the icon instead of the fill.
   */
  white:
    'bg-(--palette-surface) text-(--palette-ink) ring-1 ring-inset ring-(--palette-line) hover:bg-(--palette-surface-2) hover:ring-(--palette-line-strong) focus-visible:ring-2 focus-visible:ring-(--palette-line-strong)',
  /**
   * Destructive toolbar actions: soft at rest so Cancel doesn't shout beside the primary action,
   * filling solid on hover to confirm its weight at the moment of commitment. Distinct from
   * `red`, which stays soft — a table row's Route Back shouldn't flare red on mouse-over.
   */
  danger:
    'bg-(--palette-req-wash) text-(--palette-req) ring-1 ring-inset ring-(--palette-req-line) hover:bg-red-600 hover:text-white hover:ring-red-600 focus-visible:ring-2 focus-visible:ring-red-400',
} as const;

export type SoftTone = keyof typeof SOFT_TONES;

/**
 * The single action rendered solid for a given status — everything else on the toolbar is a soft
 * tint. One solid button per screen is what gives the toolbar a focal point; a row of competing
 * saturated buttons reads as a rainbow and tells the user nothing about what to do next.
 *
 * `null` for terminal statuses, where nothing is the obvious next step.
 */
export type PrimaryToolbarAction = 'cutOff' | 'sendInvitation' | 'end' | null;

export const getPrimaryToolbarAction = (
  status: MeetingStatus,
  hasItems: boolean,
): PrimaryToolbarAction => {
  switch (status) {
    case 'New':
      // Nothing to invite anyone to until the meeting has items — cut-off comes first.
      return hasItems ? 'sendInvitation' : 'cutOff';
    case 'InvitationSent':
      return 'cutOff';
    case 'InProgress':
    case 'RoutedBack':
      return 'end';
    default:
      return null;
  }
};

/** Decision groups in agenda order (3-6). */
export const DECISION_GROUP_ORDER: AppraisalType[] = [
  'New',
  'ReAppraisal',
  'Progressive',
  'PreAppraisal',
];

/** The one violet accent for "this item was moved to another agenda" (chip, open button, card). */
export const AGENDA_ACCENT = {
  border: 'border-violet-600 dark:border-violet-400',
  ring: 'ring-violet-600 dark:ring-violet-400',
  bg: 'bg-violet-50 dark:bg-violet-500/10',
  text: 'text-violet-700 dark:text-violet-300',
  /** Softer border for the passive chip. */
  chipBorder: 'border-violet-200 dark:border-violet-500/30',
} as const;
