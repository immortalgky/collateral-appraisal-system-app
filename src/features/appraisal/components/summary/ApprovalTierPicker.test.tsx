import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/test/test-utils';
import ApprovalTierPicker from './ApprovalTierPicker';

/** The appraisal namespace is loaded in English here, so texts are asserted as English. */

const renderPicker = (over: Partial<Parameters<typeof ApprovalTierPicker>[0]> = {}) => {
  const props = {
    criterion: { appraisalValue: 15_250_000, criterionTier: 2 as const },
    tier: 2 as const,
    onTierChange: vi.fn(),
    reason: '',
    onReasonChange: vi.fn(),
    ...over,
  };
  return { props, ...render(<ApprovalTierPicker {...props} />) };
};

const card = (n: number) => screen.getAllByRole('radio')[n - 1];

describe('ApprovalTierPicker', () => {
  it('disables the cards below the criterion and selects the criterion', () => {
    renderPicker();
    expect(card(1)).toBeDisabled();
    expect(card(2)).toBeEnabled();
    expect(card(2)).toBeChecked();
    expect(card(3)).toBeEnabled();
    expect(screen.getByText('Below criterion')).toBeInTheDocument();
    expect(screen.getByText('Per criterion')).toBeInTheDocument();
    expect(screen.getByText('Awaits meeting')).toBeInTheDocument();
  });

  it('hides the reason box on the criterion tier', () => {
    renderPicker();
    expect(screen.queryByText('Why a tier above the criterion')).not.toBeInTheDocument();
  });

  it('asks for a reason once a tier above the criterion is picked, and passes edits up', async () => {
    const { props, user } = renderPicker({ tier: 3 });
    expect(screen.getByText('Why a tier above the criterion')).toBeInTheDocument();
    expect(screen.getByText(/joins the meeting queue/)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox'), 'a');
    expect(props.onReasonChange).toHaveBeenCalledWith('a');
  });

  it('reports a pick, but not on a disabled card', async () => {
    const { props, user } = renderPicker();
    await user.click(card(1));
    expect(props.onTierChange).not.toHaveBeenCalled();
    await user.click(card(3));
    expect(props.onTierChange).toHaveBeenCalledWith(3);
  });

  it('does not let Enter submit the page form', async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const { user } = render(
      <form onSubmit={onSubmit}>
        <ApprovalTierPicker
          criterion={{ appraisalValue: null, criterionTier: 1 }}
          tier={1}
          onTierChange={vi.fn()}
          reason=""
          onReasonChange={vi.fn()}
        />
        <button type="submit">go</button>
      </form>,
    );
    card(1).focus();
    await user.keyboard('{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/^Criterion tier 1/)).toBeInTheDocument();
  });

  it.each([
    ['appraisalValue', /^Appraisal value 15,250,000\.00 THB/],
    ['facilityLimit', /^Facility limit 15,250,000\.00 THB/],
    [undefined, /^Value 15,250,000\.00 THB/],
  ])('labels the number by the criterion field (%s)', (valueField, hint) => {
    renderPicker({ criterion: { appraisalValue: 15_250_000, criterionTier: 2, valueField } });
    expect(screen.getByText(hint)).toBeInTheDocument();
  });
});
