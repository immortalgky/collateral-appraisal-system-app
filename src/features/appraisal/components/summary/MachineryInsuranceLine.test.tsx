import { describe, expect, it } from 'vitest';
import '@/i18n';
import { render, screen } from '@/test/test-utils';
import MachineryInsuranceLine from './MachineryInsuranceLine';

describe('MachineryInsuranceLine', () => {
  it('shows the label and the money-formatted value', () => {
    render(<MachineryInsuranceLine value={1234567.5} />);
    expect(screen.getByText('Machinery Insurance Value')).toBeVisible();
    expect(screen.getByTestId('machinery-insurance')).toHaveTextContent('1,234,567.50');
  });

  it('shows a value of zero', () => {
    render(<MachineryInsuranceLine value={0} />);
    expect(screen.getByTestId('machinery-insurance')).toHaveTextContent('0.00');
  });

  it('is left out when there is none', () => {
    for (const none of [null, undefined]) {
      const { container, unmount } = render(<MachineryInsuranceLine value={none} />);
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });
});
