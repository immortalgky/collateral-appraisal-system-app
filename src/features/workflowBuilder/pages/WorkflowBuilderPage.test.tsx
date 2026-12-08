import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useWorkflowStore } from '../hooks/useWorkflowStore';
import WorkflowBuilderPage from './WorkflowBuilderPage';

const validate = vi.fn();
const saveDraft = vi.fn().mockResolvedValue({ updatedOn: '2026-02-02' });
const act0 = (id: string, type: string) => ({
  id,
  name: id,
  type,
  description: '',
  properties: {},
  position: { x: 0, y: 0 },
  requiredRoles: [],
  isStartActivity: type === 'StartActivity',
  isEndActivity: type === 'EndActivity',
});
const jsonSchema = JSON.stringify({
  id: 'w',
  name: 'W',
  description: '',
  category: '',
  activities: [act0('start', 'StartActivity'), act0('end', 'EndActivity')],
  transitions: [
    { id: 't', from: 'start', to: 'end', condition: null, properties: {}, type: 'Normal' },
  ],
});

vi.mock('../api', () => ({
  useGetLatestVersion: () => ({
    data: { id: 'v1', version: 1, status: 'Draft', jsonSchema, updatedOn: '2026-01-01' },
    refetch: vi.fn(),
    isLoading: false,
    isError: false,
  }),
  useGetVersion: () => ({ data: undefined }),
  useCreateDefinition: () => ({ isPending: false, mutate: vi.fn(), mutateAsync: vi.fn() }),
  useSaveDraftSchema: () => ({ isPending: false, mutate: vi.fn(), mutateAsync: saveDraft }),
  useCreateDraft: () => ({ isPending: false, mutate: vi.fn(), mutateAsync: vi.fn() }),
  useValidateWorkflow: () => ({ isPending: false, mutate: validate }),
  isDraftConflictError: () => false,
  isSaveValidationError: () => false,
}));
vi.mock('../components/canvas/WorkflowCanvas', () => ({ WorkflowCanvas: () => null }));
vi.mock('../components/palette/ActivityPalette', () => ({ ActivityPalette: () => null }));
vi.mock('../components/panels/PropertyPanel', () => ({ PropertyPanel: () => null }));
vi.mock('../components/publish/PublishPreviewModal', () => ({ PublishPreviewModal: () => null }));
vi.mock('../components/problems/ProblemsStrip', () => ({ ProblemsStrip: () => null }));
vi.mock('../components/toolbar/WorkflowToolbar', () => ({
  WorkflowToolbar: ({
    onPublish,
    onSaveDraft,
  }: {
    onPublish: () => void;
    onSaveDraft: () => void;
  }) => (
    <>
      <button onClick={onPublish}>publish</button>
      <button onClick={onSaveDraft}>save</button>
    </>
  ),
}));

beforeEach(() => {
  validate.mockClear();
  saveDraft.mockClear();
  vi.spyOn(toast, 'error').mockImplementation(() => '');
  useWorkflowStore.getState().reset();
});

const mount = () => {
  const router = createMemoryRouter(
    [{ path: '/builder/:workflowId', element: <WorkflowBuilderPage /> }],
    {
      initialEntries: ['/builder/w'],
    },
  );
  return render(<RouterProvider router={router} />);
};

