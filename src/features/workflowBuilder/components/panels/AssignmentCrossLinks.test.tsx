import { describe, it, expect, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AssignmentCrossLinks } from './AssignmentCrossLinks';

let rows: { workflowDefinitionId: string | null; isActive?: boolean }[] = [];

vi.mock('@shared/hooks/useHasPermission', () => ({ useHasPermission: () => true }));
vi.mock('@features/workflowAssignmentConfig/api/taskAssignmentConfig', () => ({
  useListTaskAssignmentConfigs: () => ({ data: rows.map(r => ({ isActive: true, ...r })) }),
}));

const badge = (workflowId: string) => {
  cleanup();
  return render(
    <MemoryRouter initialEntries={[`/workflow-builder/${workflowId}`]}>
      <Routes>
        <Route
          path="/workflow-builder/:workflowId"
          element={
            <AssignmentCrossLinks activityId="t" initial={['pool']} revisit={['previous_owner']} />
          }
        />
      </Routes>
    </MemoryRouter>,
  ).queryByText('crossLinks.overrideBadge');
};

describe('AssignmentCrossLinks override badge', () => {
  it('ignores an override scoped to another workflow definition', () => {
    rows = [{ workflowDefinitionId: 'OTHER-DEF' }];
    expect(badge('this-def')).toBeNull();
  });

  it('counts an override for this definition (any casing) or for every workflow', () => {
    rows = [{ workflowDefinitionId: 'THIS-DEF' }];
    expect(badge('this-def')).not.toBeNull();
    rows = [{ workflowDefinitionId: null }];
    expect(badge('this-def')).not.toBeNull();
  });

  it('a disabled override does not count', () => {
    rows = [{ workflowDefinitionId: null, isActive: false }];
    expect(badge('this-def')).toBeNull();
  });
});

describe('AssignmentCrossLinks workflow JSON', () => {
  const show = (initial: string[], revisit: string[]) => {
    cleanup();
    return render(
      <MemoryRouter initialEntries={['/workflow-builder/w']}>
        <Routes>
          <Route
            path="/workflow-builder/:workflowId"
            element={<AssignmentCrossLinks activityId="t" initial={initial} revisit={revisit} />}
          />
        </Routes>
      </MemoryRouter>,
    );
  };

  it('shows the first-assignment order and the routed-back order as two rows', () => {
    rows = [];
    const { getByText } = show(['round_robin', 'workload_based'], ['previous_owner', 'pool']);
    expect(getByText('round_robin → workload_based')).toBeTruthy();
    expect(getByText('previous_owner → pool')).toBeTruthy();
    expect(getByText('crossLinks.firstAssignment')).toBeTruthy();
    expect(getByText('crossLinks.routedBack')).toBeTruthy();
  });

  it('shows a dash for an empty list', () => {
    rows = [];
    const { getAllByText } = show([], ['pool']);
    expect(getAllByText('—')).toHaveLength(1);
  });
});
