import { describe, it, expect } from 'vitest';
import { toNumber, numberText, csvToList, nameOrAbsent } from './shared';
import { approvalToForm, formToApproval } from './approval';
import { forkToForm, formToFork } from './fork';
import { joinToForm, formToJoin } from './join';
import { variablesFromRows, rowsFromVariables, convertText } from './variables';
import type { ApprovalProperties } from '../types';

describe('toNumber', () => {
  it('reads numbers and numeric text, rejects the rest', () => {
    expect(toNumber(3)).toBe(3);
    expect(toNumber('3')).toBe(3);
    expect(toNumber(' 2.5 ')).toBe(2.5);
    expect(toNumber('0')).toBe(0);
    expect(toNumber('')).toBeUndefined();
    expect(toNumber('  ')).toBeUndefined();
    expect(toNumber('abc')).toBeUndefined();
    expect(toNumber(NaN)).toBeUndefined();
    expect(toNumber(null)).toBeUndefined();
  });
  it('numberText round-trips and blanks the unset', () => {
    expect(numberText(0)).toBe('0');
    expect(numberText(undefined)).toBe('');
    expect(numberText(null)).toBe('');
  });
  it('csvToList trims and drops blanks', () => {
    expect(csvToList(' a, b ,, c ')).toEqual(['a', 'b', 'c']);
    expect(csvToList('')).toEqual([]);
  });
});

describe('nameOrAbsent', () => {
  it('keeps a real name exactly as typed (a published name is locked untrimmed) and drops a blank one', () => {
    expect(nameOrAbsent('  Review  ')).toBe('  Review  ');
    expect(nameOrAbsent('Review ')).toBe('Review ');
    expect(nameOrAbsent('   ')).toBeUndefined();
    expect(nameOrAbsent('')).toBeUndefined();
    expect(nameOrAbsent(undefined)).toBeUndefined();
  });
});

describe('numbers are stored as numbers (never text)', () => {
  it('Fork maxConcurrency and branch priority', () => {
    const form = forkToForm(undefined, { branches: [{ id: 'b1', name: 'B' }], forkType: 'all' });
    form.maxConcurrency = '3';
    form.branches[0].priority = '2';
    const out = formToFork(form, undefined).properties;
    expect(out.maxConcurrency).toBe(3);
    expect(out.branches[0].priority).toBe(2);
    // blank = unlimited: the key is omitted, not "" and not 0 (the engine rejects 0)
    form.maxConcurrency = '';
    expect(formToFork(form, undefined).properties.maxConcurrency).toBeUndefined();
  });

  it('Join timeoutMinutes', () => {
    const form = joinToForm(undefined, { forkId: 'f' });
    form.timeoutMinutes = '15';
    expect(formToJoin(form, undefined).properties.timeoutMinutes).toBe(15);
    form.timeoutMinutes = '0';
    expect(formToJoin(form, undefined).properties.timeoutMinutes).toBe(0);
  });

  it('Approval quorum, majority and threshold values', () => {
    const base: ApprovalProperties = {
      memberSource: { type: 'inline', members: ['a', 'b', 'c'] },
      voteOptions: ['approve', 'reject', 'route_back'],
      decisionConditions: {},
      timeoutDuration: 'PT72H',
    };
    const form = approvalToForm(undefined, base);
    form.quorumType = 'Fixed';
    form.quorumValue = '2';
    form.majorityType = 'FixedCount';
    form.majorityValue = '3';
    const out = formToApproval(form, base).properties;
    expect(out.quorum).toEqual({ type: 'Fixed', value: 2 });
    expect(out.majority).toMatchObject({ type: 'FixedCount', value: 3 });
    expect(typeof out.quorum?.value).toBe('number');

    const threshold = approvalToForm(undefined, {
      ...base,
      memberSource: { type: 'threshold', valueExpression: 'v', thresholds: [] },
    });
    threshold.thresholds = [
      { committeeCode: 'A', maxValue: '1000' },
      { committeeCode: 'B', maxValue: '' },
    ];
    const t = formToApproval(threshold, base).properties.memberSource.thresholds;
    expect(t).toEqual([
      { committeeCode: 'A', maxValue: 1000 },
      { committeeCode: 'B', maxValue: null },
    ]);
  });

  it('workflow variables keep their JSON type', () => {
    const { variables, issues } = variablesFromRows([
      { name: 'count', type: 'number', text: '5' },
      { name: 'flag', type: 'boolean', text: 'true' },
      { name: 'ids', type: 'json', text: '[]' },
      { name: 'label', type: 'string', text: '5' },
      { name: '', type: 'string', text: '' }, // a row just added: ignored until it is filled in
    ]);
    expect(issues).toEqual([]);
    expect(variables).toEqual({ count: 5, flag: true, ids: [], label: '5' });
    expect(rowsFromVariables({ a: 0, b: null, c: false })).toEqual([
      { name: 'a', type: 'number', text: '0' },
      { name: 'b', type: 'json', text: 'null' },
      { name: 'c', type: 'boolean', text: 'false' },
    ]);
  });

  it('a value without a name, and the name __proto__, are not variables yet', () => {
    const { variables, issues } = variablesFromRows([
      { name: '', type: 'string', text: 'has a value but no name' },
      { name: '__proto__', type: 'string', text: 'x' },
      { name: 'ok', type: 'string', text: 'y' },
    ]);
    expect(issues).toEqual([
      { index: 0, kind: 'name' },
      { index: 1, kind: 'name' },
    ]);
    expect(variables).toEqual({ ok: 'y' });
  });

  it('variables flag duplicates and unreadable values instead of guessing', () => {
    const { issues } = variablesFromRows([
      { name: 'x', type: 'number', text: '1' },
      { name: 'x', type: 'number', text: '2' },
      { name: 'y', type: 'number', text: 'abc' },
      { name: 'z', type: 'json', text: '{' },
    ]);
    expect(issues).toEqual([
      { index: 1, kind: 'duplicate' },
      { index: 2, kind: 'invalid' },
      { index: 3, kind: 'invalid' },
    ]);
    expect(convertText('string', 'number', 'abc')).toBe('0');
    expect(convertText('number', 'string', '5')).toBe('5');
  });
});

