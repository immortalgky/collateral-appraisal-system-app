import { describe, it, expect } from 'vitest';
import en from '../../../i18n/locales/en/workflowBuilder.json';
import th from '../../../i18n/locales/th/workflowBuilder.json';
import { ISSUE_EN, formatIssue, makeIssue } from './issues';
import { mergeServerIssues } from './saveFailure';

describe('client lint messages are tokens, not literals', () => {
  it('the English fallback table equals the en locale, key for key', () => {
    expect(en.problems.issue).toEqual(ISSUE_EN);
  });

  it('every key is translated in th, with the same placeholders', () => {
    const slots = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort();
    for (const [key, text] of Object.entries(ISSUE_EN)) {
      const thText = (th.problems.issue as Record<string, string>)[key];
      expect(thText, key).toBeTruthy();
      expect(slots(thText), key).toEqual(slots(text));
    }
  });

  it('an issue carries its key and params, and keeps an English message', () => {
    const issue = makeIssue('NO_OUTGOING', 'noOutgoing', { name: 'Review' }, { activityId: 'r' });
    expect(issue).toMatchObject({
      code: 'NO_OUTGOING',
      message: 'Review has no outgoing transition',
      i18n: { key: 'noOutgoing', params: { name: 'Review' } },
      activityId: 'r',
    });
  });

  it('formatIssue translates a lint issue and passes a server issue through', () => {
    const t = ((key: string, o: { name: string; defaultValue: string }) =>
      `${key}|${o.name}|${o.defaultValue}`) as never;
    const lint = makeIssue('NO_OUTGOING', 'noOutgoing', { name: 'Review' });
    expect(formatIssue(t, lint)).toBe(
      'problems.issue.noOutgoing|Review|Review has no outgoing transition',
    );
    expect(formatIssue(t, { code: 'X', message: 'from the server' })).toBe('from the server');
  });
});

describe('a backend ForkBranchNeverJoins issue', () => {
  const server = {
    code: 'ForkBranchNeverJoins',
    message: 'English from the server',
    activityId: 'a',
  };

  it('shows the translated text of the client lint', () => {
    const t = ((key: string, o: { defaultValue: string }) => `${key}|${o.defaultValue}`) as never;
    expect(formatIssue(t, server)).toBe(
      `problems.issue.forkBranchNeverJoins|English from the server`,
    );
  });

  it('is the same issue as the client lint one when merged', () => {
    const client = makeIssue(
      'FORK_BRANCH_NEVER_JOINS',
      'forkBranchNeverJoins',
      { name: 'A' },
      { activityId: 'a' },
    );
    expect(mergeServerIssues([client], [server])).toEqual([client]);
  });
});

describe('a backend ForkWithoutJoin issue', () => {
  it('shows the translated text and merges with the client lint one', () => {
    const server = { code: 'ForkWithoutJoin', message: 'English', activityId: 'f' };
    const t = ((key: string) => key) as never;
    expect(formatIssue(t, server)).toBe('problems.issue.forkWithoutJoin');
    const client = makeIssue(
      'FORK_WITHOUT_JOIN',
      'forkWithoutJoin',
      { name: 'F' },
      { activityId: 'f' },
    );
    expect(mergeServerIssues([client], [server])).toEqual([client]);
  });
});

describe('a backend DuplicateJoinForFork issue', () => {
  it('shows the translated text and merges with the client lint one', () => {
    const server = { code: 'DuplicateJoinForFork', message: 'English', activityId: 'j2' };
    const t = ((key: string) => key) as never;
    expect(formatIssue(t, server)).toBe('problems.issue.duplicateJoinForFork');
    const client = makeIssue(
      'DUPLICATE_JOIN_FOR_FORK',
      'duplicateJoinForFork',
      {},
      { activityId: 'j2' },
    );
    expect(mergeServerIssues([client], [server])).toEqual([client]);
  });
});
