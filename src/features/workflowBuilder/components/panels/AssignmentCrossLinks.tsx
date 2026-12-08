import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useHasPermission } from '@shared/hooks/useHasPermission';
import { useListTaskAssignmentConfigs } from '@features/workflowAssignmentConfig/api/taskAssignmentConfig';

/**
 * "Where assignment is defined" — the JSON edited here, the DB override that shadows
 * it (if any), and the pipeline steps page. Links need WORKFLOW_ADMIN like the pages
 * they open; without it only the facts are shown.
 */
export function AssignmentCrossLinks({
  activityId,
  initial,
  revisit,
}: {
  activityId: string;
  /** Strategy names in the order the engine tries them: first visit, then after a route-back. */
  initial: string[];
  revisit: string[];
}) {
  const { t } = useTranslation('workflowBuilder');
  const canAdmin = useHasPermission('WORKFLOW_ADMIN');
  // the endpoint is WORKFLOW_ADMIN-only (403 otherwise) — do not even ask without it
  const { data: overrides } = useListTaskAssignmentConfigs({ activityId }, { enabled: canAdmin });
  // The route param is this definition's id. An override scoped to another workflow's definition
  // (same activity id, e.g. a copy of this workflow) does not shadow this JSON; one with no
  // definition applies to every workflow.
  const { workflowId } = useParams<{ workflowId: string }>();
  // A disabled override is not applied by the engine either.
  const hasOverride = (overrides ?? []).some(
    o =>
      o.isActive &&
      (!o.workflowDefinitionId ||
        o.workflowDefinitionId.toLowerCase() === workflowId?.toLowerCase()),
  );

  return (
    <section className="rounded-lg border border-base-300 text-xs">
      <h4 className="border-b border-base-300 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-base-content/60">
        {t('crossLinks.title')}
      </h4>
      <div className="grid grid-cols-[88px_1fr] gap-x-2 gap-y-2 px-3 py-2">
        <span className="text-base-content/60">{t('crossLinks.firstAssignment')}</span>
        <span className="flex flex-wrap items-center gap-1">
          <span className="font-mono">{initial.join(' → ') || '—'}</span>
          <span className="badge badge-success badge-outline badge-xs">
            {t('crossLinks.thisPanel')}
          </span>
        </span>
        <span className="text-base-content/60">{t('crossLinks.routedBack')}</span>
        <span className="font-mono">{revisit.join(' → ') || '—'}</span>

        {canAdmin && (
          <>
            <span className="text-base-content/60">{t('crossLinks.database')}</span>
            <span>
              {hasOverride ? (
                <>
                  <span className="badge badge-warning badge-xs">
                    {t('crossLinks.overrideBadge')}
                  </span>
                  <div className="mt-0.5 text-base-content/70">{t('crossLinks.overrideHint')}</div>
                </>
              ) : (
                <span className="text-base-content/70">{t('crossLinks.noOverride')}</span>
              )}
              <Link
                to={`/admin/workflow-assignment-config?activityId=${encodeURIComponent(activityId)}`}
                className="link link-primary block"
              >
                {t('crossLinks.openOverrides')}
              </Link>
            </span>
          </>
        )}

        <span className="text-base-content/60">{t('crossLinks.pipeline')}</span>
        <span>
          {canAdmin ? (
            <Link
              to={`/admin/workflow-step-validation?activityId=${encodeURIComponent(activityId)}`}
              className="link link-primary"
            >
              {t('crossLinks.openPipeline')}
            </Link>
          ) : (
            <span className="text-base-content/70">{t('crossLinks.openPipeline')}</span>
          )}
        </span>
      </div>
    </section>
  );
}
