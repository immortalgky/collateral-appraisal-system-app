import { describe, it, expect } from 'vitest';
import { bodyErrorMessage, mergeServerIssues, toSaveValidationFailure } from './saveFailure';

describe('toSaveValidationFailure', () => {
  it('maps a 422 body to its issues', () => {
    expect(
      toSaveValidationFailure(422, {
        isSuccess: false,
        errorMessage: 'Workflow schema validation failed',
        validationErrors: [
          { code: 'MISSING_END', message: 'Workflow has no End activity' },
          { code: 'DANGLING', message: 'Transition t1 points nowhere', transitionId: 't1' },
        ],
      }),
    ).toEqual({
      errorMessage: 'Workflow schema validation failed',
      validationErrors: [
        { code: 'MISSING_END', message: 'Workflow has no End activity' },
        { code: 'DANGLING', message: 'Transition t1 points nowhere', transitionId: 't1' },
      ],
    });
  });

  it('tolerates a malformed 422 body', () => {
    expect(toSaveValidationFailure(422, undefined)).toEqual({
      errorMessage: null,
      validationErrors: [],
    });
    expect(toSaveValidationFailure(422, { validationErrors: ['string', null, { x: 1 }] })).toEqual({
      errorMessage: null,
      validationErrors: [],
    });
  });

  it('ignores every other status', () => {
    expect(toSaveValidationFailure(400, { errorMessage: 'Version not found' })).toBeNull();
    expect(toSaveValidationFailure(409, { isConcurrencyConflict: true })).toBeNull();
    expect(toSaveValidationFailure(undefined, {})).toBeNull();
  });
});

describe('bodyErrorMessage', () => {
  it('reads errorMessage or error from an axios-like failure', () => {
    expect(bodyErrorMessage({ response: { data: { errorMessage: 'Version not found' } } })).toBe(
      'Version not found',
    );
    expect(
      bodyErrorMessage({ response: { data: { error: 'Only Draft versions can be deleted' } } }),
    ).toBe('Only Draft versions can be deleted');
    expect(
      bodyErrorMessage({
        response: { data: { title: 'Conflict', detail: 'Target version is not Published' } },
      }),
    ).toBe('Target version is not Published');
    expect(bodyErrorMessage(new Error('x'))).toBeNull();
  });
});

describe('mergeServerIssues', () => {
  const client = { code: 'NO_END', message: 'Workflow has no End activity' };
  const server = {
    code: 'SwitchExpression',
    message: 'Expression is empty',
    activityId: 'switch-1',
  };

  it('appends server issues after the client errors', () => {
    expect(mergeServerIssues([client], [server])).toEqual([client, server]);
  });

  it('drops exact repeats, including repeats inside the server list', () => {
    expect(mergeServerIssues([client], [{ ...client }, server, { ...server }])).toEqual([
      client,
      server,
    ]);
  });

  it('returns the client list itself when there is nothing to add', () => {
    const errors = [client];
    expect(mergeServerIssues(errors, [])).toBe(errors);
    expect(mergeServerIssues(errors, [client])).toBe(errors);
  });
});
