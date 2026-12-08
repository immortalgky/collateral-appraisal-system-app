import { create } from 'zustand';
import {
  applyNodeChanges,
  applyEdgeChanges,
  type Node,
  type Edge,
  type Connection,
  type NodeChange,
  type EdgeChange,
} from '@xyflow/react';
import { v4 as uuid } from 'uuid';
import type {
  ActivityType,
  TransitionType,
  ValidationIssue,
  WorkflowMetadata,
  WorkflowSchema,
  ActivityProperties,
} from '../types';
import { ActivityType as ActivityTypeEnum, createDefaultPropertiesForType } from '../types';
import {
  isStartActivity,
  protectedStarts,
  toReactFlow,
  type ActivityNodeData,
} from '../adapters/toReactFlow';
import { rowsHaveIssues, variablesFromRows, type VariableRow } from '../mappers/variables';
import {
  getHandleIds,
  hasForbiddenOutcomeChars,
  portCondition,
  renameOutcomeInCondition,
} from '../utils/activityHandles';
import type { GraphLintResult } from '../utils/validateGraph';
import { toWorkflowSchema } from '../adapters/toWorkflowSchema';
import { getLayoutedNodes } from '../utils/autoLayout';
import { freshActivityId, hasActivityName } from '../utils/activityIds';
import type { DraftConflict } from '../utils/draftConflict';

interface WorkflowMeta {
  id: string;
  name: string;
  description: string;
  category: string;
  variables: Record<string, unknown>;
  metadata: WorkflowMetadata;
}

interface WorkflowBuilderState {
  nodes: Node<ActivityNodeData>[];
  edges: Edge[];
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  workflowMeta: WorkflowMeta;
  isDirty: boolean;
  /** Bumped by autoLayout so the canvas can fitView afterwards. */
  layoutVersion: number;
  /** Bumped by loadFromSchema so the canvas can run its one-time overlap check. */
  loadVersion: number;
  /** `activityId -> activityName` that may no longer change (set when the draft loads). */
  lockedActivityNames: Record<string, string>;
  /** Published version: every mutation path (canvas, edges, forms) checks this. */
  readOnly: boolean;
  setReadOnly: (readOnly: boolean) => void;
  /** Undo/redo snapshots of {nodes, edges, workflowMeta}; capped at HISTORY_CAP. */
  past: Snapshot[];
  future: Snapshot[];
  /** Rapid same-key commits (typing in one field) collapse into one undo step. */
  historyKey: string | null;
  historyAt: number;
  dragging: boolean;
  undo: () => void;
  redo: () => void;
  /** Explicit snapshot before a mutation that bypasses the actions (waypoint drags). */
  pushHistory: (key?: string) => void;
  /** Forget undo/redo (after seeding a new workflow's Start node). */
  clearHistory: () => void;
  /** Toolbar "Route-backs" toggle: hide edges that point backwards. */
  hideBackEdges: boolean;
  toggleBackEdges: () => void;
  /** Live lint result (debounced from the page) for the Problems strip + badge. */
  problems: GraphLintResult;
  setProblems: (problems: GraphLintResult) => void;
  /** Wall clock of the last successful save, for the toolbar status. */
  savedAt: Date | null;
  /**
   * Serialized document (`JSON.stringify(toSchema())`) as last loaded or saved. Undo/redo are dirty
   * only while the document differs from it, so undoing back to the saved state is clean.
   */
  savedKey: string | null;
  /** `updatedOn` of the loaded draft, echoed on save so a stale save is refused (409). */
  expectedUpdatedOn: string | null;
  /** Set when a save hit 409: Save stays blocked until the draft is reloaded. */
  draftConflict: DraftConflict | null;
  setDraftConflict: (conflict: DraftConflict | null) => void;
  /**
   * Bumped when the document changes from OUTSIDE the property forms (undo/redo, reconnect,
   * load) so a mounted form re-reads its values. Form commits do not bump it.
   */
  revision: number;
  /** Keyboard delete: node(s) + edge(s) in ONE undo step (React Flow sends them separately). */
  removeElements: (nodeIds: string[], edgeIds: string[]) => void;

