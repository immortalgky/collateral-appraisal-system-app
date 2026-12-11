import type { TFunction } from 'i18next';
import type { WorkflowProgressResponse } from '../api/workflow';

const TERMINAL_STATUSES = ['Completed', 'Cancelled', 'Failed'];

/**
 * The Overview's "Current Activity". A finished workflow has no current step (its activity log
 * ends on a closed vote task), so the workflow's own status is shown; while it runs, the pending
 * log entry, else the last one.
 */
export const currentActivityLabel = (
  progress: Pick<WorkflowProgressResponse, 'workflowStatus' | 'activityLog'> | undefined,
  t: TFunction<'appraisal'>,
): string | null => {
  if (!progress) return null;
  if (progress.workflowStatus && TERMINAL_STATUSES.includes(progress.workflowStatus)) {
    return t(`workflowStatus.${progress.workflowStatus}` as 'workflowStatus.Completed');
  }
  const log = progress.activityLog;
  if (!log || log.length === 0) return null;
  return (log.find(a => a.status === 'Pending') ?? log[log.length - 1]).activityName;
};
