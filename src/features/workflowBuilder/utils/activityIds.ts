import { v4 as uuid } from 'uuid';
import { ActivityType, activityNameFromId } from '../types';

/** `CompanySelectionActivity` → `company-selection`; unknown shapes fall back to `activity`. */
export function activitySlug(type: string): string {
  const slug = type
    .replace(/Activity$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'activity';
}

/**
 * Readable id for a new activity: `task-1`, `task-2`, … unique within `existing`.
 * Production schemas use slugs (`appraisal-assignment`), and these ids surface in the
 * Migrate page, so a uuid is only the collision fallback.
 */
export function nextActivityId(
  type: string,
  existing: Iterable<string>,
  /** Extra reason to skip a candidate id. */
  isTaken: (id: string) => boolean = () => false,
): string {
  const taken = new Set(existing);
  const base = activitySlug(type);
  for (let n = 1; n <= 1000; n++) {
    const id = `${base}-${n}`;
    if (!taken.has(id) && !isTaken(id)) return id;
  }
  return uuid();
}

/**
 * Id a user may choose: starts with a letter, then lowercase letters, digits and `-`. Every id in
 * the live workflows fits. The BE columns (`PendingTasks.ActivityId`, `WorkflowInstances.CurrentActivityId`)
 * hold 100 characters.
 */
export const ACTIVITY_ID_PATTERN = /^[a-z][a-z0-9-]*$/;
export const ACTIVITY_ID_MAX = 100;

/** Names compare like SQL Server: no case, no trailing spaces. */
export const nameKey = (name: string) => name.replace(/ +$/, '').toLowerCase();

interface NodeLike {
  id: string;
  data: { properties?: unknown };
}

/** The engine's name for a node: its `activityName` when it is non-empty text, else its id. */
const liveNameKeys = (nodes: NodeLike[]) =>
  new Set(
    nodes.map(n => {
      const name = (n.data.properties as { activityName?: unknown } | undefined)?.activityName;
      return nameKey(typeof name === 'string' && name.trim() ? name : n.id);
    }),
  );

/** Types whose `activityName` property the user can set (the others use their id as name). */
export const hasActivityName = (type: string) =>
  type === ActivityType.TASK ||
  type === ActivityType.APPROVAL ||
  type === ActivityType.FAN_OUT_TASK;

/**
 * Readable id for a new activity that no node and no published version has used. A published
 * version's ids and names stay reserved even after the activity is deleted: the engine's running
 * state is keyed on them.
 */
export function freshActivityId(
  type: string,
  nodes: NodeLike[],
  locked: Record<string, string>,
): string {
  const lockedNames = new Set(Object.values(locked).map(nameKey));
  const nodeIds = new Set(nodes.map(n => nameKey(n.id))); // ids differing only in case collide too
  const liveNames = liveNameKeys(nodes);
  return nextActivityId(
    type,
    [...nodes.map(n => n.id), ...Object.keys(locked)],
    // neither the default activityName (task-1 -> "Task1") nor the id itself (the effective name
    // of an activity with no activityName) may equal a locked or live name
    candidate =>
      [nameKey(activityNameFromId(candidate)), nameKey(candidate)].some(
        k => lockedNames.has(k) || liveNames.has(k),
      ) || nodeIds.has(nameKey(candidate)),
  );
}

/** `Maker Review` -> `maker-review`; '' when nothing usable is left (e.g. a Thai name). */
export function slugFromName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, ACTIVITY_ID_MAX);
  return ACTIVITY_ID_PATTERN.test(slug) ? slug : '';
}

/** The variable the engine writes the decision to, keyed on the id; null when the type has none. */
export function decisionVariable(type: string, id: string): string | null {
  const key = id.replace(/-/g, '_');
  if (type === ActivityType.TASK) return `${key}_decisionTaken`;
  if (type === ActivityType.APPROVAL) return `${key}_decision`;
  return null;
}

export type NewActivityError =
  | 'nameRequired'
  | 'nameTaken'
  | 'idRequired'
  | 'idFormat'
  | 'idTooLong'
  | 'idTaken';

/** First reason a new activity with this id and name cannot be created, or null. */
export function checkNewActivity(
  type: string,
  id: string,
  name: string,
  nodes: NodeLike[],
  locked: Record<string, string>,
): NewActivityError | null {
  const trimmed = name.trim();
  if (!trimmed) return 'nameRequired';
  if (!id) return 'idRequired';
  if (id.length > ACTIVITY_ID_MAX) return 'idTooLong';
  if (!ACTIVITY_ID_PATTERN.test(id)) return 'idFormat';
  const key = nameKey(id);
  const usedIds = [...nodes.map(n => n.id), ...Object.keys(locked)];
  if (usedIds.some(u => nameKey(u) === key)) return 'idTaken';
  const taken = new Set([...liveNameKeys(nodes), ...Object.values(locked).map(nameKey)]);
  if (hasActivityName(type)) return taken.has(nameKey(trimmed)) ? 'nameTaken' : null;
  // no activityName: the engine names the activity by its id
  return taken.has(key) ? 'idTaken' : null;
}
