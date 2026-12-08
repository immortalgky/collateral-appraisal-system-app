import type { Node, Edge, MarkerType } from '@xyflow/react';
import type { Activity, Transition, WorkflowSchema } from '../types';
import { getHandleIds } from '../utils/activityHandles';

export type ActivityNodeData = Activity & { [key: string]: unknown };

/** The Start activity: flagged, or of the Start type (as the lint reads it). */
export const isStartActivity = (a: { type: string; isStartActivity?: boolean }) =>
  !!a.isStartActivity || a.type === 'StartActivity';

/**
 * The Start that cannot be deleted: the only one. With a second Start (a mistake the lint flags)
 * either can go, so the user can get back to one.
 */
export function protectedStarts(
  nodes: { id: string; data: { type: string; isStartActivity?: boolean } }[],
) {
  const starts = nodes.filter(n => isStartActivity(n.data));
  return new Set(starts.length === 1 ? [starts[0].id] : []);
}

export function activityToNode(activity: Activity): Node<ActivityNodeData> {
  return {
    id: activity.id,
    type: activity.type,
    position: activity.position,
    data: { ...activity },
  };
}

export function transitionToEdge(transition: Transition, sourceActivity?: Activity): Edge {
  return {
    id: transition.id,
    source: transition.from,
    target: transition.to,
    type: 'draggable',
    markerEnd: { type: 'arrowclosed' as MarkerType },
    data: { ...transition },
    sourceHandle: resolveSourceHandle(transition, sourceActivity),
  };
}

/**
 * Resolves the ReactFlow sourceHandle for a transition.
 *
 * Priority:
 * 1. transition.properties._uiSourceHandle (set on save) / legacy sourceHandle
 * 2. Infer from source activity type + condition string
 * 3. Generic `word == 'value'` fallback
 *
 * Every candidate is checked against the handles the node actually renders
 * (getHandleIds). An unknown id would make xyflow drop the edge silently, so it
 * falls back to `undefined` = the node's default handle instead.
 */
function resolveSourceHandle(
  transition: Transition,
  sourceActivity?: Activity,
): string | undefined {
  const handles = sourceActivity ? getHandleIds(sourceActivity) : [];
  const verified = (id: unknown) =>
    typeof id === 'string' && handles.includes(id) ? id : undefined;

  const stored =
    verified(transition.properties?._uiSourceHandle) ??
    verified(transition.properties?.sourceHandle);
  if (stored) return stored;

  // A Fork edge carries its branch in `branchId` and never has a condition.
  if (sourceActivity?.type === 'ForkActivity') return verified(transition.properties?.branchId);

  const condition = transition.condition;
  if (!condition || !sourceActivity || handles.length === 0) return undefined;

  switch (sourceActivity.type) {
    case 'SwitchActivity': {
      const m = condition.match(/case\s*==\s*'([^']+)'/);
      return verified(m ? m[1] : 'default');
    }
    case 'IfElseActivity': {
      const m = condition.match(/result\s*==\s*(true|false)/i);
      return verified(m?.[1].toLowerCase());
    }
    case 'MeetingActivity': {
      const m = condition.match(/meetingOutcome\s*==\s*'([^']+)'/);
      return verified(m?.[1]);
    }
    default: {
      // "decision == 'X' && other == 'Y'" → X
      const m = condition.match(/decision\s*==\s*'([^']+)'/);
      const byDecision = verified(m?.[1]);
      if (byDecision) return byDecision;
    }
  }

  const m = condition.match(/\w+\s*==\s*'([^']+)'/);
  return verified(m?.[1]);
}

export function toReactFlow(schema: WorkflowSchema): {
  nodes: Node<ActivityNodeData>[];
  edges: Edge[];
} {
  const nodes = schema.activities.map(activityToNode);
  const byId = new Map(schema.activities.map(a => [a.id, a]));
  const edges = schema.transitions.map(t => transitionToEdge(t, byId.get(t.from)));
  return { nodes, edges };
}
