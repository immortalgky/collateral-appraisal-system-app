import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { render, screen, waitFor } from '@/test/test-utils';
import { PageReadOnlyContext } from '@/shared/contexts/PageReadOnlyContext';
import { ReportIntroTab } from './ReportIntroTab';

const api = vi.hoisted(() => ({
  summary: null as unknown,
  suggestion: undefined as unknown,
  introArgs: [] as (string | undefined)[],
  // Calls the mutation's onSuccess at once, as a save that went through.
  mutate: vi.fn((_vars: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.()),
}));
// The leave dialog needs a data router (useBlocker); this stands in for it and shows whether the
// guard is armed (`when`).
vi.mock('@shared/components/UnsavedChangesDialog', () => ({
  default: ({ blocker }: { blocker: { when: boolean } }) =>
    blocker.when ? <div>leave-guard</div> : null,
}));
vi.mock('@/features/appraisal/context/AppraisalContext', () => ({ useAppraisalId: () => 'a1' }));
vi.mock('@features/appraisal/api', () => ({
  useGetReportIntro: () => ({ data: api.summary, isLoading: false, isSuccess: true }),
  useGetReportIntroSuggested: (id?: string) => {
    api.introArgs.push(id);
    return { data: id ? api.suggestion : undefined };
  },
  useSaveReportIntro: () => ({ mutate: api.mutate, isPending: false }),
}));

const TEMPLATE = { assignment: 'tpl-1.1\nline2', valuationPurpose: 'tpl-1.2' };
const boxes = () => screen.getAllByRole('textbox') as HTMLTextAreaElement[];
const tab = (readOnly = false) => (
  <PageReadOnlyContext.Provider value={readOnly}>
    <ReportIntroTab />
  </PageReadOnlyContext.Provider>
);
const renderTab = (readOnly = false) => render(tab(readOnly));

describe('ReportIntroTab template', () => {
  beforeEach(() => {
    api.summary = null;
    api.suggestion = TEMPLATE;
    api.introArgs = [];
    api.mutate.mockClear();
  });

  it('prefills never-saved 1.1 and 1.2 only, leaving 1.4 empty', async () => {
    renderTab();
    await waitFor(() => expect(boxes()[0].value).toBe('tpl-1.1\nline2'));
    expect(boxes()[1].value).toBe('tpl-1.2');
    expect(boxes()[2].value).toBe('');
  });

  it('never overwrites a saved value, including an empty string', async () => {
    api.summary = { assignment: 'mine', valuationPurpose: '', propertyCharacteristics: null };
    renderTab();
    await waitFor(() => expect(boxes()[0].value).toBe('mine'));
    expect(boxes()[1].value).toBe('');
  });

  it('does not prefill or offer reset when read-only', async () => {
    renderTab(true);
    // Read-only draws values as text, so wait for the title, then check no textarea holds the template.
    await screen.findByText(/^(Purpose|วัตถุประสงค์)$/);
    const areas = screen.queryAllByRole('textbox') as HTMLTextAreaElement[];
    expect(api.introArgs.length).toBeGreaterThan(0);
    expect(api.introArgs.every(id => id === undefined)).toBe(true); // query disabled
    expect(areas).toHaveLength(0);
    expect(document.body.textContent).not.toContain('tpl-');
    expect(screen.queryByText(/Reset to template|ใช้ข้อความตั้งต้น/)).toBeNull();
  });

  it('a suggestion that arrives after the user typed does not overwrite the text', async () => {
    api.suggestion = undefined;
    const { user, rerender } = renderTab();
    await waitFor(() => expect(boxes()).toHaveLength(3));
    await user.type(boxes()[0], 'typed');
    api.suggestion = TEMPLATE;
    rerender(tab());
    await waitFor(() => expect(boxes()[1].value).toBe('tpl-1.2'));
    expect(boxes()[0].value).toBe('typed');
  });

  it('a refetch with changed content re-applies the template to still-null fields', async () => {
    const { user, rerender } = renderTab();
    await waitFor(() => expect(boxes()[0].value).toBe('tpl-1.1\nline2'));
    await user.clear(boxes()[0]);
    await user.type(boxes()[0], 'typed');
    expect(boxes()[0].value).toBe('typed');
    api.summary = {
      assignment: null,
      valuationPurpose: null,
      propertyCharacteristics: null,
      updatedAt: 'later',
    };
    rerender(tab());
    await waitFor(() => expect(boxes()[0].value).toBe('tpl-1.1\nline2'));
    expect(boxes()[1].value).toBe('tpl-1.2');
  });

  it('reset restores the template after the user edits', async () => {
    const { user } = renderTab();
    await waitFor(() => expect(boxes()[1].value).toBe('tpl-1.2'));
    await user.clear(boxes()[1]);
    expect(boxes()[1].value).toBe('');
    await user.click(screen.getAllByText(/Reset to template|ใช้ข้อความตั้งต้น/)[1]);
    await waitFor(() => expect(boxes()[1].value).toBe('tpl-1.2'));
  });
});

describe('ReportIntroTab unsaved state', () => {
  const UNSAVED = /Unsaved changes|ยังไม่บันทึก/;
  const save = (user: { click: (e: HTMLElement) => Promise<void> }) =>
    user.click(screen.getByRole('button', { name: /^(Save|บันทึก)$/ }));

  beforeEach(() => {
    api.summary = null;
    api.suggestion = TEMPLATE;
    api.introArgs = [];
    api.mutate.mockClear();
  });

  it('shows once the template is pre-filled, and the leave guard is armed', async () => {
    renderTab();
    await waitFor(() => expect(boxes()[0].value).toBe('tpl-1.1\nline2'));
    expect(await screen.findByText(UNSAVED)).toBeVisible();
    expect(screen.getByText('leave-guard')).toBeInTheDocument();
  });

  it('goes off after a successful save, and does not come back', async () => {
    const { user } = renderTab();
    await screen.findByText(UNSAVED);
    await save(user);
    expect(api.mutate).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByText(UNSAVED)).toBeNull());
    expect(screen.queryByText('leave-guard')).toBeNull();
    expect(boxes()[0].value).toBe('tpl-1.1\nline2');
    // A later edit turns it on again.
    await user.type(boxes()[2], 'x');
    expect(await screen.findByText(UNSAVED)).toBeInTheDocument();
  });

  it('is not shown on a pristine saved form', async () => {
    api.summary = { assignment: 'a', valuationPurpose: 'b', propertyCharacteristics: 'c' };
    renderTab();
    await waitFor(() => expect(boxes()[0].value).toBe('a'));
    expect(screen.queryByText(UNSAVED)).toBeNull();
    expect(screen.queryByText('leave-guard')).toBeNull();
  });

  it('turns on with any edit of a saved form', async () => {
    api.summary = { assignment: 'a', valuationPurpose: 'b', propertyCharacteristics: null };
    const { user } = renderTab();
    await waitFor(() => expect(boxes()[0].value).toBe('a'));
    await user.type(boxes()[2], 'x');
    expect(await screen.findByText(UNSAVED)).toBeInTheDocument();
  });

  it('is not shown, and no guard, when read-only', async () => {
    renderTab(true);
    await screen.findByText(/^(Purpose|วัตถุประสงค์)$/);
    expect(screen.queryByText(UNSAVED)).toBeNull();
    expect(screen.queryByText('leave-guard')).toBeNull();
  });
});
