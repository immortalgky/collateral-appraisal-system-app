import { useLayoutEffect } from 'react';
import { Handle, Position, useStore, useStoreApi } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import Icon from '@shared/components/Icon';
import { ACCENT_CLASSES, type AccentColor, type IconStyle } from '../../../utils/activityIcons';
import { getHandleIds, portLabel, portMovement } from '../../../utils/activityHandles';
import { isBackEdge } from '../../../utils/autoLayout';
import { useWorkflowStore } from '../../../hooks/useWorkflowStore';
import type { ActivityNodeData } from '../../../adapters/toReactFlow';
import type { ValidationIssue } from '../../../types';
import { formatIssue } from '../../../utils/issues';

/** Below this zoom every card collapses to icon + name + decision count. */
export const COMPACT_ZOOM = 0.55;

export interface BaseNodeProps {
  nodeId: string;
  data: ActivityNodeData;
  iconName: string;
  iconStyle?: IconStyle;
  accentColor: AccentColor;
  /** Second line (activityName, expression…). */
  subtitle?: string;
  /** Small facts: assigneeGroup, "2 strategies", "72h". First chip is tinted. */
  chips?: string[];
  selected?: boolean;
  hasInput?: boolean;
  hasOutput?: boolean;
  /** Start / End render as a pill, not a card. */
  variant?: 'card' | 'pill';
  /** Pill colour (End: success = completed, error = rejected). */
  tone?: 'success' | 'error';
  /** Row label for a node with a single unnamed output. */
  outputLabel?: string;
}

type PortState = 'none' | 'forward' | 'backHidden' | 'back';

interface EdgeState {
  input: boolean;
  ports: [string, PortState][];
  orphans: string[];
}

function sameEdgeState(a: EdgeState, b: EdgeState): boolean {
  return (
    a.input === b.input &&
    a.ports.length === b.ports.length &&
    a.ports.every(([k, v], i) => b.ports[i][0] === k && b.ports[i][1] === v) &&
    a.orphans.length === b.orphans.length &&
    a.orphans.every((k, i) => b.orphans[i] === k)
  );
}

/**
 * Shared card shell. The node's hit box IS this element: handles sit on its
 * right edge, one per outcome row, so every edge leaves from the row that names
 * its decision. Compact mode keeps every labelled handle mounted (invisible, at
 * the right centre) so `sourceHandle` ids keep resolving at any zoom.
 */
