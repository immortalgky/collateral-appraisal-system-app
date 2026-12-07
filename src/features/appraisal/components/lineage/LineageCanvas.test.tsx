import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { fireEvent, render, screen, within } from '@/test/test-utils';
import type { AppraisalLineage } from '../../api/appraisal';
import LineageCanvas from './LineageCanvas';

// The nodes of a small lineage: a Legacy Book, r > a > b (selected) and a cancelled b2, and a withheld value.
const lineage: AppraisalLineage = {
  selectedAppraisalId: 'b',
  truncated: false,
  nodes: [
    {
      appraisalId: null,
      isLegacyBook: true,
      valueWithheld: false,
      appraisalDate: '2016-09-07T00:00:00',
    },
    {
      appraisalId: 'r',
      parentId: null,
      appraisalNumber: '64000123',
      status: 'Completed',
      appraisalDate: '2021-03-15T00:00:00',
      completedAt: '2021-04-02T00:00:00',
      appraisalValue: 8500000,
      valueWithheld: false,
      isLegacyBook: false,
    },
    {
      appraisalId: 'a',
      parentId: 'r',
      appraisalNumber: '66000877',
      status: 'Completed',
      appraisalDate: '2023-04-02T00:00:00',
      appraisalValue: 9100000,
      valueWithheld: false,
      isLegacyBook: false,
    },
    {
      appraisalId: 'b',
      parentId: 'a',
      appraisalNumber: '69000412',
      status: 'InProgress',
      appraisalDate: '2026-11-18T00:00:00',
      valueWithheld: true,
      isLegacyBook: false,
    },
    {
      appraisalId: 'b2',
      parentId: 'a',
      appraisalNumber: '69000398',
      status: 'Cancelled',
      cancelReason: 'Customer withdrew',
      appraisalDate: '2026-10-30T00:00:00',
      valueWithheld: false,
      isLegacyBook: false,
    },
  ],
};

vi.mock('../../api/appraisal', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/appraisal')>()),
  useGetAppraisalLineage: () => ({ data: lineage, isLoading: false, isError: false }),
}));

describe('LineageCanvas', () => {
  beforeEach(() => vi.clearAllMocks());

  const open = () => {
    const onOpenActivity = vi.fn();
    render(<LineageCanvas appraisalId="b" onOpenActivity={onOpenActivity} />);
    return onOpenActivity;
  };

  it('starts on the selected appraisal: path crumbs, its details, no open button', () => {
    open();
    const crumbs = screen.getByRole('navigation');
    expect(
      within(crumbs)
        .getAllByRole('button')
        .map(b => b.textContent),
    ).toEqual(['AS400', '64000123', '66000877', expect.stringContaining('69000412')]);
    const panel = screen.getByRole('complementary');
    expect(within(panel).getAllByText('69000412').length).toBeGreaterThan(0);
    expect(
      within(panel).queryByRole('button', { name: /open tracking|เปิดการติดตาม/i }),
    ).toBeNull();
  });

  it('shows the table, filters it by the search, and a row picks the node for the panel', () => {
    open();
    fireEvent.click(screen.getByRole('tab', { name: /table|ตาราง/i }));
    expect(screen.getAllByRole('row')).toHaveLength(1 + 5);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: '398' } });
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(1 + 1);

    fireEvent.click(rows[1]);
    const panel = screen.getByRole('complementary');
    expect(within(panel).getAllByText('69000398').length).toBeGreaterThan(0);
    expect(within(panel).getByText(/Customer withdrew/)).toBeTruthy();
  });

  it('opens the tracking of another node, never of the selected one', () => {
    const onOpenActivity = open();
    fireEvent.click(screen.getByRole('tab', { name: /table|ตาราง/i }));
    fireEvent.click(within(screen.getByRole('table')).getByText('66000877'));
    fireEvent.click(
      within(screen.getByRole('complementary')).getByRole('button', {
        name: /open tracking|เปิดการติดตาม/i,
      }),
    );
    expect(onOpenActivity).toHaveBeenCalledWith('a');
  });

  it('sorts the table by appraisal date, newest first, naming the parent', () => {
    open();
    fireEvent.click(screen.getByRole('tab', { name: /table|ตาราง/i }));
    fireEvent.click(screen.getByRole('radio', { name: /newest|ใหม่สุด/i }));
    const first = screen.getAllByRole('row')[1];
    expect(within(first).getByText('69000412')).toBeTruthy();
    expect(first).toHaveTextContent('66000877');
  });
});
