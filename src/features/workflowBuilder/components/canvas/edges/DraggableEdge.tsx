import { useCallback, useState } from 'react';
import {
  type Edge,
  type EdgeProps,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  useReactFlow,
  useStore,
} from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import { useWorkflowStore } from '../../../hooks/useWorkflowStore';
import { edgeLabel } from '../../../utils/activityHandles';
import { isBackEdge } from '../../../utils/autoLayout';
import { edgeColor, edgeDash } from '../../../utils/edgeStyle';
import { formatIssue } from '../../../utils/issues';
import type { ValidationIssue } from '../../../types';

type Waypoint = { x: number; y: number };

// Straight polyline through all points
function buildPath(sx: number, sy: number, tx: number, ty: number, waypoints: Waypoint[]): string {
  const pts = [{ x: sx, y: sy }, ...waypoints, { x: tx, y: ty }];
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

// Find which segment index the click landed on, for insertion
function findSegmentIndex(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  waypoints: Waypoint[],
  cx: number,
  cy: number,
): number {
  const pts = [{ x: sx, y: sy }, ...waypoints, { x: tx, y: ty }];
  let bestSeg = 0;
  let bestDist = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const { x: ax, y: ay } = pts[i];
    const { x: bx, y: by } = pts[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / lenSq));
    const dist = Math.hypot(cx - (ax + t * dx), cy - (ay + t * dy));
    if (dist < bestDist) {
      bestDist = dist;
      bestSeg = i;
    }
  }
  return bestSeg;
}

// Midpoint of the middle segment, for label/delete button placement
function midLabelPos(sx: number, sy: number, tx: number, ty: number, waypoints: Waypoint[]) {
  const pts = [{ x: sx, y: sy }, ...waypoints, { x: tx, y: ty }];
  const mid = Math.floor((pts.length - 1) / 2);
  return {
    x: (pts[mid].x + pts[mid + 1].x) / 2,
    y: (pts[mid].y + pts[mid + 1].y) / 2,
  };
}

