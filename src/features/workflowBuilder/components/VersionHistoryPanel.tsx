import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { isAxiosError } from '@shared/utils/errorUtils';
import { useDeleteDraftVersion, useGetVersions, useListRunningInstances } from '../api';
import type { WorkflowDefinitionVersion } from '../types';

interface Props {
  definitionId: string;
  /** Version currently shown on the canvas. */
  currentVersionId?: string;
  /** Open a Published/Deprecated version read-only on the canvas. */
  onOpenReadOnly: (version: WorkflowDefinitionVersion) => void;
  /** Return to the latest (editable) version. */
  onOpenLatest: () => void;
}

function RunningCount({ definitionId, versionId }: { definitionId: string; versionId: string }) {
  // Only while the popover is mounted; a minute of staleness is fine for a count
  // exact count from the backend; the rows themselves are not needed here
  const { data } = useListRunningInstances(definitionId, versionId, {
    take: 1,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  return <>{data?.totalCount ?? '–'}</>;
}

const statusBadge = (status: string) =>
  status === 'Published'
    ? 'badge-success'
    : status === 'Draft'
      ? 'badge-warning'
      : status === 'Deprecated'
        ? 'badge-ghost'
        : 'badge-neutral';

/** Popover body for the toolbar "Versions" button: one row per version with open actions. */
export function VersionHistoryPanel({
  definitionId,
  currentVersionId,
  onOpenReadOnly,
  onOpenLatest,
}: Props) {
  const { t } = useTranslation('workflowBuilder');
  const navigate = useNavigate();
  const { data: versions, isLoading } = useGetVersions(definitionId);
  const publishedVersion = versions?.find(v => v.status === 'Published');
  const latest = versions?.[0];
  const deleteMutation = useDeleteDraftVersion();

  // Only drafts are deletable; the backend answers 409 for anything else.
  const handleDelete = (v: WorkflowDefinitionVersion) => {
    if (!window.confirm(t('versionsV2.deleteConfirm', { version: v.version }))) return;
    deleteMutation.mutate(
      { definitionId, versionId: v.id },
      {
        onSuccess: () => {
          toast.success(t('versionsV2.deleted'));
          if (v.id === currentVersionId) onOpenLatest();
        },
        onError: err => {
          toast.error(
            isAxiosError(err) && err.response?.status === 409
              ? t('versionsV2.deleteNotDraft')
              : t('versionsV2.deleteFailed'),
          );
        },
      },
    );
  };

  return (
    <div
      role="dialog"
      aria-label={t('versionHistory.title')}
      className="w-[460px] rounded-lg border border-base-300 bg-base-100 p-3 text-sm shadow-xl"
    >
      <h3 className="mb-2 font-semibold">{t('versionHistory.title')}</h3>
      {isLoading ? (
        <div className="flex justify-center p-6">
          <span className="loading loading-spinner" />
        </div>
      ) : !versions || versions.length === 0 ? (
        <p className="py-2 text-base-content/60">{t('versionHistory.noVersions')}</p>
      ) : (
        <table className="table table-xs">
          <thead>
            <tr>
              <th>{t('list.columns.version')}</th>
              <th>{t('list.columns.created')}</th>
              <th className="text-right">{t('versionsV2.running')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {versions.map(v => {
              const isCurrent = v.id === currentVersionId;
              const isLatest = v.id === latest?.id;
              const date = v.publishedAt ?? v.createdAt;
              return (
                <tr key={v.id} className={isCurrent ? 'bg-primary/5' : ''}>
                  <td>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-semibold">v{v.version}</span>
                      <span className={`badge badge-xs ${statusBadge(v.status)}`}>{v.status}</span>
                      {isCurrent && (
                        <span className="badge badge-primary badge-outline badge-xs">
                          {t('versionHistory.current')}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="whitespace-nowrap text-base-content/70">
                    {date ? new Date(date).toLocaleDateString() : '—'}
                  </td>
                  <td className="text-right">
                    <RunningCount definitionId={definitionId} versionId={v.id} />
                  </td>
                  <td className="text-right">
                    <div className="flex justify-end gap-1">
                      {isLatest
                        ? !isCurrent && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={onOpenLatest}
                            >
                              {latest?.status === 'Draft'
                                ? t('versionsV2.openDraft')
                                : t('versionsV2.openReadOnly')}
                            </button>
                          )
                        : !isCurrent && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => onOpenReadOnly(v)}
                            >
                              {t('versionsV2.openReadOnly')}
                            </button>
                          )}
                      {v.status === 'Draft' && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs text-error"
                          onClick={() => handleDelete(v)}
                          disabled={deleteMutation.isPending}
                        >
                          {t('versionsV2.delete')}
                        </button>
                      )}
                      {v.status === 'Deprecated' && publishedVersion && (
                        <button
                          onClick={() =>
                            navigate(
                              `/workflow-builder/${definitionId}/versions/${publishedVersion.id}/migrate?fromVersionId=${v.id}`,
                            )
                          }
                          className="btn btn-warning btn-xs"
                        >
                          {t('versionHistory.migrateButton')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="mt-2 text-[11px] text-base-content/60">{t('versionsV2.note')}</p>
    </div>
  );
}
