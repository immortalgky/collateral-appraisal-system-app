import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { usePreviewPublish, usePublishVersion, type PublishError } from '../../api';
import { bodyErrorMessage } from '../../utils/saveFailure';
import type { PublishImpactReport, PublishVersionResponse, ValidationIssue } from '../../types';
import { formatIssue } from '../../utils/issues';

interface Props {
  open: boolean;
  onClose: () => void;
  definitionId: string;
  versionId: string;
  /** Problems that block publishing (client lint or backend). Non-empty = no preview, no publish. */
  validationErrors?: ValidationIssue[];
  /** Backend rejected the publish with 422 — let the page highlight the issues. */
  onValidationErrors?: (issues: ValidationIssue[]) => void;
  onPublished: (result: PublishVersionResponse) => void;
}

const impactColor: Record<string, string> = {
  Low: 'badge-info',
  Medium: 'badge-warning',
  High: 'badge-error',
  Critical: 'badge-error',
};

export function PublishPreviewModal({
  open,
  onClose,
  definitionId,
  versionId,
  validationErrors = [],
  onValidationErrors,
  onPublished,
}: Props) {
  const { t } = useTranslation('workflowBuilder');
  const [report, setReport] = useState<PublishImpactReport | null>(null);

  const previewMutation = usePreviewPublish();
  const publishMutation = usePublishVersion();

  const blocked = validationErrors.length > 0;

  // Fetch preview whenever modal opens (not when validation already blocks publishing)
  useEffect(() => {
    if (!open || blocked) return;
    setReport(null);
    previewMutation.mutate({ definitionId, versionId }, { onSuccess: setReport });
  }, [open, blocked, definitionId, versionId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const handlePublish = () => {
    if (!report) return;
    publishMutation.mutate(
      {
        definitionId,
        versionId,
        confirmedBreakingChangeHash: report.breakingChangeHash,
      },
      {
        onSuccess: result => {
          if (!result.isSuccess) {
            toast.error(result.errorMessage || t('errors.publishFailed'));
            return;
          }
          toast.success(t('toasts.workflowPublished', { version: result.version }));
          onPublished(result);
        },
        onError: (err: unknown) => {
          const e = err as PublishError;
          // 409 with a fresh report — only claim "breaking changes changed" when the hash really
          // moved; otherwise the server refused for another reason and its message is the truth.
          if (e?.impactReport) {
            const moved = e.impactReport.breakingChangeHash !== report.breakingChangeHash;
            setReport(e.impactReport);
            toast.error(
              moved
                ? t('errors.breakingChangesUpdated')
                : (e.serverMessage ?? t('errors.failedToPublish')),
            );
            return;
          }
          // 422 — schema failed backend validation; list the problems
          if (e?.validationErrors) {
            onValidationErrors?.(e.validationErrors);
            toast.error(t('errors.validationIssues', { count: e.validationErrors.length }));
            return;
          }
          toast.error(bodyErrorMessage(err) ?? t('errors.failedToPublish'));
        },
      },
    );
  };

  const isLoading = previewMutation.isPending;
  const isPublishing = publishMutation.isPending;
  const hasInstances = report && (report.safeCount > 0 || report.unsafeCount > 0);

  return (
    <dialog open className="modal modal-open">
      <div className="modal-box max-w-2xl">
        <h3 className="text-lg font-bold">{t('publish.title')}</h3>

        {blocked ? (
          <div className="mt-4">
            <p className="mb-2 text-sm font-semibold text-error">
              {t('publish.validationBlocked', { count: validationErrors.length })}
            </p>
            <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto text-sm">
              {validationErrors.map((issue, i) => (
                <li key={`${issue.code}-${i}`} className="rounded border border-error/30 px-2 py-1">
                  <span className="font-mono text-[10px] text-base-content/50">{issue.code}</span>{' '}
                  {formatIssue(t, issue)}
                </li>
              ))}
            </ul>
          </div>
        ) : isLoading ? (
          <div className="flex justify-center p-8">
            <span className="loading loading-spinner" />
          </div>
        ) : report ? (
          <div className="mt-4 flex flex-col gap-4">
            {/* Breaking changes */}
            <div>
              <h4 className="mb-2 text-sm font-semibold">{t('publish.breakingChanges')}</h4>
              {report.breakingChanges.length === 0 ? (
                <p className="text-sm text-success">{t('publish.noBreakingChanges')}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {report.breakingChanges.map((bc, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2 rounded-lg border border-base-300 p-2"
                    >
                      <span
                        className={`badge badge-sm shrink-0 ${impactColor[bc.impact] ?? 'badge-ghost'}`}
                      >
                        {bc.impact}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm">{bc.description}</p>
                        <p className="text-xs text-base-content/60">{bc.affectedComponent}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Running instance impact */}
            {hasInstances && (
              <div>
                <h4 className="mb-2 text-sm font-semibold">{t('publish.runningInstances')}</h4>
                <p className="text-sm">
                  {t(
                    report.safeCount + report.unsafeCount !== 1
                      ? 'publish.runningInstancesAffected_other'
                      : 'publish.runningInstancesAffected_one',
                    { count: report.safeCount + report.unsafeCount },
                  )}{' '}
                  <span className="text-success">
                    {t('publish.safeCount', { count: report.safeCount })}
                  </span>
                  ,{' '}
                  <span className="text-error">
                    {t('publish.unsafeCount', { count: report.unsafeCount })}
                  </span>
                </p>
                {report.sample.length > 0 && (
                  <div className="mt-2 overflow-x-auto">
                    <table className="table table-xs w-full">
                      <thead>
                        <tr>
                          <th>{t('publish.columns.instance')}</th>
                          <th>{t('publish.columns.currentActivity')}</th>
                          <th>{t('publish.columns.started')}</th>
                          <th>{t('publish.columns.status')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.sample.map(inst => (
                          <tr key={inst.instanceId}>
                            <td className="font-mono text-xs">{inst.instanceId.slice(0, 8)}…</td>
                            <td>{inst.currentActivityId}</td>
                            <td>{new Date(inst.startedOn).toLocaleDateString()}</td>
                            <td>
                              <span
                                className={`badge badge-xs ${
                                  inst.classification === 'Safe' ? 'badge-success' : 'badge-error'
                                }`}
                              >
                                {inst.classification}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {report.unsafeCount > 0 && (
                  <p className="mt-2 text-xs text-base-content/60">
                    {t('publish.unsafePinnedNotice')}
                  </p>
                )}
              </div>
            )}
          </div>
        ) : previewMutation.isError ? (
          <p className="mt-4 text-sm text-error">{t('errors.failedToLoadPreview')}</p>
        ) : null}

        <div className="modal-action">
          <button onClick={onClose} className="btn btn-ghost btn-sm" disabled={isPublishing}>
            {t('publish.cancel')}
          </button>
          <button
            onClick={handlePublish}
            disabled={blocked || isLoading || isPublishing}
            className="btn btn-primary btn-sm"
          >
            {isPublishing ? <span className="loading loading-spinner loading-xs" /> : null}
            {hasInstances && report!.unsafeCount > 0
              ? t('publish.publishAndMigrate')
              : t('publish.publishButton')}
          </button>
        </div>
      </div>
      <button
        type="button"
        aria-label={t('publish.cancel')}
        className="modal-backdrop"
        onClick={onClose}
      />
    </dialog>
  );
}
