import { describe, expect, it } from 'vitest';
import '@/i18n';
import { render, screen } from '@/test/test-utils';
import { insuranceLinesFor } from '../../utils/insuranceLines';
import InsuranceFigures from './InsuranceFigures';

const building = () => screen.queryByTestId('building-insurance');
const machinery = () => screen.queryByTestId('machinery-insurance');

describe('InsuranceFigures', () => {
  it('building only: the building figure, no machinery line, and no caption', () => {
    render(<InsuranceFigures buildingInsurance={1500} machineryInsurance={null} showBuilding />);
    expect(building()).toHaveTextContent('Building Insurance');
    expect(building()).toHaveTextContent('1,500.00');
    expect(machinery()).toBeNull();
    expect(screen.queryByText(/excludes land/i)).toBeNull();
  });

  it('machinery only: just the machinery line, in the first place with no gap above it', () => {
    render(
      <InsuranceFigures buildingInsurance={0} machineryInsurance={26032490} showBuilding={false} />,
    );
    expect(building()).toBeNull();
    expect(machinery()).toHaveTextContent('26,032,490.00');
    expect(machinery()!.className).not.toContain('mt-3');
  });

  it('both: building first, machinery under it with a gap', () => {
    render(<InsuranceFigures buildingInsurance={900} machineryInsurance={400} showBuilding />);
    expect(building()).toHaveTextContent('900.00');
    expect(machinery()).toHaveTextContent('400.00');
    expect(machinery()!.className).toContain('mt-3');
  });

  it('land only: neither figure', () => {
    const { container } = render(
      <InsuranceFigures buildingInsurance={0} machineryInsurance={null} showBuilding={false} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('insuranceLinesFor', () => {
  it('reads building and machinery off the property type codes', () => {
    expect(insuranceLinesFor(['L'])).toEqual({ hasBuilding: false, hasMachinery: false });
    for (const code of ['B', 'LB', 'U', 'LSU', 'LSB', 'LS'])
      expect(insuranceLinesFor([code]).hasBuilding).toBe(true);
    for (const code of ['MAC', 'VEH', 'VES'])
      expect(insuranceLinesFor([code])).toEqual({ hasBuilding: false, hasMachinery: true });
    expect(insuranceLinesFor(['LB', 'MAC', null])).toEqual({
      hasBuilding: true,
      hasMachinery: true,
    });
    expect(insuranceLinesFor([])).toEqual({ hasBuilding: false, hasMachinery: false });
  });
});
