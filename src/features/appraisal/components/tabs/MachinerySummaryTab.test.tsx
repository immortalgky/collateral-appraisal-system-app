import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { render, screen, waitFor } from '@/test/test-utils';
import { PageReadOnlyContext } from '@/shared/contexts/PageReadOnlyContext';
import { buildMarketDemandText } from '../../utils/machineryMarketDemandText';
import { MachinerySummaryTab } from './MachinerySummaryTab';

const api = vi.hoisted(() => ({ summary: null as unknown, mutate: vi.fn() }));
vi.mock('@/features/appraisal/context/AppraisalContext', () => ({ useAppraisalId: () => 'a1' }));
vi.mock('@features/appraisal/api', () => ({
  useGetMachinerySummary: () => ({ data: api.summary, isLoading: false, isError: false }),
  useGetMachinerySummarySuggestedCounts: () => ({ data: undefined }),
  useSaveMachinerySummary: () => ({ mutate: api.mutate, isPending: false }),
}));

const LABEL = /^(Market Demand|ความต้องการของตลาด)$/;
const RESET = /Reset to template|ใช้ข้อความตั้งต้น/;
const saved = (over: Record<string, unknown> = {}) => ({
  marketDemandAvailable: true,
  inIndustrial: 'ยานยนต์',
  marketDemandLevel: '01',
  marketDemandLevelOther: null,
  marketDemand: null,
  // Required by the legal section, so a valid record can be submitted.
  latitude: 13.7,
  longitude: 100.5,
  ...over,
});
const box = () => screen.getByLabelText(LABEL) as HTMLTextAreaElement;
const text = (level: string | null, industry = 'ยานยนต์') =>
  buildMarketDemandText(industry, level, null);
const renderTab = (readOnly = false) =>
  render(
    <PageReadOnlyContext.Provider value={readOnly}>
      <MachinerySummaryTab />
    </PageReadOnlyContext.Provider>,
  );
const pickLevel = (user: ReturnType<typeof renderTab>['user'], name: RegExp) =>
  user.click(screen.getByRole('radio', { name }));

