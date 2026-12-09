import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { SwitchForm } from './SwitchForm';

const store = () => useWorkflowStore.getState();

describe('SwitchForm case operator', () => {
  beforeEach(() => {
    store().reset();
    store().setReadOnly(false);
    store().addActivity('SwitchActivity', { x: 0, y: 0 });
    store().updateActivityData('switch-1', {
      properties: { expression: 'amount', cases: ['= 100', 'High'] } as never,
    });
  });

  it('shows the message under the offending case only, without changing the stored case', async () => {
    render(<SwitchForm nodeId="switch-1" />);
    expect(await screen.findAllByText(/validation\.switchCaseOperator/)).toHaveLength(1);
    expect(
      (store().nodes.find(n => n.id === 'switch-1')!.data.properties as { cases: string[] }).cases,
    ).toEqual(['= 100', 'High']);
  });
});