describe('WorkflowBuilderPage publish', () => {
  it('a clean document publishes through validation', () => {
    mount();
    expect(useWorkflowStore.getState().isDirty).toBe(false);
    fireEvent.click(screen.getByText('publish'));
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it('a stale draft blocks Publish even when nothing is unsaved', () => {
    mount();
    act(() =>
      useWorkflowStore
        .getState()
        .setDraftConflict({ errorMessage: null, currentUpdatedOn: null, updatedBy: 'x' }),
    );
    expect(useWorkflowStore.getState().isDirty).toBe(false);
    fireEvent.click(screen.getByText('publish'));
    expect(validate).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('concurrency.saveBlocked');
  });
});

describe('WorkflowBuilderPage save with variable rows', () => {
  it('is blocked while a variable row is not valid, and goes through once it is', async () => {
    mount();
    const rows = [{ name: 'n', type: 'number' as const, text: '5x' }];
    act(() => useWorkflowStore.getState().setVariableRows(rows));
    expect(useWorkflowStore.getState().isDirty).toBe(true);
    fireEvent.click(screen.getByText('save'));
    expect(saveDraft).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('variables.saveBlocked');

    act(() => useWorkflowStore.getState().setVariableRows([{ ...rows[0], text: '5' }]));
    fireEvent.click(screen.getByText('save'));
    expect(saveDraft).toHaveBeenCalledTimes(1);
    expect(saveDraft.mock.calls[0][0].workflowSchema.variables).toEqual({ n: 5 });
  });
});

describe('WorkflowBuilderPage refused saves', () => {
  const bad = [{ name: 'n', type: 'number' as const, text: '5x' }];

  it('a refused Save keeps the server issues it was showing', () => {
    mount();
    fireEvent.click(screen.getByText('publish'));
    const issue = { code: 'ForkWithoutJoin', message: 'from the server', activityId: 'start' };
    act(() => validate.mock.calls[0][1].onSuccess({ isValid: false, errors: [issue] }));
    expect(useWorkflowStore.getState().problems.errors).toContainEqual(issue);

    act(() => useWorkflowStore.getState().setVariableRows(bad));
    fireEvent.click(screen.getByText('save'));
    const codes = useWorkflowStore.getState().problems.errors.map(e => e.code);
    expect(codes).toContain('VARIABLES_INVALID');
    expect(codes).toContain('ForkWithoutJoin');
  });

  it('rows typed while Publish is saving stop the next save round and are not marked clean', async () => {
    mount();
    act(() => useWorkflowStore.getState().updateMeta({ name: 'Renamed' }));
    saveDraft.mockImplementationOnce(async () => {
      useWorkflowStore.getState().setVariableRows(bad); // typed during the request
      return { updatedOn: '2026-03-03' };
    });
    await act(async () => {
      fireEvent.click(screen.getByText('publish'));
    });
    expect(saveDraft).toHaveBeenCalledTimes(1);
    expect(validate).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('variables.saveBlocked');
    expect(useWorkflowStore.getState().isDirty).toBe(true);
  });
});

describe('WorkflowBuilderPage server issues kept on screen', () => {
  const bad = [{ name: 'n', type: 'number' as const, text: '5x' }];
  const serverIssue = { code: 'ForkWithoutJoin', message: 'from the server', activityId: 'start' };
  const showServerIssue = () => {
    fireEvent.click(screen.getByText('publish'));
    act(() => validate.mock.calls.at(-1)![1].onSuccess({ isValid: false, errors: [serverIssue] }));
  };
  const codes = () => useWorkflowStore.getState().problems.errors.map(e => e.code);

  it('a Publish refused by the client lint keeps them, and a later Publish is not blocked by them', async () => {
    mount();
    showServerIssue();
    act(() => useWorkflowStore.getState().setVariableRows(bad));
    fireEvent.click(screen.getByText('publish'));
    expect(validate).toHaveBeenCalledTimes(1); // refused: nothing new went out
    expect(codes()).toEqual(expect.arrayContaining(['VARIABLES_INVALID', 'ForkWithoutJoin']));

    act(() => useWorkflowStore.getState().setVariableRows([{ ...bad[0], text: '5' }]));
    await act(async () => {
      fireEvent.click(screen.getByText('publish')); // saves the edited document first
    });
    expect(validate).toHaveBeenCalledTimes(2); // the kept server issue did not block it
  });

  it('a refused Save drops server issues about a document that has since changed', () => {
    mount();
    showServerIssue();
    act(() => useWorkflowStore.getState().updateMeta({ name: 'Edited after the server spoke' }));
    act(() => useWorkflowStore.getState().setVariableRows(bad));
    fireEvent.click(screen.getByText('save'));
    expect(codes()).toContain('VARIABLES_INVALID');
    expect(codes()).not.toContain('ForkWithoutJoin');
  });
});