describe('MachinerySummaryTab market-demand text', () => {
  beforeEach(() => {
    api.summary = saved();
    api.mutate.mockClear();
  });

  it('fills an empty box when the answer is Yes', async () => {
    renderTab();
    await waitFor(() => expect(box().value).toBe(text('01')));
  });

  it('regenerates untouched text when the level changes', async () => {
    const { user } = renderTab();
    await waitFor(() => expect(box().value).toBe(text('01')));
    await pickLevel(user, /ต่ำ|Low/);
    await waitFor(() => expect(box().value).toBe(text('03')));
  });

  it('keeps edited text when the level changes', async () => {
    const { user } = renderTab();
    await waitFor(() => expect(box().value).toBe(text('01')));
    await user.type(box(), ' edited');
    const edited = box().value;
    await pickLevel(user, /ต่ำ|Low/);
    await waitFor(() => expect(screen.getByRole('radio', { name: /ต่ำ|Low/ })).toBeChecked());
    expect(box().value).toBe(edited);
  });

  it('does not bring text back once the appraiser has cleared the box', async () => {
    const { user } = renderTab();
    await waitFor(() => expect(box().value).toBe(text('01')));
    await user.clear(box());
    await pickLevel(user, /ต่ำ|Low/);
    await waitFor(() => expect(screen.getByRole('radio', { name: /ต่ำ|Low/ })).toBeChecked());
    expect(box().value).toBe('');
  });

  it('never overwrites a saved text on load', async () => {
    api.summary = saved({ marketDemand: 'มีความต้องการสูง' });
    const { user } = renderTab();
    await waitFor(() => expect(box().value).toBe('มีความต้องการสูง'));
    await pickLevel(user, /ต่ำ|Low/);
    await waitFor(() => expect(screen.getByRole('radio', { name: /ต่ำ|Low/ })).toBeChecked());
    expect(box().value).toBe('มีความต้องการสูง');
  });

  it('reset restores the template over edited text', async () => {
    const { user } = renderTab();
    await waitFor(() => expect(box().value).toBe(text('01')));
    await user.type(box(), ' edited');
    await user.click(screen.getByRole('button', { name: RESET }));
    expect(box().value).toBe(text('01'));
  });

  it("puts the template button on the market-demand field's own label row, once", async () => {
    renderTab();
    await waitFor(() => expect(box().value).toBe(text('01')));
    const buttons = screen.getAllByRole('button', { name: RESET });
    expect(buttons).toHaveLength(1);
    const field = box().closest('[data-field="marketDemand"]')!;
    expect(field).toContainElement(buttons[0]);
    // On the label row: before the box, after the label.
    expect(
      buttons[0].compareDocumentPosition(box()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('does not refill a saved empty text on load (only a never-saved null is filled)', async () => {
    api.summary = saved({ marketDemand: '' });
    renderTab();
    await screen.findByLabelText(LABEL);
    await screen.findByRole('button', { name: RESET });
    // Give the fill effect every chance to run.
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(box().value).toBe('');
  });

  it('a brand-new summary (never saved) gets the template when Yes is picked', async () => {
    api.summary = null;
    const { user } = renderTab();
    await screen.findByLabelText(LABEL);
    expect(box().value).toBe('');
    await user.click(screen.getByRole('radio', { name: /^(Yes|ใช่)/ }));
    await waitFor(() => expect(box().value).toBe(buildMarketDemandText(null, null, null)));
    expect(box().value).not.toBe('');
  });

  it('a saved record with a null text and no answer gets it too, once Yes is picked', async () => {
    api.summary = saved({
      marketDemandAvailable: null,
      marketDemandLevel: null,
      marketDemand: null,
    });
    const { user } = renderTab();
    await screen.findByLabelText(LABEL);
    await user.click(screen.getByRole('radio', { name: /^(Yes|ใช่)/ }));
    await waitFor(() => expect(box().value).not.toBe(''));
  });

  it('a record that lands as Yes with a saved empty text, then goes No and Yes, is filled by the flip', async () => {
    api.summary = saved({ marketDemand: '' });
    const { user } = renderTab();
    await screen.findByLabelText(LABEL);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(box().value).toBe('');
    await user.click(screen.getByRole('radio', { name: /^(No|ไม่)/ }));
    await user.click(screen.getByRole('radio', { name: /^(Yes|ใช่)/ }));
    await waitFor(() => expect(box().value).not.toBe(''));
  });

  it('fills an empty box when the answer is flipped from No to Yes in the visit', async () => {
    api.summary = saved({
      marketDemandAvailable: false,
      marketDemandLevel: null,
      marketDemand: '',
    });
    const { user } = renderTab();
    await screen.findByLabelText(LABEL);
    expect(box().value).toBe('');
    await user.click(screen.getByRole('radio', { name: /^(Yes|ใช่)/ }));
    await pickLevel(user, /สูง|High/);
    await waitFor(() => expect(box().value).toBe(text('01')));
  });

  it('offers no reset and no fill when the answer is not Yes', async () => {
    api.summary = saved({ marketDemandAvailable: false, marketDemandLevel: null });
    renderTab();
    await screen.findByLabelText(LABEL);
    expect(box().value).toBe('');
    expect(screen.queryByRole('button', { name: RESET })).toBeNull();
  });

  it('does not fill or offer reset when read-only', async () => {
    renderTab(true);
    await waitFor(() => expect(document.body.textContent).toContain('ยานยนต์'));
    expect(document.body.textContent).not.toContain('เครื่องจักรใช้ในอุตสาหกรรม');
    expect(screen.queryByRole('button', { name: RESET })).toBeNull();
  });

  it('answering No clears the hidden level and its other text in the saved payload', async () => {
    api.summary = saved({ marketDemandLevel: '99', marketDemandLevelOther: 'พอใช้' });
    const { user } = renderTab();
    await waitFor(() => expect(box().value).toContain('ระดับพอใช้'));
    // The typed text lives inside the chosen chip, not in a separate field.
    expect(screen.getByLabelText(/: พอใช้/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^(No|ไม่)/ }));
    await waitFor(() => expect(screen.queryByRole('radio', { name: /สูง|High/ })).toBeNull());
    await user.click(screen.getByRole('button', { name: /Save Draft|บันทึกฉบับร่าง/ }));
    expect(api.mutate.mock.calls[0][0]).toMatchObject({
      marketDemandAvailable: false,
      marketDemandLevel: '',
      marketDemandLevelOther: '',
      marketDemand: '',
    });
  });

  it('hands back edited text after the answer is flipped to No and back to Yes', async () => {
    const { user } = renderTab();
    await waitFor(() => expect(box().value).toBe(text('01')));
    await user.type(box(), ' edited');
    const edited = box().value;
    await user.click(screen.getByRole('radio', { name: /^(No|ไม่)/ }));
    await waitFor(() => expect(box().value).toBe(''));
    await user.click(screen.getByRole('radio', { name: /^(Yes|ใช่)/ }));
    await waitFor(() => expect(box().value).toBe(edited));
  });

  const submit = (user: ReturnType<typeof renderTab>['user']) =>
    user.click(screen.getByRole('button', { name: /^(Save|บันทึก)$/ }));

  it('submits a typed other text', async () => {
    api.summary = saved({ marketDemandLevel: '99', marketDemandLevelOther: 'พอใช้' });
    const { user } = renderTab();
    await waitFor(() => expect(box().value).toContain('ระดับพอใช้'));
    await submit(user);
    await waitFor(() => expect(api.mutate).toHaveBeenCalled());
    expect(api.mutate.mock.calls[0][0]).toMatchObject({ marketDemandLevelOther: 'พอใช้' });
  });

  it('rejects a whitespace-only other text on submit', async () => {
    api.summary = saved({ marketDemandLevel: '99', marketDemandLevelOther: '   ' });
    const { user } = renderTab();
    await waitFor(() => expect(box().value).not.toBe(''));
    await submit(user);
    // handleSubmit is async: wait for the field to show its error, then check nothing was saved.
    await waitFor(() =>
      expect(
        document.querySelector('[data-field="marketDemandLevelOther"] [aria-invalid="true"]'),
      ).not.toBeNull(),
    );
    expect(api.mutate).not.toHaveBeenCalled();
  });

  it('still fills an empty Yes box once a page that loaded read-only becomes editable', async () => {
    const view = (readOnly: boolean) => (
      <PageReadOnlyContext.Provider value={readOnly}>
        <MachinerySummaryTab />
      </PageReadOnlyContext.Provider>
    );
    const { rerender } = render(view(true));
    await waitFor(() => expect(document.body.textContent).toContain('ยานยนต์'));
    rerender(view(false));
    await waitFor(() => expect(box().value).toBe(text('01')));
  });
});
