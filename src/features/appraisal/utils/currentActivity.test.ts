import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { currentActivityLabel } from './currentActivity';

const t = i18n.getFixedT('en', 'appraisal');
const log = [
  { activityName: 'Verification', status: 'Completed' },
  { activityName: 'PendingApproval:P4252', status: 'Completed' },
] as never;

describe('currentActivityLabel', () => {
  it('shows the workflow status once the workflow has ended', () => {
    expect(currentActivityLabel({ workflowStatus: 'Completed', activityLog: log }, t)).toBe(
      'Completed',
    );
    expect(currentActivityLabel({ workflowStatus: 'Cancelled', activityLog: log }, t)).toBe(
      'Cancelled',
    );
  });

  it('shows Failed too', () => {
    expect(currentActivityLabel({ workflowStatus: 'Failed', activityLog: log }, t)).toBe('Failed');
  });

  it('lets Suspended fall through to the log', () => {
    expect(currentActivityLabel({ workflowStatus: 'Suspended', activityLog: log }, t)).toBe(
      'PendingApproval:P4252',
    );
  });

  it('keeps the pending entry while running, else the last one', () => {
    const running = [
      { activityName: 'Verification', status: 'Pending' },
      { activityName: 'Later', status: 'Completed' },
    ] as never;
    expect(currentActivityLabel({ workflowStatus: 'Running', activityLog: running }, t)).toBe(
      'Verification',
    );
    expect(currentActivityLabel({ workflowStatus: 'Running', activityLog: log }, t)).toBe(
      'PendingApproval:P4252',
    );
  });

  it('is null with no progress or an empty log', () => {
    expect(currentActivityLabel(undefined, t)).toBeNull();
    expect(currentActivityLabel({ workflowStatus: 'Running', activityLog: [] }, t)).toBeNull();
  });
});
