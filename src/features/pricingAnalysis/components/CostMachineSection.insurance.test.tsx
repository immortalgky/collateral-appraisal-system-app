import { afterEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { act } from '@testing-library/react';
import { FormProvider, useForm } from 'react-hook-form';
import { render, screen, within } from '@/test/test-utils';
import { CostMachineFormSchema, rowInsuranceValue } from '../schemas/costMachineForm';
import { CostMachineSection, type MachineryRowFormValue } from './CostMachineSection';

const machine = (over = {}) => ({
  appraisalPropertyId: 'p',
  quantity: 1,
  machineName: 'Press',
  registrationNumber: null,
  manufacturer: null,
  conditionUse: '01',
  yearOfManufacture: 0,
  isPriceCertified: true,
  ...over,
});

// lifeSpan 10, n = 0, C = 1: P = 1, F = E = 1, so FMV = RCN.
const row = (rcn: number, over: Partial<MachineryRowFormValue> = {}): MachineryRowFormValue => ({
  id: null,
  appraisalPropertyId: 'p',
  machine: machine(),
  rcn,
  lifeSpan: 10,
  durationInUse: 0,
  residualLifeSpan: 10,
  conditionFactor: 1,
  physicalDeterioration: 1,
  functionalObsolescence: 1,
  economicObsolescence: 1,
  fmv: 0,
  insuranceValue: null,
  marketDemand: 'N',
  notes: '',
  ...over,
});

let methods: ReturnType<typeof useForm<{ machineryCosts: MachineryRowFormValue[] }>>;
function Harness({ rows }: { rows: MachineryRowFormValue[] }) {
  methods = useForm({ defaultValues: { machineryCosts: rows } });
  return (
    <FormProvider {...methods}>
      <CostMachineSection machineryItems={[]} />
    </FormProvider>
  );
}

// The cells carry no label of their own (the column header names them), like the other cells of the row.
const boxes = () =>
  Array.from(document.querySelectorAll<HTMLInputElement>('input[data-field$=".insuranceValue"]'));
const total = () => screen.getByTestId('insurance-total');

describe('machinery cost table: insurance value column', () => {
  it('shows the FMV as the ghost value of an empty box, and totals it', () => {
    render(<Harness rows={[row(500)]} />);
    expect(boxes()[0]).toHaveValue('');
    expect(boxes()[0]).toHaveAttribute('placeholder', '500.00');
    expect(total()).toHaveTextContent('500');
  });

  it('a typed value replaces the FMV in the total, and a cleared box goes back to null', async () => {
    const { user } = render(<Harness rows={[row(500), row(1000)]} />);
    expect(total()).toHaveTextContent('1,500');

    await user.type(boxes()[1], '300');
    expect(methods.getValues('machineryCosts.1.insuranceValue')).toBe(300);
    expect(total()).toHaveTextContent('800');

    await user.clear(boxes()[1]);
    expect(methods.getValues('machineryCosts.1.insuranceValue')).toBeNull();
    expect(total()).toHaveTextContent('1,500');
  });

  it('a row that is not valued has a dash for a ghost, no input, and adds nothing', () => {
    render(
      <Harness
        rows={[row(500, { machine: machine({ isPriceCertified: false }), insuranceValue: 90 })]}
      />,
    );
    expect(boxes()[0]).toBeDisabled();
    expect(boxes()[0]).toHaveAttribute('placeholder', '—');
    expect(within(total()).queryByText('90')).toBeNull();
    expect(total()).toHaveTextContent('0');
  });
});

describe('insurance value rules', () => {
  it('rowInsuranceValue is typed, else FMV, else 0; locked is 0', () => {
    const m = { conditionUse: '01', isPriceCertified: true };
    expect(rowInsuranceValue({ machine: m, insuranceValue: 40, fmv: 100 })).toBe(40);
    expect(rowInsuranceValue({ machine: m, insuranceValue: 0, fmv: 100 })).toBe(0);
    expect(rowInsuranceValue({ machine: m, insuranceValue: null, fmv: 100 })).toBe(100);
    expect(rowInsuranceValue({ machine: m })).toBe(0);
    expect(
      rowInsuranceValue({ machine: { ...m, conditionUse: '03' }, insuranceValue: 40, fmv: 100 }),
    ).toBe(0);
  });

  it('refuses a negative, and accepts null or a missing key', () => {
    const parse = (insuranceValue: unknown) =>
      CostMachineFormSchema.safeParse({
        remark: null,
        machineryCosts: [{ ...row(500, { fmv: 500 }), insuranceValue }],
      });
    expect(parse(-1).success).toBe(false);
    expect(parse(0).success).toBe(true);
    expect(parse(null).success).toBe(true);
    expect(parse(undefined).success).toBe(true);
  });
});

describe('machinery cost table: headers and notes', () => {
  afterEach(() => i18n.changeLanguage('en'));

  it('keeps the English headers, and the single-letter symbols in every language', async () => {
    render(<Harness rows={[row(500)]} />);
    expect(screen.getByText('Replacement Cost (Baht)')).toBeVisible();
    expect(screen.getByText('Fair Market Value (Baht)')).toBeVisible();
    expect(screen.getByText('Available / Used')).toBeVisible();

    await act(() => i18n.changeLanguage('th'));
    expect(screen.getByText('ต้นทุนทดแทนใหม่ (บาท)')).toBeVisible();
    expect(screen.getByText('มูลค่าตลาด (บาท)')).toBeVisible();
    expect(screen.getByText('อายุคงเหลือ (ปี)')).toBeVisible();
    expect(screen.getByText('หมายเหตุ')).toBeVisible();
    expect(screen.getByText('ทุนประกันภัย')).toBeVisible();
    expect(screen.getByText('รวม')).toBeVisible();
    // The symbols are not translated.
    expect(screen.getByText('RCN')).toBeVisible();
    expect(screen.getByText('FMV')).toBeVisible();
  });

  it('shows the full note as a tooltip only when the box cuts it off', async () => {
    const { user } = render(
      <Harness rows={[row(500, { notes: 'x'.repeat(200) }), row(500, { notes: 'short' })]} />,
    );
    const cells = Array.from(
      document.querySelectorAll<HTMLInputElement>('input[data-field$=".notes"]'),
    ).map(input => input.closest('td')!);
    const [longInput] = cells.map(td => td.querySelector('input')!);
    Object.defineProperty(longInput, 'scrollWidth', { configurable: true, value: 300 });
    Object.defineProperty(longInput, 'clientWidth', { configurable: true, value: 100 });

    await user.hover(cells[0]);
    expect(cells[0]).toHaveAttribute('title', 'x'.repeat(200));
    await user.hover(cells[1]);
    expect(cells[1].getAttribute('title') ?? '').toBe('');
  });
});

describe('machinery cost table: number column, demand icons, total row', () => {
  it('gives the running number its own cell, and the name only the name', () => {
    render(<Harness rows={[row(500), row(0, { machine: machine({ machineName: 'Mill' }) })]} />);
    const bodyRows = document.querySelectorAll('tbody tr');
    const first = bodyRows[0].querySelectorAll('td');
    expect(first[0]).toHaveTextContent(/^1$/);
    expect(first[1]).toHaveTextContent(/^Press$/);
    expect(bodyRows[1].querySelectorAll('td')[0]).toHaveTextContent(/^2$/);
    expect(screen.getByRole('columnheader', { name: 'No.' })).toBeVisible();
  });

  it('shows demand as a named icon: available when FMV is above zero, not otherwise', () => {
    render(
      <Harness
        rows={[row(500), row(0), row(500, { machine: machine({ isPriceCertified: false }) })]}
      />,
    );
    expect(screen.getAllByRole('img', { name: 'Available' })).toHaveLength(1);
    expect(screen.getAllByRole('img', { name: 'Not available' })).toHaveLength(2);
    // An icon, not a Y/N letter.
    for (const badge of screen.getAllByRole('img')) expect(badge.textContent).toBe('');
  });

  it('right-aligns the money totals, in step with the cells above them', () => {
    render(<Harness rows={[row(500)]} />);
    const cells = Array.from(document.querySelectorAll('tbody tr:last-child td'));
    const rcn = cells.find(
      td => td.textContent === '500' && td !== screen.getByTestId('insurance-total'),
    )!;
    for (const td of [rcn, screen.getByTestId('insurance-total')]) {
      expect(td.className).toContain('text-right');
      expect(td.className).toContain('pr-[14px]');
    }
    const fmv = cells.filter(td => td.textContent === '500')[1];
    expect(fmv.className).toContain('text-right');
    expect(fmv.className).toContain('pr-[8px]');
  });
});

describe('machinery cost table: residual life cap', () => {
  it('a life span under 5 years floors R to N, so P = C and FMV does not pass RCN', () => {
    // N = 3, n = 0 (no year): the old floor made R = 5, P = 1.67 and FMV 1,670.
    render(<Harness rows={[row(1000, { lifeSpan: 3 })]} />);
    expect(boxes()[0]).toHaveAttribute('placeholder', '1,000.00');
  });
});
