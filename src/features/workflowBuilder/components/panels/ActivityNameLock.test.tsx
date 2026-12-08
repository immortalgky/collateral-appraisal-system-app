import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, renderHook, fireEvent } from '@testing-library/react';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { ActivityNameLockHint, useActivityNameLock } from './ActivityNameLock';

// a t that interpolates, so a missing {name} shows up in the text
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, string>) =>
      key +
      (options
        ? `|${Object.entries(options)
            .map(([k, v]) => `${k}=${v}`)
            .join(',')}`
        : ''),
  }),
}));

const store = () => useWorkflowStore.getState();

beforeEach(() => {
  store().reset();
  store().setReadOnly(false);
  useWorkflowStore.setState({ lockedActivityNames: { 'task-1': 'Fixed' } });
});

describe('ActivityNameLockHint', () => {
  it('the restore button names the value it restores', () => {
    const lock = { lockedName: 'Fixed', readOnly: false, mismatch: true };
    const onRestore = vi.fn();
    const { getByRole } = render(<ActivityNameLockHint lock={lock} onRestore={onRestore} />);
    const button = getByRole('button');
    expect(button.textContent).toBe('forms.buttons.restoreActivityName|name=Fixed');
    fireEvent.click(button);
    expect(onRestore).toHaveBeenCalledWith('Fixed');
  });
});

describe('useActivityNameLock', () => {
  it('has no lock at all on an immutable (read-only) version', () => {
    store().setReadOnly(true);
    const { result } = renderHook(() => useActivityNameLock('task-1', 'Fixed'));
    expect(result.current).toEqual({ lockedName: undefined, readOnly: false, mismatch: false });
  });

  it('read-only only on a match; empty means the id', () => {
    expect(renderHook(() => useActivityNameLock('task-1', 'Fixed')).result.current.readOnly).toBe(
      true,
    );
    expect(renderHook(() => useActivityNameLock('task-1', 'Other')).result.current.mismatch).toBe(
      true,
    );
    useWorkflowStore.setState({ lockedActivityNames: { 'task-1': 'task-1' } });
    expect(renderHook(() => useActivityNameLock('task-1', '')).result.current.readOnly).toBe(true);
  });
});