export function DraggableEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  sourceHandleId,
  data,
  selected,
}: EdgeProps) {
  const { t } = useTranslation('workflowBuilder');
  const [hovered, setHovered] = useState(false);
  const { screenToFlowPosition } = useReactFlow();
  const storeSetEdges = useWorkflowStore(s => s.setEdges);
  const pushHistory = useWorkflowStore(s => s.pushHistory);
  const removeTransition = useWorkflowStore(s => s.removeTransition);
  const readOnly = useWorkflowStore(s => s.readOnly);

  const edgeDataProps = data?.properties as Record<string, unknown> | undefined;
  const waypoints: Waypoint[] = (edgeDataProps?._uiWaypoints as Waypoint[]) ?? [];

  // A back edge points at a card that is not clearly right of its source.
  const back = useStore(s =>
    isBackEdge(
      s.nodeLookup.get(source)?.internals.positionAbsolute,
      s.nodeLookup.get(target)?.internals.positionAbsolute,
    ),
  );

  // Hand-placed waypoints win; otherwise a bezier forward and a stepped loop backwards.
  let edgePath: string;
  let labelX: number;
  let labelY: number;
  if (waypoints.length > 0) {
    edgePath = buildPath(sourceX, sourceY, targetX, targetY, waypoints);
    ({ x: labelX, y: labelY } = midLabelPos(sourceX, sourceY, targetX, targetY, waypoints));
  } else if (back) {
    [edgePath, labelX, labelY] = getSmoothStepPath({
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourcePosition,
      targetPosition,
      borderRadius: 12,
      offset: 30,
    });
  } else {
    [edgePath, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourcePosition,
      targetPosition,
    });
  }

  const issues = (data?._issues as ValidationIssue[] | undefined)?.map(i => formatIssue(t, i));
  const type = data?.type as string | undefined;
  const condition = (data?.condition as string | null) ?? null;
  const stroke = edgeColor(type, back, !!issues?.length);
  const strokeDash = edgeDash(type, back);
  // Own arrow marker so its colour always matches the stroke (back/issue/exception)
  const markerId = `wb-arrow-${id}`;
  const strokeWidth = hovered || selected ? 2.5 : back ? 1.25 : 1.75;
  // The port row already names the outcome; the label carries only the extra clauses.
  const label = edgeLabel(condition, sourceHandleId);
  const fullTitle = condition || t('edge.noCondition');

  // Persist waypoints to the store (one undo step per edit)
  const commitWaypoints = useCallback(
    (newWaypoints: Waypoint[]) => {
      pushHistory();
      const updater = (edges: Edge[]) =>
        edges.map(edge => {
          if (edge.id !== id) return edge;
          return {
            ...edge,
            data: {
              ...edge.data,
              properties: {
                ...((edge.data?.properties as Record<string, unknown>) ?? {}),
                _uiWaypoints: newWaypoints,
              },
            },
          };
        });
      storeSetEdges(updater(useWorkflowStore.getState().edges));
    },
    [id, storeSetEdges, pushHistory],
  );

  // Double-click on the path → insert waypoint (SHIFT+dblclick → clear all / make straight)
  const onPathDblClick = useCallback(
    (e: React.MouseEvent<SVGPathElement>) => {
      e.stopPropagation();
      if (readOnly) return;
      if (e.shiftKey) {
        commitWaypoints([]);
        return;
      }
      const flow = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const insertAt = findSegmentIndex(
        sourceX,
        sourceY,
        targetX,
        targetY,
        waypoints,
        flow.x,
        flow.y,
      );
      const newWaypoints = [...waypoints];
      newWaypoints.splice(insertAt, 0, { x: flow.x, y: flow.y });
      commitWaypoints(newWaypoints);
    },
    [
      sourceX,
      sourceY,
      targetX,
      targetY,
      waypoints,
      screenToFlowPosition,
      commitWaypoints,
      readOnly,
    ],
  );

  // Drag a waypoint dot
  const onDotMouseDown = useCallback(
    (e: React.MouseEvent<SVGCircleElement>, index: number) => {
      e.stopPropagation();
      e.preventDefault();
      if (readOnly) return;

      const startFlow = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const wp = waypoints[index];
      const offX = wp.x - startFlow.x;
      const offY = wp.y - startFlow.y;
      let lastX = wp.x;
      let lastY = wp.y;
      // A plain click (or the first half of a double-click) never moves: no undo step, no dirty flag.
      let moved = false;

      const onMove = (me: MouseEvent) => {
        const f = screenToFlowPosition({ x: me.clientX, y: me.clientY });
        let nx = f.x + offX;
        let ny = f.y + offY;
        if (me.shiftKey) {
          // Constrain to horizontal or vertical from waypoint's original position
          if (Math.abs(nx - wp.x) >= Math.abs(ny - wp.y)) {
            ny = wp.y;
          } else {
            nx = wp.x;
          }
        }
        if (nx === lastX && ny === lastY) return;
        if (!moved) {
          moved = true;
          pushHistory(); // one undo step, taken when the drag really starts
        }
        lastX = nx;
        lastY = ny;
        storeSetEdges(
          useWorkflowStore.getState().edges.map(edge => {
            if (edge.id !== id) return edge;
            const wps: Waypoint[] = [
              ...(((edge.data?.properties as Record<string, unknown>)
                ?._uiWaypoints as Waypoint[]) ?? []),
            ];
            wps[index] = { x: lastX, y: lastY };
            return {
              ...edge,
              data: {
                ...edge.data,
                properties: {
                  ...((edge.data?.properties as Record<string, unknown>) ?? {}),
                  _uiWaypoints: wps,
                },
              },
            };
          }),
        );
      };

      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        if (!moved) return;
        // Persist final drag position to store
        const current = useWorkflowStore.getState().edges;
        storeSetEdges(
          current.map(edge => {
            if (edge.id !== id) return edge;
            const wps: Waypoint[] = [
              ...(((edge.data?.properties as Record<string, unknown>)
                ?._uiWaypoints as Waypoint[]) ?? []),
            ];
            wps[index] = { x: lastX, y: lastY };
            return {
              ...edge,
              data: {
                ...edge.data,
                properties: {
                  ...((edge.data?.properties as Record<string, unknown>) ?? {}),
                  _uiWaypoints: wps,
                },
              },
            };
          }),
        );
      };

      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    },
    [id, waypoints, screenToFlowPosition, storeSetEdges, readOnly, pushHistory],
  );

  // Double-click a waypoint dot → remove it
  const onDotDblClick = useCallback(
    (e: React.MouseEvent, index: number) => {
      e.stopPropagation();
      if (readOnly) return;
      commitWaypoints(waypoints.filter((_, i) => i !== index));
    },
    [waypoints, commitWaypoints, readOnly],
  );

  const onDelete = useCallback(() => removeTransition(id), [id, removeTransition]);

  const showHint = hovered && !readOnly && waypoints.length === 0;

  return (
    <>
      {/* Wide invisible hit area for hover + dbl-click to add waypoint.
          `react-flow__edge-interaction` exempts it from xyflow's `.animated path` dash
          rule, otherwise hit-testing alternates along the dashes and hover flickers. */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        className="react-flow__edge-interaction cursor-pointer"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onDoubleClick={onPathDblClick}
      />

      {/* Glow on hover / selected */}
      {(hovered || selected) && (
        <path
          d={edgePath}
          fill="none"
          stroke={stroke}
          strokeOpacity={0.15}
          strokeWidth={8}
          pointerEvents="none"
        />
      )}

      <defs>
        <marker
          id={markerId}
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="16"
          markerHeight="16"
          markerUnits="userSpaceOnUse"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill={stroke} />
        </marker>
      </defs>
      {/* Visible edge */}
      <path
        id={id}
        className="react-flow__edge-path"
        d={edgePath}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={strokeDash}
        markerEnd={`url(#${markerId})`}
        style={{ transition: 'stroke-width 150ms ease-out' }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onDoubleClick={onPathDblClick}
      >
        <title>{fullTitle}</title>
      </path>

      {/* Waypoint anchor dots */}
      {waypoints.map((wp, i) => (
        <circle
          key={i}
          cx={wp.x}
          cy={wp.y}
          r={5}
          fill="var(--color-base-100, #fff)"
          stroke={stroke}
          strokeWidth={2}
          className="nodrag nopan"
          style={{
            cursor: readOnly ? 'default' : 'move',
            pointerEvents: 'all',
            opacity: hovered ? 1 : 0.35,
            transition: 'opacity 150ms ease-out',
          }}
          onMouseDown={e => onDotMouseDown(e, i)}
          onDoubleClick={e => onDotDblClick(e, i)}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        />
      ))}

      <EdgeLabelRenderer>
        {/* Condition label */}
        {label && (
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'none',
            }}
          >
            <div
              className="max-w-[240px] truncate rounded border border-base-300 bg-base-100 px-1.5 py-0.5 font-mono text-[10px] leading-none text-base-content/80"
              style={{
                pointerEvents: 'all',
                borderColor: hovered || selected ? stroke : undefined,
              }}
              title={issues?.length ? `${fullTitle}\n${issues.join('\n')}` : fullTitle}
            >
              {label}
            </div>
          </div>
        )}

        {/* Hint tooltip on first hover when no waypoints */}
        {showHint && (
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -130%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'none',
            }}
          >
            <div className="whitespace-nowrap rounded bg-neutral px-2 py-1 text-[10px] leading-none text-neutral-content shadow">
              {t('edge.waypointHint')}
            </div>
          </div>
        )}

        {/* Delete button */}
        {hovered && !readOnly && (
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${label ? labelY + 22 : labelY}px)`,
              pointerEvents: 'all',
            }}
            className="nodrag nopan"
          >
            <button
              onClick={onDelete}
              className="flex h-5 w-5 items-center justify-center rounded-full bg-error text-[11px] font-bold leading-none text-white shadow ring-2 ring-base-100 transition-transform hover:scale-110"
              title={t('edge.delete')}
            >
              ×
            </button>
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
}
