import { useState, useEffect } from 'react';
import { useParams, useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { useGetVersions, useListRunningInstances, useMigrateInstances } from '../api';
import DataErrorState from '@shared/components/DataErrorState';
import { bodyErrorMessage } from '../utils/saveFailure';
import { classifyRows, effectiveAction, summarizeActions } from '../utils/migrationActions';
import { useMigrationStore } from '../hooks/useMigrationStore';
import { InstanceTable } from '../components/migrate/InstanceTable';
import { InstanceActionPanel } from '../components/migrate/InstanceActionPanel';
import type { PublishImpactReport, MigrateInstancesResult } from '../types';

export default function MigrateInstancesPage() {
  const { t } = useTranslation('workflowBuilder');
  const { workflowId = '', targetVersionId = '' } = useParams<{
    workflowId: string;
    targetVersionId: string;
  }>();
  const [searchParams] = useSearchParams();
  const fromVersionId = searchParams.get('fromVersionId') ?? undefined;
  const navigate = useNavigate();
  const location = useLocation();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [impactReport, setImpactReport] = useState<PublishImpactReport | null>(null);
  const [resultModal, setResultModal] = useState<MigrateInstancesResult | null>(null);

  const { actions, setAction, bulkSet, reset } = useMigrationStore();

  // The instances endpoint needs a version. Opened from the Versions popover the URL carries
  // ?fromVersionId; opened right after publish it does not, so take the version the publish just
  // deprecated: the newest non-target version that is Deprecated.
  const { data: versions } = useGetVersions(workflowId);
  const sourceVersionId =
    fromVersionId ??
    versions
      ?.filter(v => v.id !== targetVersionId && v.status === 'Deprecated')
      .sort((a, b) => b.version - a.version)[0]?.id;
  const {
    data: instancePage,
    isLoading: loadingInstances,
    isError: instancesFailed,
    refetch: refetchInstances,
  } = useListRunningInstances(workflowId, sourceVersionId, { take: 1000, targetVersionId });
  const instances = instancePage?.items ?? [];
  const totalCount = instancePage?.totalCount ?? instances.length;
  const capped = instances.length < totalCount;

  const migrateMutation = useMigrateInstances(workflowId, targetVersionId);

  // The store is global: choices from an earlier visit or another version pair must not carry
  // over (a stale 'bump' could migrate a row that is Unsafe for this pair).
  useEffect(() => {
    reset();
  }, [reset, sourceVersionId, targetVersionId]);

  // Impact report comes from navigation state (set by WorkflowBuilderPage on publish success).
  // Router state does not survive a refresh, so mirror it in sessionStorage per target version;
  // without it every instance would default to Safe.
  useEffect(() => {
    const storageKey = `workflowBuilder.impactReport.${targetVersionId}`;
    const fromNav = (location.state as { impactReport?: PublishImpactReport } | null)?.impactReport;
    if (fromNav) {
      setImpactReport(fromNav);
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(fromNav));
      } catch {
        /* storage full or blocked — the nav state still served this visit */
      }
      return;
    }
    try {
      const cached = sessionStorage.getItem(storageKey);
      if (cached) setImpactReport(JSON.parse(cached) as PublishImpactReport);
    } catch {
      /* malformed or blocked — fall back to Safe defaults */
    }
  }, [location.state, targetVersionId]);

  // Per-row `impact` from the instances list; the publish-preview sample only fills in rows the
  // list left null. Rows with neither stay unclassified: shown as Unknown and pinned by default.
  const classifications = classifyRows(instances, impactReport?.sample ?? []);

  const selectedInstance = instances.find(i => i.id === selectedId) ?? null;

  const allIds = instances.map(i => i.id);
  const safeIds = instances.filter(i => classifications[i.id] === 'Safe').map(i => i.id);
  const unsafeIds = instances.filter(i => classifications[i.id] === 'Unsafe').map(i => i.id);

  // Untouched rows carry their default (Safe → migrate), so the footer and the request agree.
  const summary = summarizeActions(allIds, classifications, actions);
  const { bump: bumpCount, skip: skipCount } = summary;

  const handleApply = () => {
    const { safeInstanceIds } = summary;

    if (safeInstanceIds.length === 0) {
      toast(t('toasts.noInstancesSelected'));
      return;
    }

    migrateMutation.mutate(
      {
        targetVersionId,
        safeInstanceIds,
        manualRemaps: {},
      },
      {
        onSuccess: result => {
          setResultModal(result);
          reset();
        },
        onError: err => {
          // 404 unknown target / 409 target not Published arrive as ProblemDetails
          toast.error(bodyErrorMessage(err) ?? t('errors.migrationFailed'));
        },
      },
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-base-300 bg-base-100 px-4 py-2">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(`/workflow-builder/${workflowId}`)}
            className="btn btn-ghost btn-sm"
            aria-label={t('toolbar.backToList')}
          >
            ←
          </button>
          <h1 className="text-base font-semibold">{t('migrate.title')}</h1>
          {capped && (
            <span className="badge badge-warning badge-sm" title={t('migrate.cappedTitle')}>
              {t('migrate.capped', { shown: instances.length, total: totalCount })}
            </span>
          )}
        </div>

        {/* Bulk actions */}
        <div className="flex items-center gap-2">
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => bulkSet(safeIds, { kind: 'bump' })}
            disabled={safeIds.length === 0}
          >
            {t('migrate.bulkSafeLabel')}
          </button>
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => bulkSet(unsafeIds, { kind: 'skip' })}
            disabled={unsafeIds.length === 0}
          >
            {t('migrate.bulkUnsafeLabel')}
          </button>
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => bulkSet(allIds, { kind: 'skip' })}
            disabled={allIds.length === 0}
          >
            {t('migrate.clearAll')}
          </button>
        </div>
      </div>

      {/* Split pane */}
      <div className="grid flex-1 grid-cols-[1fr_24rem] overflow-hidden">
        {/* Left — instance table */}
        <div className="overflow-y-auto border-r border-base-300 p-4">
          {loadingInstances ? (
            <div className="flex justify-center p-8">
              <span className="loading loading-spinner" />
            </div>
          ) : instancesFailed && !instancePage ? (
            // an empty table would read as "nothing is running"
            <DataErrorState variant="inline" onRetry={() => void refetchInstances()} />
          ) : (
            <InstanceTable
              instances={instances}
              classifications={classifications}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          )}
        </div>

        {/* Right — action panel */}
        <div className="overflow-y-auto">
          <InstanceActionPanel
            instance={selectedInstance}
            classification={selectedId ? classifications[selectedId] : undefined}
            breakingChanges={impactReport?.breakingChanges ?? []}
            currentAction={
              selectedId
                ? effectiveAction(actions[selectedId], classifications[selectedId])
                : undefined
            }
            onActionChange={action => {
              if (selectedId) setAction(selectedId, action);
            }}
          />
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-base-300 bg-base-100 px-4 py-2">
        <p className="text-sm text-base-content/60">
          {t('migrate.footer', { bump: bumpCount, skip: skipCount })}
        </p>
        {instancesFailed && instancePage && (
          <div role="alert" className="flex items-center gap-2 text-xs text-error">
            {t('migrate.refreshFailed')}
            <button className="btn btn-outline btn-xs" onClick={() => void refetchInstances()}>
              {t('migrate.retry')}
            </button>
          </div>
        )}
        <button
          className="btn btn-primary btn-sm"
          // the rows on screen are from before the failed refresh: do not act on them
          disabled={migrateMutation.isPending || bumpCount === 0 || instancesFailed}
          onClick={handleApply}
        >
          {migrateMutation.isPending ? (
            <span className="loading loading-spinner loading-xs" />
          ) : null}
          {t('migrate.applyMigration')}
        </button>
      </div>

      {/* Result modal */}
      {resultModal && (
        <dialog open className="modal modal-open">
          <div className="modal-box">
            <h3 className="text-lg font-bold">{t('migrate.resultModal.title')}</h3>
            <div className="mt-4 flex flex-col gap-1 text-sm">
              <p>
                <span className="text-success">{resultModal.migratedCount}</span>{' '}
                {t('migrate.resultModal.migrated')}
              </p>
              {resultModal.failedCount > 0 && (
                <p>
                  <span className="text-error">{resultModal.failedCount}</span>{' '}
                  {t('migrate.resultModal.failed')}
                </p>
              )}
              <p>
                {resultModal.skippedCount} {t('migrate.resultModal.skipped')}
              </p>
              {resultModal.migratedBy && (
                <p className="text-xs text-base-content/60">
                  {t('migrate.resultModal.by', { user: resultModal.migratedBy })}
                </p>
              )}
              {resultModal.results.length > 0 && (
                <div className="mt-2 max-h-64 overflow-y-auto">
                  <p className="text-xs font-semibold">{t('migrate.resultModal.resultsTitle')}</p>
                  {resultModal.results.map(r => (
                    <p
                      key={r.instanceId}
                      className={`font-mono text-xs ${
                        r.success || r.skipped ? 'text-base-content/70' : 'text-error'
                      }`}
                    >
                      {r.success ? '✓' : r.skipped ? '–' : '✗'} {r.instanceId.slice(0, 8)}…{' '}
                      {r.success
                        ? r.newCurrentActivityId
                          ? `→ ${r.newCurrentActivityId}`
                          : ''
                        : r.error}
                    </p>
                  ))}
                </div>
              )}
            </div>
            <div className="modal-action">
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setResultModal(null);
                  navigate(`/workflow-builder/${workflowId}`);
                }}
              >
                {t('migrate.resultModal.done')}
              </button>
            </div>
          </div>
          <button
            type="button"
            aria-label={t('migrate.resultModal.done')}
            className="modal-backdrop"
            onClick={() => setResultModal(null)}
          />
        </dialog>
      )}
    </div>
  );
}