export function BaseNode({
  nodeId,
  data,
  iconName,
  iconStyle = 'solid',
  accentColor,
  subtitle,
  chips = [],
  selected = false,
  hasInput = true,
  hasOutput = true,
  variant = 'card',
  tone,
  outputLabel,
}: BaseNodeProps) {
  const { t } = useTranslation('workflowBuilder');
  const accent = ACCENT_CLASSES[accentColor];
  const handleIds = hasOutput ? getHandleIds(data) : [];
  const labelled = handleIds.length > 0;
  const hideBackEdges = useWorkflowStore(s => s.hideBackEdges);
  // Problems "Go" and the Transitions tab select through the store, not through React Flow
  const storeSelected = useWorkflowStore(s => s.selectedNodeId === nodeId);
  const isSelected = selected || storeSelected;

  const compact = useStore(s => s.transform[2] < COMPACT_ZOOM);

  const issues = (data as { _issues?: ValidationIssue[] })._issues?.map(i => formatIssue(t, i));

  // The node's edge state, compared by value so the selector stays referentially stable. (It used to
  // be one string packed with '|' ',' '=' separators, which a key like '1,000' silently broke.)
  const {
    input: inputConnected,
    ports: portPairs,
    orphans: orphanHandles,
  } = useStore(s => {
    const me = s.nodeLookup.get(nodeId)?.internals.positionAbsolute;
    let input = false;
    const ports = new Map<string, PortState>();
    const orphans = new Set<string>();
    for (const e of s.edges) {
      if (e.target === nodeId) input = true;
      if (e.source !== nodeId) continue;
      const key = e.sourceHandle ?? '';
      if (key && !handleIds.includes(key)) orphans.add(key);
      const target = s.nodeLookup.get(e.target)?.internals.positionAbsolute;
      const back = isBackEdge(me, target);
      const next: PortState = back ? (e.hidden ? 'backHidden' : 'back') : 'forward';
      const prev = ports.get(key);
      // a forward edge wins over a back edge for the row's state
      ports.set(key, prev === 'forward' ? prev : next);
    }
    return { input, ports: [...ports], orphans: [...orphans] } satisfies EdgeState;
  }, sameEdgeState);
  // Edges whose sourceHandle is not (or no longer) in the vocabulary — a decision mid-rename
  // or just deleted. Keep an invisible handle for each so React Flow never drops the edge.
  const portState = new Map<string, PortState>(portPairs);
  const stateOf = (id: string | undefined) => portState.get(id ?? '') ?? 'none';

  // React Flow re-measures handles only when the node resizes. Renaming a decision or
  // swapping the unnamed row for a named one keeps the height, so measure explicitly —
  // otherwise a drag from the new handle finds no bounds and silently does nothing.
  // Measured synchronously (the `useUpdateNodeInternals` hook defers to the next frame,
  // during which an edge already pointing at the new id logs error008).
  const storeApi = useStoreApi();
  const handleSignature = `${handleIds.join('\u0000')}|${orphanHandles.join('\u0000')}|${compact ? 'c' : 'f'}`;
  useLayoutEffect(() => {
    const { domNode, updateNodeInternals } = storeApi.getState();
    const nodeElement = domNode?.querySelector<HTMLDivElement>(
      `.react-flow__node[data-id="${CSS.escape(nodeId)}"]`,
    );
    if (!nodeElement) return;
    updateNodeInternals(new Map([[nodeId, { id: nodeId, nodeElement, force: true }]]), {
      triggerFitView: false,
    });
  }, [nodeId, handleSignature, storeApi]);

  const orphanHandleEls = orphanHandles.map(id => (
    <Handle
      key={`orphan-${id}`}
      id={id}
      type="source"
      position={Position.Right}
      className="!h-2.5 !w-2.5"
      style={{ right: -5, opacity: 0, pointerEvents: 'none' }}
    />
  ));

  const ring = issues?.length
    ? 'ring-2 ring-error'
    : isSelected
      ? 'ring-2 ring-primary'
      : 'ring-1 ring-base-300';

  const inputHandle = hasInput && (
    <Handle
      type="target"
      position={Position.Left}
      className={`!h-2.5 !w-2.5 !border-2 !border-base-100 ${inputConnected ? '!bg-base-content/50' : '!bg-base-300'}`}
      style={{ left: -5 }}
    />
  );

  if (variant === 'pill') {
    const toneClass =
      tone === 'error'
        ? 'border-error/40 bg-error/10 text-error'
        : 'border-success/40 bg-success/10 text-success';
    return (
      <div
        className={`relative flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-semibold shadow-sm ${toneClass} ${
          issues?.length ? 'ring-2 ring-error' : isSelected ? 'ring-2 ring-primary' : ''
        }`}
        title={issues?.join('\n')}
      >
        {inputHandle}
        <Icon name={iconName} style={iconStyle} className="h-3 w-3 fill-current" />
        <span className="max-w-[180px] truncate">{data.name}</span>
        {hasOutput && (
          <Handle
            type="source"
            position={Position.Right}
            className={`!h-2.5 !w-2.5 !border-2 !border-base-100 ${stateOf(undefined) === 'none' ? '!bg-error' : '!bg-primary'}`}
            style={{ right: -5 }}
          />
        )}
        {orphanHandleEls}
      </div>
    );
  }

  const openCount = handleIds.filter(id => stateOf(id) === 'none').length;
  const iconChip = (
    <span
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${accent.tint} ${accent.text}`}
    >
      <Icon name={iconName} style={iconStyle} className="h-3.5 w-3.5 fill-current" />
    </span>
  );

  if (compact) {
    return (
      <div
        className={`relative w-[180px] rounded-lg bg-base-100 px-2.5 py-2 shadow-sm ${ring}`}
        title={issues?.join('\n')}
      >
        {inputHandle}
        <div className="flex items-center gap-2">
          {iconChip}
          <span className="truncate text-[12px] font-semibold text-base-content">{data.name}</span>
        </div>
        {labelled && (
          <div className={`mt-1 text-[10px] ${openCount ? 'text-error' : 'text-base-content/60'}`}>
            {t('node.decisions', { count: handleIds.length })}
            {openCount > 0 && ` · ${t('node.open', { count: openCount })}`}
          </div>
        )}
        {hasOutput &&
          (labelled ? (
            handleIds.map(id => (
              <Handle
                key={id}
                id={id}
                type="source"
                position={Position.Right}
                className="!h-2.5 !w-2.5 !border-2 !border-base-100 !bg-primary"
                style={{ right: -5, opacity: 0 }}
              />
            ))
          ) : (
            <Handle
              type="source"
              position={Position.Right}
              className="!h-2.5 !w-2.5 !border-2 !border-base-100 !bg-primary"
              style={{ right: -5 }}
            />
          ))}
        {orphanHandleEls}
        {hasOutput && labelled && (
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 border-base-100 bg-primary"
            style={{ right: -5 }}
          />
        )}
      </div>
    );
  }

  const rows: { id: string | undefined; label: string; movement?: string }[] = labelled
    ? handleIds.map(id => ({ id, label: portLabel(data, id), movement: portMovement(data, id) }))
    : hasOutput
      ? [{ id: undefined, label: outputLabel ?? t('node.next') }]
      : [];

  return (
    <div
      className={`relative w-[240px] rounded-lg bg-base-100 text-base-content shadow-sm ${ring}`}
      title={issues?.join('\n')}
    >
      {inputHandle}
      <div className="flex items-center gap-2 px-2.5 pt-2">
        {iconChip}
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold" title={data.name}>
          {data.name}
        </span>
        {issues?.length ? (
          <span className="badge badge-error badge-xs font-bold" title={issues.join('\n')}>
            !
          </span>
        ) : null}
      </div>
      {subtitle && (
        <div
          className="truncate px-2.5 pt-0.5 font-mono text-[10px] text-base-content/60"
          title={subtitle}
        >
          {subtitle}
        </div>
      )}
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1 px-2.5 pt-1.5">
          {chips.map((c, i) => (
            <span
              key={`${c}-${i}`}
              className={`rounded px-1.5 py-0.5 text-[10px] leading-none ${
                i === 0
                  ? `${accent.tint} ${accent.text} font-medium`
                  : 'bg-base-200 text-base-content/70'
              }`}
            >
              {c}
            </span>
          ))}
        </div>
      )}
      {orphanHandleEls}
      {rows.length > 0 && (
        <div className="mt-2 border-t border-base-200 py-1">
          {rows.map(row => {
            const state = stateOf(row.id);
            return (
              <div
                key={row.id ?? '__default'}
                className="relative flex h-[22px] items-center gap-1.5 pl-2.5 pr-3 text-[11px]"
                title={row.id}
              >
                <span className="min-w-0 flex-1 truncate">{row.label}</span>
                {row.movement && (
                  <span className="rounded bg-base-200 px-1 font-mono text-[9px] text-base-content/60">
                    {row.movement}
                  </span>
                )}
                {state === 'none' && row.id !== undefined && (
                  <span className="text-[10px] text-error">{t('node.noTransition')}</span>
                )}
                {state === 'backHidden' && hideBackEdges && (
                  <span className="text-[11px] text-base-content/50" title={t('node.backHidden')}>
                    ↩
                  </span>
                )}
                <Handle
                  id={row.id}
                  type="source"
                  position={Position.Right}
                  className={`!h-2.5 !w-2.5 !border-2 !border-base-100 ${
                    state === 'none' && row.id !== undefined ? '!bg-error' : '!bg-primary'
                  }`}
                  style={{ right: -5 }}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
