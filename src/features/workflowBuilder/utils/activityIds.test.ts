import { describe, it, expect } from 'vitest';
import collateral from '../__fixtures__/live-collateral-v5.json';
import quotation from '../__fixtures__/live-quotation-v1.json';
import feeAppointment from '../__fixtures__/live-fee-appointment-v1.json';
import documentFollowup from '../__fixtures__/live-document-followup-v1.json';
import { normalizeSchema } from './normalizeSchema';
import {
  ACTIVITY_ID_MAX,
  ACTIVITY_ID_PATTERN,
  activitySlug,
  checkNewActivity,
  decisionVariable,
  nextActivityId,
  slugFromName,
} from './activityIds';

describe('activitySlug', () => {
  it('kebab-cases the type without the Activity suffix', () => {
    expect(activitySlug('TaskActivity')).toBe('task');
    expect(activitySlug('CompanySelectionActivity')).toBe('company-selection');
    expect(activitySlug('IfElseActivity')).toBe('if-else');
    expect(activitySlug('FanOutTaskActivity')).toBe('fan-out-task');
  });

  it('falls back for unusable types', () => {
    expect(activitySlug('Activity')).toBe('activity');
    expect(activitySlug('')).toBe('activity');
  });
});

describe('nextActivityId', () => {
  it('starts at 1 and skips taken ids', () => {
    expect(nextActivityId('TaskActivity', [])).toBe('task-1');
    expect(nextActivityId('TaskActivity', ['task-1', 'task-2', 'approval-1'])).toBe('task-3');
    expect(nextActivityId('ApprovalActivity', ['task-1', 'approval-1'])).toBe('approval-2');
  });

  it('fills a gap rather than appending', () => {
    expect(nextActivityId('TaskActivity', ['task-1', 'task-3'])).toBe('task-2');
  });

  it('falls back to a uuid when every slug is taken', () => {
    const taken = Array.from({ length: 1000 }, (_, i) => `task-${i + 1}`);
    const id = nextActivityId('TaskActivity', taken);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('slugFromName', () => {
  it('lowercases and joins words with dashes', () => {
    expect(slugFromName('Maker Review')).toBe('maker-review');
    expect(slugFromName('  Maker / Checker!! ')).toBe('maker-checker');
  });

  it('gives nothing for a name with no usable ASCII (Thai, or starting with a digit)', () => {
    expect(slugFromName('ผู้ตรวจสอบ')).toBe('');
    expect(slugFromName('2nd review')).toBe('');
    expect(slugFromName('')).toBe('');
  });
});

describe('decisionVariable', () => {
  it('is keyed on the id with - as _, per type', () => {
    expect(decisionVariable('TaskActivity', 'maker-review')).toBe('maker_review_decisionTaken');
    expect(decisionVariable('ApprovalActivity', 'pending-approval')).toBe(
      'pending_approval_decision',
    );
    expect(decisionVariable('IfElseActivity', 'x')).toBeNull();
  });
});

describe('checkNewActivity', () => {
  const node = (id: string, activityName?: string) => ({
    id,
    data: { properties: activityName ? { activityName } : {} },
  });
  const nodes = [node('start'), node('task-1', 'Maker')];
  const check = (type: string, id: string, name: string, locked = {}) =>
    checkNewActivity(type, id, name, nodes, locked);

  it('accepts a fresh id and name', () => {
    expect(check('TaskActivity', 'checker', 'Checker')).toBeNull();
  });

  it('requires a name and an id', () => {
    expect(check('TaskActivity', 'checker', '   ')).toBe('nameRequired');
    expect(check('TaskActivity', '', 'Checker')).toBe('idRequired');
  });

  it('rejects a bad format and a too long id', () => {
    expect(check('TaskActivity', 'Checker', 'Checker')).toBe('idFormat');
    expect(check('TaskActivity', '1st', 'Checker')).toBe('idFormat');
    expect(check('TaskActivity', 'a b', 'Checker')).toBe('idFormat');
    expect(check('TaskActivity', 'a'.repeat(ACTIVITY_ID_MAX + 1), 'Checker')).toBe('idTooLong');
    expect(check('TaskActivity', 'a'.repeat(ACTIVITY_ID_MAX), 'Checker')).toBeNull();
  });

  it('rejects an id used by a node or by a published version, whatever the case', () => {
    expect(check('TaskActivity', 'task-1', 'Checker')).toBe('idTaken');
    expect(check('TaskActivity', 'gone', 'Checker', { GONE: 'Old' })).toBe('idTaken');
  });

  it('rejects a duplicate or locked name (ignoring case and trailing spaces)', () => {
    expect(check('TaskActivity', 'checker', 'maker  ')).toBe('nameTaken');
    expect(check('ApprovalActivity', 'checker', 'Old', { gone: 'Old' })).toBe('nameTaken');
  });

  it('a type without activityName is named by its id, so the id must not equal a name', () => {
    expect(check('IfElseActivity', 'maker', 'Is it ok?')).toBe('idTaken');
    expect(check('IfElseActivity', 'is-ok', 'Maker')).toBeNull();
  });
});

describe('every live activity id is a valid id', () => {
  const live = [collateral, quotation, feeAppointment, documentFollowup].flatMap(
    json => normalizeSchema(json as Record<string, unknown>).activities,
  );
  it.each(live.map(a => a.id))('%s', id => {
    expect(ACTIVITY_ID_PATTERN.test(id)).toBe(true);
    expect(id.length).toBeLessThanOrEqual(ACTIVITY_ID_MAX);
  });
});