  setNodes: (nodes: Node<ActivityNodeData>[]) => void;
  setEdges: (edges: Edge[]) => void;
  /** React Flow change handlers — the store IS the React Flow state. */
  onNodesChange: (changes: NodeChange<Node<ActivityNodeData>>[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;

  selectNode: (id: string | null) => void;
  selectEdge: (id: string | null) => void;
  clearSelection: () => void;

  /** `chosen` = the id and name picked in the create dialog; without it both are generated. */
  addActivity: (
    type: ActivityType | string,
    position: { x: number; y: number },
    chosen?: { id: string; name: string },
  ) => void;
  /** Palette click / canvas drop: opens the create dialog, or adds at once for Start and End. */
  requestActivity: (type: ActivityType | string, position: { x: number; y: number }) => void;
  /** The activity waiting in the create dialog; no node exists until it is confirmed. */
  pendingActivity: { type: string; position: { x: number; y: number } } | null;
  cancelPendingActivity: () => void;
  updateActivityData: (
    id: string,
    data: Partial<{
      name: string;
      description: string;
      properties: ActivityProperties;
      requiredRoles: string[];
    }>,
  ) => void;
  removeActivity: (id: string) => void;

  addTransition: (connection: Connection) => void;
  /** Drag an existing edge end onto another node/handle. */
  reconnectTransition: (oldEdge: Edge, connection: Connection) => void;
  updateTransition: (id: string, data: { condition: string | null; type: TransitionType }) => void;
  removeTransition: (id: string) => void;
  /** Rename an outcome key: moves the handle and rewrites `var == 'old'` in outgoing conditions. */
  renameOutcome: (nodeId: string, oldKey: string, newKey: string, mark?: HistoryMark) => boolean;
  /**
   * Start of an editing session on one outcome key (its input got focus): remembers the document
   * as it is and stops the next change merging into an earlier undo step, so a later rename can
   * fold everything typed since into ONE step that goes back to exactly this document.
   */
  markHistory: () => HistoryMark;

  updateMeta: (meta: Partial<Omit<WorkflowMeta, 'metadata'>>) => void;
  /**
   * The variables editor's rows, kept here (UI only, never saved) so leaving the editor does not
   * lose a row that is not valid yet. null = the rows are the document's variables. The document
   * is written from them only while every row is valid.
   */
  variableRows: VariableRow[] | null;
  setVariableRows: (rows: VariableRow[]) => void;
  updateMetadata: (metadata: Partial<WorkflowMetadata>) => void;

  /** Attach lint/backend issues to nodes/edges as `data._issues` (not persisted, not dirtying). */
  applyIssues: (issues: ValidationIssue[]) => void;

  autoLayout: () => void;
  /** Replace the document; `updatedOn` is the version's concurrency token (null for new). */
  loadFromSchema: (
    schema: WorkflowSchema,
    updatedOn?: string | null,
    lockedActivityNames?: Record<string, string>,
  ) => void;
  toSchema: () => WorkflowSchema;
  /**
   * Clear the dirty flag. Only a real save passes `savedAt` (toolbar "Saved HH:MM") and the
   * new `updatedOn` token; seeding / creating a draft calls it bare.
   */
  markClean: (opts?: { savedAt?: Date; updatedOn?: string | null }) => void;
  reset: () => void;
}

/** The document and the undo stack at the start of an editing session (see `markHistory`). */
export interface HistoryMark {
  doc: Snapshot;
  past: Snapshot[];
}

interface Snapshot {
  nodes: Node<ActivityNodeData>[];
  edges: Edge[];
  workflowMeta: WorkflowMeta;
}

const HISTORY_CAP = 50;
const COALESCE_MS = 800;

type HistoryState = Pick<
  WorkflowBuilderState,
  'nodes' | 'edges' | 'workflowMeta' | 'past' | 'historyKey' | 'historyAt'
>;

/** The persisted shape only — selection, measured size and `_issues` never count. */
function persistedKey(doc: Snapshot): string {
  const m = doc.workflowMeta;
  return JSON.stringify(
    toWorkflowSchema(
      doc.nodes,
      doc.edges,
      { id: m.id, name: m.name, description: m.description, category: m.category },
      m.variables,
      m.metadata,
    ),
  );
}

/** Snapshot the current document onto `past` (clears `future`). */
function snapshot(state: HistoryState, key?: string): Partial<WorkflowBuilderState> {
  const now = Date.now();
  if (key && state.historyKey === key && now - state.historyAt < COALESCE_MS) {
    return { historyAt: now };
  }
  return {
    past: [
      ...state.past.slice(-(HISTORY_CAP - 1)),
      { nodes: state.nodes, edges: state.edges, workflowMeta: state.workflowMeta },
    ],
    future: [],
    historyKey: key ?? null,
    historyAt: now,
  };
}

/**
 * Apply `next` with an undo step — unless the persisted content is unchanged by it
 * (a form commit that rewrote identical values, a layout that moved nothing), so no
 * no-op step ever lands on the stack. Selection, measured size and `_issues` are not
 * persisted content.
 */
function withHistory(
  state: HistoryState,
  key: string | undefined,
  next: Partial<WorkflowBuilderState>,
): Partial<WorkflowBuilderState> {
  const hist = snapshot(state, key);
  if (!hist.past) return { ...hist, ...next }; // coalesced into the previous step
  const after: Snapshot = {
    nodes: next.nodes ?? state.nodes,
    edges: next.edges ?? state.edges,
    workflowMeta: next.workflowMeta ?? state.workflowMeta,
  };
  // Nothing persisted changed: no step, and no coalescing window either — the next real
  // change must still get its own step.
  if (persistedKey(after) === persistedKey(state)) {
    // and a commit that changed nothing does not make the document dirty
    const rest = { ...next };
    delete rest.isDirty;
    return rest;
  }
  return { ...hist, ...next };
}

/** Put `issues` on the nodes / edges they name as `data._issues` (the node/edge translates them). */
function withIssues(nodes: Node<ActivityNodeData>[], edges: Edge[], issues: ValidationIssue[]) {
  const byNode = new Map<string, ValidationIssue[]>();
  const byEdge = new Map<string, ValidationIssue[]>();
  for (const i of issues) {
    if (i.transitionId) byEdge.set(i.transitionId, [...(byEdge.get(i.transitionId) ?? []), i]);
    else if (i.activityId) byNode.set(i.activityId, [...(byNode.get(i.activityId) ?? []), i]);
  }
  const apply = <T extends { id: string; data?: Record<string, unknown> }>(
    item: T,
    map: Map<string, ValidationIssue[]>,
  ): T => {
    const next = map.get(item.id);
    const prev = item.data?._issues;
    if (!next && !prev) return item;
    return { ...item, data: { ...item.data, _issues: next } };
  };
  return { nodes: nodes.map(n => apply(n, byNode)), edges: edges.map(e => apply(e, byEdge)) };
}

const defaultMeta: WorkflowMeta = {
  id: '',
  name: '',
  description: '',
  category: '',
  variables: {},
  metadata: {
    author: '',
    createdDate: new Date().toISOString(),
    version: '1.0',
    tags: [],
    customProperties: {},
  },
};

function createDefaultActivityName(type: ActivityType | string): string {
  switch (type) {
    case ActivityTypeEnum.START:
      return 'Workflow Start';
    case ActivityTypeEnum.TASK:
      return 'New Task';
    case ActivityTypeEnum.ROUTING:
      return 'Routing';
    case ActivityTypeEnum.COMPANY_SELECTION:
      return 'Company Selection';
    case ActivityTypeEnum.IF_ELSE:
      return 'If/Else';
    case ActivityTypeEnum.SWITCH:
      return 'Switch';
    case ActivityTypeEnum.FORK:
      return 'Fork';
    case ActivityTypeEnum.JOIN:
      return 'Join';
    case ActivityTypeEnum.FAN_OUT_TASK:
      return 'Fan-out Task';
    case ActivityTypeEnum.REQUEST_SUBMISSION:
      return 'Request Submission';
    case ActivityTypeEnum.ADMIN_REVIEW:
      return 'Admin Review';
    case ActivityTypeEnum.END:
      return 'Workflow End';
    default:
      return type;
  }
}

/**
 * Edge properties for a connection leaving `source` at `handle`. A Fork edge carries the branch it
 * starts in `branchId` (the engine routes each branch by it); any other source drops a stale one.
 */
function withBranchId(
  properties: Record<string, unknown> | undefined,
  source: { data: { type: string } } | undefined,
  handle: string | null,
): Record<string, unknown> {
  const next = { ...properties };
  if (source?.data.type === ActivityTypeEnum.FORK && handle) next.branchId = handle;
  else delete next.branchId;
  return next;
}

/** Only changes that end up in the saved JSON mark the document dirty. */
function isPersistedChange(c: NodeChange | EdgeChange): boolean {
  switch (c.type) {
    case 'add':
    case 'remove':
    case 'replace':
      return true;
    case 'position':
      return !c.dragging;
    default:
      return false; // select, dimensions
  }
}

export const useWorkflowStore = create<WorkflowBuilderState>((set, get) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,
  selectedEdgeId: null,
  workflowMeta: { ...defaultMeta },
  isDirty: false,
  layoutVersion: 0,
  loadVersion: 0,
  readOnly: false,
  lockedActivityNames: {},
  // a create dialog still open when the document turns read-only must not add to it
  setReadOnly: readOnly => set(readOnly ? { readOnly, pendingActivity: null } : { readOnly }),
  past: [],
  future: [],
  historyKey: null,
  historyAt: 0,
  dragging: false,
  hideBackEdges: false,
  toggleBackEdges: () => set(s => ({ hideBackEdges: !s.hideBackEdges })),
  problems: { errors: [], warnings: [] },
  setProblems: problems => set({ problems }),
  savedAt: null,
  savedKey: null,
  expectedUpdatedOn: null,
  draftConflict: null,
  setDraftConflict: draftConflict => set({ draftConflict }),
  revision: 0,

  removeElements: (nodeIds, edgeIds) => {
    // the only Start cannot be deleted (the panel has no Delete button for it either)
    const starts = protectedStarts(get().nodes);
    // two Starts in one Delete: the first stays, so the workflow keeps a Start
    const allStarts = get().nodes.filter(n => isStartActivity(n.data));
    if (starts.size === 0 && allStarts.length > 0 && allStarts.every(n => nodeIds.includes(n.id)))
      starts.add(allStarts[0].id);
    const gone = new Set(nodeIds.filter(id => !starts.has(id)));
    // a Delete that took the Start with it must not take the edges on it either
    const touchesStart = (id: string) => {
      const e = get().edges.find(x => x.id === id);
      return !!e && (starts.has(e.source) || starts.has(e.target));
    };
    const goneEdges = new Set(
      nodeIds.some(id => starts.has(id)) ? edgeIds.filter(id => !touchesStart(id)) : edgeIds,
    );
    set(state =>
      withHistory(state, undefined, {
        nodes: state.nodes.filter(n => !gone.has(n.id)),
        // incident edges go with their node even if React Flow did not list them
        edges: state.edges.filter(
          e => !goneEdges.has(e.id) && !gone.has(e.source) && !gone.has(e.target),
        ),
        selectedNodeId:
          state.selectedNodeId && gone.has(state.selectedNodeId) ? null : state.selectedNodeId,
        selectedEdgeId:
          state.selectedEdgeId && goneEdges.has(state.selectedEdgeId) ? null : state.selectedEdgeId,
        isDirty: true,
      }),
    );
  },

  // Explicit pre-mutation push: skip when the top of the stack already holds this content
  // (a waypoint drag that was started twice without moving).
  pushHistory: key =>
    set(state => {
      const top = state.past[state.past.length - 1];
      return top && persistedKey(top) === persistedKey(state) ? {} : snapshot(state, key);
    }),
  clearHistory: () => set({ past: [], future: [], historyKey: null }),

  undo: () =>
    set(state => {
      if (state.readOnly || state.past.length === 0) return {};
      const prev = state.past[state.past.length - 1];
      return {
        ...prev,
        // a snapshot keeps the rings it was taken with: show what the lint says now
        ...withIssues(prev.nodes, prev.edges, state.problems.errors),
        past: state.past.slice(0, -1),
        future: [
          { nodes: state.nodes, edges: state.edges, workflowMeta: state.workflowMeta },
          ...state.future,
        ],
        historyKey: null,
        variableRows: null,
        isDirty: persistedKey(prev) !== state.savedKey,
        revision: state.revision + 1,
        selectedNodeId: prev.nodes.some(n => n.id === state.selectedNodeId)
          ? state.selectedNodeId
          : null,
        selectedEdgeId: prev.edges.some(e => e.id === state.selectedEdgeId)
          ? state.selectedEdgeId
          : null,
      };
    }),

  redo: () =>
    set(state => {
      if (state.readOnly || state.future.length === 0) return {};
      const [next, ...rest] = state.future;
      return {
        ...next,
        ...withIssues(next.nodes, next.edges, state.problems.errors),
        past: [
          ...state.past,
          { nodes: state.nodes, edges: state.edges, workflowMeta: state.workflowMeta },
        ],
        future: rest,
        historyKey: null,
        variableRows: null,
        isDirty: persistedKey(next) !== state.savedKey,
        revision: state.revision + 1,
        selectedNodeId: next.nodes.some(n => n.id === state.selectedNodeId)
          ? state.selectedNodeId
          : null,
        selectedEdgeId: next.edges.some(e => e.id === state.selectedEdgeId)
          ? state.selectedEdgeId
          : null,
      };
    }),

  // Bulk setters do not snapshot: callers that drag (waypoints) call pushHistory() once first.
  setNodes: nodes => set({ nodes, isDirty: true }),
  setEdges: edges => set({ edges, isDirty: true }),

  onNodesChange: changes =>
    set(state => {
      const removed = new Set(changes.filter(c => c.type === 'remove').map(c => c.id));
      // Snapshot once at drag start (positions are already moving by drag end) and
      // before any structural change.
      const dragStart = changes.some(c => c.type === 'position' && c.dragging) && !state.dragging;
      const dragEnd = changes.some(c => c.type === 'position' && c.dragging === false);
      const structural = changes.some(
        c => c.type === 'remove' || c.type === 'add' || c.type === 'replace',
      );
      const next = {
        dragging: dragStart ? true : dragEnd ? false : state.dragging,
        nodes: applyNodeChanges(changes, state.nodes),
        // a node removal also drops its incident edges (keyboard delete sends both,
        // but be safe when only the node change arrives)
        edges: removed.size
          ? state.edges.filter(e => !removed.has(e.source) && !removed.has(e.target))
          : state.edges,
        selectedNodeId:
          state.selectedNodeId && removed.has(state.selectedNodeId) ? null : state.selectedNodeId,
        isDirty: state.isDirty || changes.some(isPersistedChange),
      };
      return dragStart || structural ? withHistory(state, undefined, next) : next;
    }),

  onEdgesChange: changes =>
    set(state => {
      const removed = new Set(changes.filter(c => c.type === 'remove').map(c => c.id));
      const next = {
        edges: applyEdgeChanges(changes, state.edges),
        selectedEdgeId:
          state.selectedEdgeId && removed.has(state.selectedEdgeId) ? null : state.selectedEdgeId,
        isDirty: state.isDirty || changes.some(isPersistedChange),
      };
      return removed.size ? withHistory(state, undefined, next) : next;
    }),

  selectNode: id => set({ selectedNodeId: id, selectedEdgeId: null }),
  selectEdge: id => set({ selectedEdgeId: id, selectedNodeId: null }),
  clearSelection: () => set({ selectedNodeId: null, selectedEdgeId: null }),

  addActivity: (type, position, chosen) => {
    if (get().readOnly) return;
    // slug ids (`task-1`) read better than uuids in Migrate's remap list and columns
    const id = chosen?.id ?? freshActivityId(type, get().nodes, get().lockedActivityNames);
    // a chosen name is both the card label and, where the type has one, the engine-keyed activityName
    const name = chosen?.name ?? createDefaultActivityName(type);
    const properties = createDefaultPropertiesForType(type, id);
    if (chosen && hasActivityName(type))
      (properties as { activityName?: string }).activityName = name;

    const newNode: Node<ActivityNodeData> = {
      id,
      type,
      position,
      // selected in React Flow as well as in the store, so the ring, the panel and the
      // Delete key all target the fresh node
      selected: true,
      data: {
        id,
        name,
        type,
        description: '',
        properties,
        position,
        requiredRoles: [],
        isStartActivity: type === ActivityTypeEnum.START,
        isEndActivity: type === ActivityTypeEnum.END,
      },
    };

    set(state =>
      withHistory(state, undefined, {
        nodes: [...state.nodes.map(n => (n.selected ? { ...n, selected: false } : n)), newNode],
        edges: state.edges.some(e => e.selected)
          ? state.edges.map(e => (e.selected ? { ...e, selected: false } : e))
          : state.edges,
        isDirty: true,
        selectedNodeId: id,
        selectedEdgeId: null,
        pendingActivity: null,
      }),
    );
  },

  pendingActivity: null,
  requestActivity: (type, position) => {
    if (get().readOnly) return;
    if (type === ActivityTypeEnum.START || type === ActivityTypeEnum.END) {
      get().addActivity(type, position);
    } else {
      set({ pendingActivity: { type, position } });
    }
  },
  cancelPendingActivity: () => set({ pendingActivity: null }),

  updateActivityData: (id, data) => {
    set(state =>
      withHistory(state, `activity:${id}`, {
        nodes: state.nodes.map(node => {
          if (node.id !== id) return node;
          return {
            ...node,
            data: { ...node.data, ...data },
          };
        }),
        isDirty: true,
      }),
    );
  },

  removeActivity: id => {
    if (protectedStarts(get().nodes).has(id)) return;
    set(state =>
      withHistory(state, undefined, {
        nodes: state.nodes.filter(n => n.id !== id),
        edges: state.edges.filter(e => e.source !== id && e.target !== id),
        selectedNodeId: state.selectedNodeId === id ? null : state.selectedNodeId,
        isDirty: true,
      }),
    );
  },

  addTransition: connection => {
    if (!connection.source || !connection.target) return;
    const { nodes } = get();
    const source = nodes.find(n => n.id === connection.source);
    // A labelled port pre-fills `var == 'port'`; an unnamed handle makes a Normal edge.
    const handle =
      connection.sourceHandle &&
      source &&
      getHandleIds(source.data).includes(connection.sourceHandle)
        ? connection.sourceHandle
        : null;
    const condition = source ? portCondition(source.data.type, handle) : null;

    const id = uuid();
    const newEdge: Edge = {
      id,
      source: connection.source,
      target: connection.target,
      sourceHandle: handle,
      targetHandle: connection.targetHandle,
      type: 'draggable',
      markerEnd: { type: 'arrowclosed' as const },
      data: {
        id,
        from: connection.source,
        to: connection.target,
        condition,
        properties: withBranchId({}, source, handle),
        type: condition ? 'Conditional' : 'Normal',
      },
    };

    set(state =>
      withHistory(state, undefined, {
        edges: [...state.edges, newEdge],
        isDirty: true,
        selectedEdgeId: id,
        selectedNodeId: null,
      }),
    );
  },

  reconnectTransition: (oldEdge, connection) => {
    if (!connection.source || !connection.target) return;
    set(state => {
      const source = state.nodes.find(n => n.id === connection.source);
      const handle =
        connection.sourceHandle &&
        source &&
        getHandleIds(source.data).includes(connection.sourceHandle)
          ? connection.sourceHandle
          : null;
      const sourceChanged =
        connection.source !== oldEdge.source || handle !== (oldEdge.sourceHandle ?? null);
      return withHistory(state, undefined, {
        edges: state.edges.map(e => {
          if (e.id !== oldEdge.id) return e;
          const data = { ...(e.data ?? {}), from: connection.source, to: connection.target };
          // Moving the source end to another port re-derives the port clause (and a Fork edge's
          // branchId); the target end keeps the condition as is.
          if (sourceChanged && source) {
            const condition = portCondition(source.data.type, handle);
            Object.assign(data, {
              condition,
              type: condition ? 'Conditional' : 'Normal',
              properties: withBranchId(
                (e.data?.properties as Record<string, unknown> | undefined) ?? {},
                source,
                handle,
              ),
            });
          }
          return {
            ...e,
            source: connection.source!,
            target: connection.target!,
            sourceHandle: handle,
            targetHandle: connection.targetHandle,
            data,
          };
        }),
        isDirty: true,
        revision: state.revision + 1,
      });
    });
  },

  updateTransition: (id, data) => {
    set(state =>
      withHistory(state, `transition:${id}`, {
        edges: state.edges.map(edge => {
          if (edge.id !== id) return edge;
          return {
            ...edge,
            data: {
              ...edge.data,
              condition: data.condition,
              type: data.type,
            },
          };
        }),
        isDirty: true,
      }),
    );
  },

  removeTransition: id => {
    set(state =>
      withHistory(state, undefined, {
        edges: state.edges.filter(e => e.id !== id),
        selectedEdgeId: state.selectedEdgeId === id ? null : state.selectedEdgeId,
        isDirty: true,
      }),
    );
  },

  renameOutcome: (nodeId, oldKey, newKey, mark) => {
    if (!oldKey || !newKey || oldKey === newKey || hasForbiddenOutcomeChars(newKey)) return false;
    let renamed = false;
    set(state => {
      if (state.readOnly) return {};
      // The new name already carries edges of this node: that is another outcome, never merge into it.
      if (state.edges.some(e => e.source === nodeId && e.sourceHandle === newKey)) return {};
      let changed = false;
      const nodes = state.nodes.map(n => {
        // Routing: the default outcome follows its renamed key
        if (n.id !== nodeId || n.data.type !== ActivityTypeEnum.ROUTING) return n;
        const props = n.data.properties as { defaultDecision?: string };
        if (props?.defaultDecision !== oldKey) return n;
        changed = true;
        return {
          ...n,
          data: {
            ...n.data,
            properties: { ...props, defaultDecision: newKey } as typeof n.data.properties,
          },
        };
      });
      const edges = state.edges.map(e => {
        if (e.source !== nodeId) return e;
        const condition = renameOutcomeInCondition(
          (e.data?.condition as string | null) ?? null,
          oldKey,
          newKey,
        );
        const sourceHandle = e.sourceHandle === oldKey ? newKey : e.sourceHandle;
        if (condition === e.data?.condition && sourceHandle === e.sourceHandle) return e;
        changed = true;
        return { ...e, sourceHandle, data: { ...e.data, condition } };
      });
      // Nothing carried the old name (a form reset, an undo): no edit, no dirty flag, no step.
      if (!changed) return {};
      renamed = true;
      // Fold everything typed since the key's input got focus, and this rename, into one undo
      // step back to the document as it was at focus (by snapshot, not by stack index: the stack
      // is capped and shifts, and typing may have merged into an earlier step).
      if (mark) {
        const top = mark.past[mark.past.length - 1];
        const base =
          top && persistedKey(top) === persistedKey(mark.doc)
            ? mark.past
            : [...mark.past, mark.doc];
        return {
          nodes,
          edges,
          isDirty: true,
          past: base.slice(-HISTORY_CAP),
          future: [],
          historyKey: null,
        };
      }
      return withHistory(state, `activity:${nodeId}`, { nodes, edges, isDirty: true });
    });
    return renamed;
  },

  markHistory: () => {
    set({ historyKey: null });
    const { nodes, edges, workflowMeta, past } = get();
    return { doc: { nodes, edges, workflowMeta }, past };
  },

  variableRows: null,
  setVariableRows: rows =>
    set(state => {
      const { variables, issues } = variablesFromRows(rows);
      // an invalid row still counts as an edit: the user has unsaved work in the editor
      if (issues.length > 0) return { variableRows: rows, isDirty: true };
      const workflowMeta = { ...state.workflowMeta, variables };
      const next = withHistory(state, 'meta', { variableRows: rows, workflowMeta });
      return {
        ...next,
        isDirty: persistedKey({ ...state, workflowMeta }) !== state.savedKey,
      };
    }),

  updateMeta: meta => {
    set(state =>
      withHistory(state, 'meta', {
        workflowMeta: { ...state.workflowMeta, ...meta },
        isDirty: true,
      }),
    );
  },

  updateMetadata: metadata => {
    set(state =>
      withHistory(state, 'meta', {
        workflowMeta: {
          ...state.workflowMeta,
          metadata: { ...state.workflowMeta.metadata, ...metadata },
        },
        isDirty: true,
      }),
    );
  },

  applyIssues: issues => set(state => withIssues(state.nodes, state.edges, issues)),

  autoLayout: () => {
    set(state => {
      const { nodes, edges } = getLayoutedNodes(state.nodes, state.edges);
      // Read-only: a view-only rearrangement — nothing to save, nothing to undo.
      if (state.readOnly) return { nodes, edges, layoutVersion: state.layoutVersion + 1 };
      // Already laid out: fit the view, but a no-op must not flip the dirty flag.
      const changed =
        nodes.some(
          (n, i) =>
            n.position.x !== state.nodes[i].position.x ||
            n.position.y !== state.nodes[i].position.y,
        ) || edges.some((e, i) => e !== state.edges[i]);
      return withHistory(state, undefined, {
        nodes,
        edges,
        isDirty: state.isDirty || changed,
        layoutVersion: state.layoutVersion + 1,
      });
    });
  },

  loadFromSchema: (schema, updatedOn = null, lockedActivityNames = {}) => {
    const { nodes, edges } = toReactFlow(schema);
    const meta: WorkflowMeta = {
      id: schema.id,
      name: schema.name,
      description: schema.description,
      category: schema.category,
      variables: schema.variables,
      metadata: schema.metadata,
    };
    set(state => ({
      pendingActivity: null,
      variableRows: null,
      // bump so the canvas re-fits the freshly loaded graph and checks for overlaps
      layoutVersion: state.layoutVersion + 1,
      loadVersion: state.loadVersion + 1,
      revision: state.revision + 1,
      nodes,
      edges,
      workflowMeta: meta,
      isDirty: false,
      selectedNodeId: null,
      selectedEdgeId: null,
      past: [],
      future: [],
      historyKey: null,
      savedAt: null,
      savedKey: persistedKey({ nodes, edges, workflowMeta: meta }),
      expectedUpdatedOn: updatedOn,
      lockedActivityNames,
      draftConflict: null,
    }));
  },

  toSchema: () => {
    const { nodes, edges, workflowMeta } = get();
    return toWorkflowSchema(
      nodes,
      edges,
      {
        id: workflowMeta.id,
        name: workflowMeta.name,
        description: workflowMeta.description,
        category: workflowMeta.category,
      },
      workflowMeta.variables,
      workflowMeta.metadata,
    );
  },

  markClean: opts =>
    set(state => ({
      // variable rows typed meanwhile (during a save) are still unsaved work
      isDirty: rowsHaveIssues(state.variableRows),
      // a save is a boundary: the next edit starts its own undo step instead of merging into one
      // from before the save
      historyKey: null,
      savedKey: persistedKey(state),
      savedAt: opts?.savedAt ?? state.savedAt,
      expectedUpdatedOn: opts?.updatedOn === undefined ? state.expectedUpdatedOn : opts.updatedOn,
    })),

  reset: () => {
    set({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedEdgeId: null,
      workflowMeta: { ...defaultMeta },
      isDirty: false,
      past: [],
      future: [],
      historyKey: null,
      savedAt: null,
      savedKey: null,
      problems: { errors: [], warnings: [] },
      expectedUpdatedOn: null,
      lockedActivityNames: {},
      draftConflict: null,
      pendingActivity: null,
      variableRows: null,
    });
  },
}));