describe('Approval mapper does not wipe what it does not edit', () => {
  const inline: ApprovalProperties = {
    activityName: 'Review',
    memberSource: { type: 'inline', members: ['alice', 'bob'] },
    quorum: { type: 'Fixed', value: 2 },
    majority: { type: 'Unanimous', targetVote: 'agree' },
    voteOptions: ['agree', 'reject', 'route_back'],
    voteMovements: { route_back: 'B' },
    decisionConditions: { agree: "review_decision == 'agree'" },
    timeoutDuration: 'PT24H',
  };

  it('editing an unrelated field keeps members, quorum, majority and targetVote', () => {
    const form = approvalToForm(undefined, inline);
    form.timeoutDuration = 'PT48H';
    const out = formToApproval(form, inline).properties;
    expect(out.memberSource).toEqual({ type: 'inline', members: ['alice', 'bob'] });
    expect(out.quorum).toEqual({ type: 'Fixed', value: 2 });
    expect(out.majority).toEqual({ type: 'Unanimous', targetVote: 'agree' });
    expect(out.voteOptions).toEqual(['agree', 'reject', 'route_back']);
    expect(out.timeoutDuration).toBe('PT48H');
  });

  it('committee code and Guid committeeId survive', () => {
    const committee: ApprovalProperties = {
      ...inline,
      memberSource: { type: 'committee', committeeCode: 'MAIN', committeeId: 'g-1' },
    };
    const form = approvalToForm(undefined, committee);
    form.activityName = 'Other';
    expect(formToApproval(form, committee).properties.memberSource).toEqual({
      type: 'committee',
      committeeCode: 'MAIN',
      committeeId: 'g-1',
    });
  });

  it('switching the source type drops only the other types keys', () => {
    const form = approvalToForm(undefined, inline);
    form.memberSourceType = 'committee';
    form.committeeCode = 'MAIN';
    const out = formToApproval(form, inline).properties;
    expect(out.memberSource).toEqual({ type: 'committee', committeeCode: 'MAIN' });
    // quorum/majority belong to the inline group; a committee brings its own and they are left alone
    expect(out.quorum).toEqual(inline.quorum);
  });

  it('writes the engine vocabulary, and reads the old count/percent words', () => {
    const legacy: ApprovalProperties = {
      ...inline,
      quorum: { type: 'percent', value: 50 },
      majority: { type: 'count', value: 2 },
    };
    const form = approvalToForm(undefined, legacy);
    expect([form.quorumType, form.majorityType]).toEqual(['Percentage', 'FixedCount']);
    const out = formToApproval(form, legacy).properties;
    expect(out.quorum?.type).toBe('Percentage');
    expect(out.majority?.type).toBe('FixedCount');
  });
});
