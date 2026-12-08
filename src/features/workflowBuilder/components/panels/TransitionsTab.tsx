import { useTranslation } from 'react-i18next';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { portLabel } from '../../utils/activityHandles';
import type { ActivityNodeData } from '../../adapters/toReactFlow';

/** Outgoing edges of the selected activity (full condition, type pill) and the incoming list. */
export function TransitionsTab({ nodeId }: { nodeId: string }) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const edges = useWorkflowStore(s => s.edges);
  const selectEdge = useWorkflowStore(s => s.selectEdge);
  const selectNode = useWorkflowStore(s => s.selectNode);

  const node = nodes.find(n => n.id === nodeId);
  if (!node) return null;
  const data = node.data as ActivityNodeData;
  const nameOf = (id: string) => (nodes.find(n => n.id === id)?.data.name as string) ?? id;
  const outgoing = edges.filter(e => e.source === nodeId);
  const incoming = edges.filter(e => e.target === nodeId);

  const typePill = (type: string | undefined) =>
    type === 'Conditional'
      ? 'badge-primary badge-outline'
      : type === 'Exception'
        ? 'badge-error badge-outline'
        : type === 'Timeout'
          ? 'badge-warning badge-outline'
          : 'badge-ghost';

  return (
    <div className="flex flex-col gap-4 text-sm">
      <section>
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-base-content/60">
          {t('panelV2.outgoing', { count: outgoing.length })}
        </h4>
        {outgoing.length === 0 ? (
          <p className="text-xs text-base-content/60">{t('panelV2.noOutgoing')}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {outgoing.map(e => {
              const type = e.data?.type as string | undefined;
              const condition = (e.data?.condition as string | null) ?? '';
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => selectEdge(e.id)}
                    className="w-full rounded-lg border border-base-300 px-2.5 py-1.5 text-left hover:border-primary"
                  >
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-xs font-medium">
                        {e.sourceHandle ? portLabel(data, e.sourceHandle) : t('panelV2.portless')} →{' '}
                        {nameOf(e.target)}
                      </span>
                      <span className={`badge badge-xs ${typePill(type)}`}>{type ?? 'Normal'}</span>
                    </div>
                    <div className="mt-0.5 break-all font-mono text-[11px] text-base-content/70">
                      {condition || t('panelV2.noCondition')}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section>
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-base-content/60">
          {t('panelV2.incoming', { count: incoming.length })}
        </h4>
        {incoming.length === 0 ? (
          <p className="text-xs text-base-content/60">{t('panelV2.noIncoming')}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {incoming.map(e => (
              <li key={e.id} className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  className="link link-primary min-w-0 truncate"
                  onClick={() => selectNode(e.source)}
                >
                  {nameOf(e.source)}
                </button>
                <span className="ml-auto font-mono text-[11px] text-base-content/50">
                  {e.sourceHandle ?? ''}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => selectEdge(e.id)}
                >
                  →
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
