import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReactFlow } from '@xyflow/react';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import type { ValidationIssue } from '../../types';
import { groupIssues } from '../../utils/validateGraph';
import { formatIssue } from '../../utils/issues';

type Row = { severity: 'error' | 'warning'; issue: ValidationIssue };

/**
 * Bottom-docked, collapsible list of the live lint. "Go" selects the activity or
 * transition and centres the viewport on it.
 */
export function ProblemsStrip() {
  const { t } = useTranslation('workflowBuilder');
  const [open, setOpen] = useState(true);
  const problems = useWorkflowStore(s => s.problems);
  const edges = useWorkflowStore(s => s.edges);
  const selectNode = useWorkflowStore(s => s.selectNode);
  const selectEdge = useWorkflowStore(s => s.selectEdge);
  const clearSelection = useWorkflowStore(s => s.clearSelection);
  const { setCenter, getNode } = useReactFlow();

  const { errors, warningRows, visibleWarnings, visibleIssueCount: total } = groupIssues(problems);
  const rows: Row[] = [
    ...errors.map(issue => ({ severity: 'error' as const, issue })),
    ...warningRows.map(issue => ({ severity: 'warning' as const, issue })),
  ];

  const goTo = (issue: ValidationIssue) => {
    // the variables list is what the panel shows when nothing is selected
    if (issue.code === 'VARIABLES_INVALID') return clearSelection();
    const edge = issue.transitionId ? edges.find(e => e.id === issue.transitionId) : undefined;
    if (edge) selectEdge(edge.id);
    else if (issue.activityId) selectNode(issue.activityId);
    const nodeId = issue.activityId ?? edge?.source;
    const node = nodeId ? getNode(nodeId) : undefined;
    if (!node) return;
    const w = node.measured?.width ?? 240;
    const h = node.measured?.height ?? 120;
    void setCenter(node.position.x + w / 2, node.position.y + h / 2, { zoom: 1, duration: 400 });
  };

  return (
    <section
      aria-label={t('problems.title')}
      className="flex max-h-[40%] flex-col border-t border-base-300 bg-base-100"
    >
      <div className="flex h-9 items-center gap-2 px-2">
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          aria-label={open ? t('problems.collapse') : t('problems.expand')}
        >
          {open ? '▾' : '▸'}
        </button>
        <span className="text-sm font-semibold">{t('problems.title')}</span>
        {errors.length > 0 && (
          <span className="badge badge-error badge-sm">
            {t('problems.summaryErrors', { count: errors.length })}
          </span>
        )}
        {visibleWarnings > 0 && (
          <span className="badge badge-warning badge-sm">
            {t('problems.summaryWarnings', { count: visibleWarnings })}
          </span>
        )}
        {total === 0 && <span className="text-xs text-base-content/60">{t('problems.none')}</span>}
      </div>
      {open && total > 0 && (
        <ul className="divide-y divide-base-200 overflow-y-auto text-sm">
          {rows.map(({ severity, issue }, i) => (
            <li
              key={`${issue.code}-${issue.activityId ?? ''}-${issue.transitionId ?? ''}-${i}`}
              className="flex items-start gap-3 px-3 py-1.5"
            >
              <span
                className={`badge badge-sm shrink-0 ${severity === 'error' ? 'badge-error' : 'badge-warning'}`}
              >
                {t(severity === 'error' ? 'problems.error' : 'problems.warning')}
              </span>
              <span className="min-w-0 flex-1">
                {formatIssue(t, issue)}
                {(issue.activityId || issue.transitionId) && (
                  <span className="ml-2 font-mono text-[11px] text-base-content/50">
                    {issue.transitionId ?? issue.activityId}
                  </span>
                )}
              </span>
              {(issue.activityId || issue.transitionId || issue.code === 'VARIABLES_INVALID') && (
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  onClick={() => goTo(issue)}
                >
                  {t('problems.go')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
