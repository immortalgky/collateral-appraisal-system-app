import { describe, it, expect } from 'vitest';
import {
  edgeLabel,
  formatDuration,
  portCondition,
  renameOutcomeInCondition,
} from './activityHandles';

describe('portCondition', () => {
  it('uses the outcome variable of the node type', () => {
    expect(portCondition('TaskActivity', 'proceed')).toBe("decision == 'proceed'");
    expect(portCondition('SwitchActivity', '> 30000000')).toBe("case == '> 30000000'");
    expect(portCondition('MeetingActivity', 'released')).toBe("meetingOutcome == 'released'");
    expect(portCondition('IfElseActivity', 'true')).toBe('result == true');
    expect(portCondition('StartActivity', undefined)).toBeNull();
    expect(portCondition('AwaitSignalActivity', null)).toBeNull();
  });
});

describe('edgeLabel', () => {
  it('drops the port clause and keeps the rest', () => {
    expect(
      edgeLabel(
        "decision == 'proceed' && assignmentType == 'External' && isOfflineExternal != true",
        'proceed',
      ),
    ).toBe("assignmentType == 'External' · isOfflineExternal != true");
    expect(edgeLabel("decision == 'proceed'", 'proceed')).toBe('');
    expect(
      edgeLabel("meetingOutcome == 'route_back' && assignmentType == 'Internal'", 'route_back'),
    ).toBe("assignmentType == 'Internal'");
  });
  it('shows the whole condition on an unnamed handle', () => {
    expect(edgeLabel("entrySource == 'UI'", undefined)).toBe("entrySource == 'UI'");
    expect(edgeLabel(null, undefined)).toBe('');
  });
});

describe('renameOutcomeInCondition', () => {
  it('rewrites only the outcome clause', () => {
    expect(
      renameOutcomeInCondition("decision == 'proceed' && other == 'proceed'", 'proceed', 'go'),
    ).toBe("decision == 'go' && other == 'proceed'");
    expect(renameOutcomeInCondition("case == '<= 30000000'", '<= 30000000', '<= 40000000')).toBe(
      "case == '<= 40000000'",
    );
    expect(renameOutcomeInCondition(null, 'a', 'b')).toBeNull();
  });
});

describe('formatDuration', () => {
  it('shortens ISO 8601 durations', () => {
    expect(formatDuration('PT72H')).toBe('72h');
    expect(formatDuration('P2DT4H')).toBe('2d 4h');
    expect(formatDuration('bogus')).toBe('bogus');
    expect(formatDuration(undefined)).toBe('');
  });
});

describe('getHandleIds for ApprovalActivity', () => {
  it('route_back is an outcome only when voteOptions contains it', async () => {
    const { getHandleIds } = await import('./activityHandles');
    const handles = (voteOptions?: string[]) =>
      getHandleIds({ type: 'ApprovalActivity', properties: { voteOptions } as never });
    expect(handles(['approve', 'reject'])).toEqual(['approve', 'recall_to_meeting']);
    expect(handles(['approve', 'route_back'])).toContain('route_back');
    expect(handles(undefined)).toContain('route_back'); // engine default options include it
  });

  it('is decisionConditions ∪ targetVote ∪ route_back ∪ recall_to_meeting — not voteMovements', async () => {
    const { getHandleIds } = await import('./activityHandles');
    expect(
      getHandleIds({
        type: 'ApprovalActivity',
        properties: {
          decisionConditions: { escalate: "decision == 'escalate'" },
          majority: { targetVote: 'approve' },
          voteMovements: { approve: 'F', reject: 'B' },
        } as never,
      }),
    ).toEqual(['escalate', 'approve', 'route_back', 'recall_to_meeting']);
    expect(getHandleIds({ type: 'ApprovalActivity', properties: {} as never })).toEqual([
      'approve',
      'route_back',
      'recall_to_meeting',
    ]);
  });
});

describe('getFixedHandleIds', () => {
  it('Approval route_back is fixed only when voteOptions offers it (case-insensitive)', async () => {
    const { getFixedHandleIds, getHandleIds } = await import('./activityHandles');
    const fixed = (voteOptions?: string[]) =>
      getFixedHandleIds({ type: 'ApprovalActivity', properties: { voteOptions } as never });
    expect(fixed(undefined)).toEqual(['route_back', 'recall_to_meeting']);
    expect(fixed(['approve', 'ROUTE_BACK'])).toEqual(['route_back', 'recall_to_meeting']);
    expect(fixed(['approve', 'reject'])).toEqual(['recall_to_meeting']);
    // and it is the same rule getHandleIds uses
    const handles = (voteOptions: string[]) =>
      getHandleIds({ type: 'ApprovalActivity', properties: { voteOptions } as never });
    expect(handles(['approve', 'Route_Back'])).toContain('route_back');
    expect(handles(['approve', 'reject'])).not.toContain('route_back');
    expect(getFixedHandleIds({ type: 'SwitchActivity', properties: {} })).toEqual(['default']);
    expect(getFixedHandleIds({ type: 'TaskActivity', properties: {} })).toEqual([]);
  });
});
