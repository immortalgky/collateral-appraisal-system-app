import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { zodResolver } from '@hookform/resolvers/zod';
import { useFieldArray, useForm } from 'react-hook-form';
import { render, screen } from '@/test/test-utils';
import { machineInfoFields } from '@/features/appraisal/configs/fields';
import { makeTitleMachineFields, titleMachineFields } from '@/features/request/configs/fields';
import { machineQuantityLocked } from '../../utils/machineRegistration';
import { diffFormValues } from '@/features/appraisalDataCorrection/utils/formDiff';
import type { FormField } from '../form/types';
import { RequestTitleDto, requestTitleDefault } from '@/features/request/schemas/form';
import { FormFields } from '../form/FormFields';
import { FormProvider } from '../form/FormProvider';
import { buildFormSchema } from '../form/schemaBuilder';

const names = ['registrationStatus', 'registrationNumber', 'quantity'];
const fields = machineInfoFields.filter(f => names.includes(f.name));
const schema = buildFormSchema(fields);

const onValid = vi.fn();
let methods: ReturnType<typeof useForm<Record<string, unknown>>>;
function Harness({ defaults = {} }: { defaults?: Record<string, unknown> }) {
  methods = useForm<Record<string, unknown>>({
    resolver: zodResolver(schema) as never,
    defaultValues: {
      registrationStatus: true,
      registrationNumber: '',
      quantity: null,
      ...defaults,
    },
  });
  return (
    <FormProvider methods={methods} schema={schema} missingSummary={false}>
      <form onSubmit={methods.handleSubmit(onValid)}>
        <FormFields fields={fields} />
        <button type="submit">Save</button>
        {/* What a page does after a save: reset to the values the form holds. */}
        <button type="button" onClick={() => methods.reset(methods.getValues())}>
          save-reset
        </button>
        <output data-testid="dirty">{String(methods.formState.isDirty)}</output>
      </form>
    </FormProvider>
  );
}

const prefix = () => screen.getByRole('textbox', { name: 'Registration number, first part' });
const start = () => screen.getByRole('textbox', { name: 'Start number' });
const end = () => screen.getByRole('textbox', { name: 'End number' });
const quantity = () => screen.getByRole('textbox', { name: /Quantity/ });
const mode = (name: string) => screen.getByRole('radio', { name });

describe('MachineRegistrationInput on the machinery form', () => {
  beforeEach(() => onValid.mockClear());

  it('opens a stored single number in the boxes, and locks the quantity at 1 once typed', async () => {
    const { user } = render(
      <Harness defaults={{ registrationNumber: '41-310-306-0001', quantity: 1 }} />,
    );
    expect(prefix()).toHaveValue('41-310-306');
    expect(start()).toHaveValue('0001');
    expect(screen.queryByRole('textbox', { name: 'End number' })).toBeNull();
    expect(mode('Single machine')).toHaveAttribute('aria-checked', 'true');
    // Opening a record does not touch the quantity; it is locked because it already is the count.
    expect(methods.getValues('quantity')).toBe(1);
    expect(quantity()).toBeDisabled();

    await user.clear(start());
    await user.type(start(), '2');
    await user.tab();
    expect(start()).toHaveValue('0002');
    expect(methods.getValues('registrationNumber')).toBe('41-310-306-0002');
    expect(methods.getValues('quantity')).toBe(1);
  });

  it('a range sets the quantity to end - start + 1 and locks it', async () => {
    const { user } = render(<Harness />);
    await user.click(mode('Multiple machines'));
    await user.type(prefix(), '41310306');
    expect(prefix()).toHaveValue('41-310-306');
    await user.type(start(), '1');
    await user.tab();
    await user.type(end(), '10');
    await user.tab();

    expect(methods.getValues('registrationNumber')).toBe('41-310-306-0001-0010');
    expect(methods.getValues('quantity')).toBe(10);
    expect(quantity()).toBeDisabled();
    expect(screen.getByTestId('machine-registration-summary')).toHaveTextContent(
      '41-310-306-0001-0010 · Registered: 10 machine(s)',
    );
  });

  it('writes nothing while the number is half typed, and leaves the quantity free', async () => {
    const { user } = render(<Harness defaults={{ quantity: 5 }} />);
    await user.type(prefix(), '41310306');
    expect(methods.getValues('registrationNumber')).toBe('');
    expect(quantity()).toBeEnabled();
    expect(methods.getValues('quantity')).toBe(5);
  });

  it('rejects an end that is not above the start, and does not set the quantity', async () => {
    const { user } = render(<Harness defaults={{ quantity: 5 }} />);
    await user.click(mode('Multiple machines'));
    await user.type(prefix(), '41310306');
    await user.type(start(), '10');
    await user.tab();
    await user.type(end(), '2');
    await user.tab();

    expect(methods.getValues('registrationNumber')).toBe('41-310-306-0010-0002');
    expect(methods.getValues('quantity')).toBe(5);
    expect(quantity()).toBeEnabled();
    const parsed = schema.safeParse(methods.getValues());
    expect(parsed.success).toBe(false);
  });

  it('shows a stored value of another shape in the line, with empty boxes and no extra chip', () => {
    render(<Harness defaults={{ registrationNumber: '11-0518/2559', quantity: 3 }} />);
    expect(screen.getAllByRole('radio').map(r => r.textContent)).toEqual(
      expect.arrayContaining(['Single machine', 'Multiple machines']),
    );
    expect(screen.queryByRole('radio', { name: /old|legacy/i })).toBeNull();
    expect(mode('Single machine')).toHaveAttribute('aria-checked', 'true');
    expect(prefix()).toHaveValue('');
    expect(start()).toHaveValue('');
    // Only the text, no machine count, and the quantity stays free.
    expect(screen.getByTestId('machine-registration-summary')).toHaveTextContent(/^11-0518\/2559$/);
    expect(quantity()).toBeEnabled();
    // Opening it changed nothing.
    expect(methods.getValues('registrationNumber')).toBe('11-0518/2559');
    expect(screen.getByTestId('dirty')).toHaveTextContent('false');
    expect(methods.getValues()).not.toHaveProperty('registrationNumberPartial');
  });

  it('typing a full number replaces it, and clearing the boxes brings the stored text back', async () => {
    const { user } = render(<Harness defaults={{ registrationNumber: '11-0518/2559' }} />);
    await user.type(prefix(), '41310306');
    await user.type(start(), '1');
    await user.tab();
    expect(methods.getValues('registrationNumber')).toBe('41-310-306-0001');
    expect(methods.getValues('quantity')).toBe(1);
    expect(screen.getByTestId('machine-registration-summary')).toHaveTextContent(
      '41-310-306-0001 · Registered: 1 machine(s)',
    );

    await user.clear(start());
    await user.clear(prefix());
    expect(methods.getValues('registrationNumber')).toBe('11-0518/2559');
    expect(screen.getByTestId('machine-registration-summary')).toHaveTextContent(/^11-0518\/2559$/);
  });

  it('emptying the boxes gives back the stored quantity along with the stored text', async () => {
    const { user } = render(
      <Harness defaults={{ registrationNumber: '11-0158/2563', quantity: 1 }} />,
    );
    await user.click(mode('Multiple machines'));
    await user.type(prefix(), '41310306');
    await user.type(start(), '1');
    await user.tab();
    await user.type(end(), '10');
    await user.tab();
    expect(methods.getValues('quantity')).toBe(10);
    expect(quantity()).toBeDisabled();

    await user.clear(end());
    await user.clear(start());
    await user.clear(prefix());
    expect(methods.getValues('registrationNumber')).toBe('11-0158/2563');
    expect(methods.getValues('quantity')).toBe(1);
    expect(quantity()).toBeEnabled();
  });

  it('does not touch a quantity it never set, and clears one that had no stored value', async () => {
    const first = render(
      <Harness defaults={{ registrationNumber: '11-0158/2563', quantity: 7 }} />,
    );
    await first.user.type(prefix(), '41310');
    await first.user.clear(prefix());
    expect(methods.getValues('quantity')).toBe(7);
    first.unmount();

    const { user } = render(<Harness />);
    await user.type(prefix(), '41310306');
    await user.type(start(), '1');
    await user.tab();
    expect(methods.getValues('quantity')).toBe(1);
    await user.clear(start());
    await user.clear(prefix());
    expect(methods.getValues('quantity')).toBeNull();
  });

  it('a record with nothing stored goes back to blank when the boxes are cleared', async () => {
    const { user } = render(<Harness />);
    expect(screen.queryByTestId('machine-registration-summary')).toBeNull();
    await user.type(prefix(), '41310306');
    await user.type(start(), '1');
    await user.tab();
    await user.clear(start());
    await user.clear(prefix());
    expect(methods.getValues('registrationNumber')).toBe('');
  });

  it('half-typing over a stored text keeps the text, and still blocks the save', async () => {
    const { user } = render(<Harness defaults={{ registrationNumber: '11-0518/2559' }} />);
    await user.type(prefix(), '41310');
    expect(methods.getValues('registrationNumber')).toBe('11-0518/2559');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onValid).not.toHaveBeenCalled();
    expect(await screen.findByText('Complete the registration number')).toBeVisible();
  });

  it('a stored quantity that disagrees with its number is not frozen', () => {
    render(<Harness defaults={{ registrationNumber: '41-310-306-0001', quantity: 5 }} />);
    expect(quantity()).toBeEnabled();
    expect(methods.getValues('quantity')).toBe(5);
  });

  it('after a save (reset to the held values) emptying the boxes restores the saved number and quantity', async () => {
    const { user } = render(
      <Harness defaults={{ registrationNumber: '11-0158/2563', quantity: 1 }} />,
    );
    await user.click(mode('Multiple machines'));
    await user.type(prefix(), '41310306');
    await user.type(start(), '1');
    await user.tab();
    await user.type(end(), '10');
    await user.tab();
    expect(methods.getValues('quantity')).toBe(10);

    await user.click(screen.getByText('save-reset'));
    await user.clear(end());
    await user.clear(start());
    await user.clear(prefix());
    // The saved run, not the number that was stored before the save.
    expect(methods.getValues('registrationNumber')).toBe('41-310-306-0001-0010');
    expect(methods.getValues('quantity')).toBe(10);
  });

  it('stored A/1, a typed run, status No then Yes, then emptied: back to A and 1', async () => {
    const { user } = render(
      <Harness defaults={{ registrationNumber: '11-0158/2563', quantity: 1 }} />,
    );
    await user.click(mode('Multiple machines'));
    await user.type(prefix(), '41310306');
    await user.type(start(), '1');
    await user.tab();
    await user.type(end(), '10');
    await user.tab();
    expect(methods.getValues('quantity')).toBe(10);

    await user.click(screen.getByRole('radio', { name: 'Unregistered' }));
    expect(methods.getValues('registrationNumber')).toBe('');
    await user.click(screen.getByRole('radio', { name: 'Registered' }));
    expect(methods.getValues('registrationNumber')).toBe('41-310-306-0001-0010');

    await user.clear(end());
    await user.clear(start());
    await user.clear(prefix());
    expect(methods.getValues('registrationNumber')).toBe('11-0158/2563');
    expect(methods.getValues('quantity')).toBe(1);
  });

  it('an untouched record shows no change in the Data Correction diff, and keeps no extra keys', async () => {
    const { container } = render(
      <Harness defaults={{ registrationNumber: '41-310-306-0001', quantity: 1 }} />,
    );
    await screen.findByLabelText(/Quantity/);
    const before = { registrationStatus: true, registrationNumber: '41-310-306-0001', quantity: 1 };
    expect(diffFormValues(before, methods.getValues())).toEqual([]);
    expect(Object.keys(methods.getValues()).sort()).toEqual([
      'quantity',
      'registrationNumber',
      'registrationStatus',
    ]);
    expect(container).toBeTruthy();
  });

  it('clicking the chosen type keeps it', async () => {
    const { user } = render(<Harness />);
    await user.click(mode('Single machine'));
    expect(mode('Single machine')).toHaveAttribute('aria-checked', 'true');
  });

  it('unregistered disables the boxes and clears the number, and the quantity unlocks', async () => {
    const { user } = render(
      <Harness defaults={{ registrationNumber: '41-310-306-0001', quantity: 1 }} />,
    );
    expect(quantity()).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Unregistered' }));
    expect(methods.getValues('registrationNumber')).toBe('');
    expect(prefix()).toBeDisabled();
    expect(prefix()).toHaveValue('');
    expect(quantity()).toBeEnabled();
  });
});

describe('a half-typed number', () => {
  beforeEach(() => onValid.mockClear());
  const save = (user: { click: (e: HTMLElement) => Promise<void> }) =>
    user.click(screen.getByRole('button', { name: 'Save' }));

  it('blocks the save with an error, and no partial string is written', async () => {
    const { user } = render(<Harness />);
    await user.type(prefix(), '41310');
    await save(user);
    expect(onValid).not.toHaveBeenCalled();
    expect(await screen.findByText('Complete the registration number')).toBeVisible();
    expect(methods.getValues('registrationNumber')).toBe('');
  });

  it('lets go once the number is complete, and the submit carries no flag', async () => {
    const { user } = render(<Harness />);
    await user.type(prefix(), '41310306');
    await save(user);
    expect(onValid).not.toHaveBeenCalled();
    await user.type(start(), '1');
    await user.tab();
    await save(user);
    expect(onValid).toHaveBeenCalledTimes(1);
    const sent = onValid.mock.calls[0][0];
    expect(sent.registrationNumber).toBe('41-310-306-0001');
    expect(sent).not.toHaveProperty('registrationNumberPartial');
    expect(methods.getValues()).not.toHaveProperty('registrationNumberPartial');
  });

  it('an empty number saves as blank on the appraisal form', async () => {
    const { user } = render(<Harness />);
    await save(user);
    expect(onValid).toHaveBeenCalledTimes(1);
    expect(onValid.mock.calls[0][0].registrationNumber).toBe('');
  });

  it('an older format never blocks, even one of only digits and dashes', async () => {
    for (const old of ['41-310-306-1', '11-0518/2559']) {
      onValid.mockClear();
      const { user, unmount } = render(<Harness defaults={{ registrationNumber: old }} />);
      await save(user);
      expect(onValid).toHaveBeenCalledTimes(1);
      expect(onValid.mock.calls[0][0].registrationNumber).toBe(old);
      unmount();
    }
  });

  it('unregistered lets it save, boxes cleared', async () => {
    const { user } = render(<Harness />);
    await user.type(prefix(), '41310');
    await user.click(screen.getByRole('radio', { name: 'Unregistered' }));
    await save(user);
    expect(onValid).toHaveBeenCalledTimes(1);
  });

  it('the real request title schema refuses it and returns no flag', () => {
    const row = {
      ...structuredClone(requestTitleDefault),
      collateralType: '11',
      registrationStatus: true,
      registrationNumber: '',
    };
    const bad = RequestTitleDto.safeParse({ ...row, registrationNumberPartial: true });
    expect(!bad.success && bad.error.issues.map(i => i.path.join('.'))).toContain(
      'registrationNumber',
    );
    const ok = RequestTitleDto.safeParse({
      ...row,
      registrationNumber: '41-310-306-0001',
      registrationNumberPartial: false,
    });
    expect(ok.success && ok.data).not.toHaveProperty('registrationNumberPartial');
  });

  it('refuses a request title row, and the row that is returned has no flag', () => {
    const titles: FormField = {
      type: 'field-array',
      name: 'titles',
      fields: makeTitleMachineFields(((k: string) => k) as never),
    };
    const rowSchema = buildFormSchema([titles]);
    const row = {
      registrationStatus: true,
      registrationNumber: '',
      registrationNumberPartial: true,
    };
    const bad = rowSchema.safeParse({ titles: [row] });
    expect(bad.success).toBe(false);
    expect(!bad.success && bad.error.issues.map(i => i.path.join('.'))).toContain(
      'titles.0.registrationNumber',
    );
    const ok = rowSchema.safeParse({
      titles: [{ ...row, registrationNumber: '41-310-306-0001', registrationNumberPartial: false }],
    });
    expect(ok.success).toBe(true);
    expect(ok.success && ok.data.titles[0]).not.toHaveProperty('registrationNumberPartial');
  });
});

describe('the request title machine form', () => {
  it('uses the same input, over its own quantity field', () => {
    for (const list of [makeTitleMachineFields(((k: string) => k) as never), titleMachineFields]) {
      const number = list.find(f => f.name === 'registrationNumber');
      expect(number).toMatchObject({
        type: 'text-input',
        machineRegistration: { quantityField: 'numberOfMachine' },
      });
      const lock = list.find(f => f.name === 'numberOfMachine')?.disableWhen as ReturnType<
        typeof machineQuantityLocked
      >;
      expect(lock.deps).toEqual(machineQuantityLocked('numberOfMachine').deps);
    }
  });
});

describe('a registration box in a field array row', () => {
  const rowFields = [
    machineInfoFields.find(f => f.name === 'registrationNumber')!,
    { type: 'number-input', label: 'Count', name: 'quantity' } as never,
  ];
  const statusRowFields = [
    machineInfoFields.find(f => f.name === 'registrationStatus')!,
    ...rowFields,
  ];
  const rows = [
    { registrationStatus: true, registrationNumber: 'AAA/1', quantity: 1 },
    { registrationStatus: true, registrationNumber: 'BBB/2', quantity: 2 },
  ];
  let arr: ReturnType<typeof useForm<{ titles: typeof rows }>>;
  function ArrayHarness({
    keyBy = 'id',
    withStatus = false,
  }: {
    keyBy?: 'id' | 'index';
    withStatus?: boolean;
  }) {
    arr = useForm({ defaultValues: { titles: rows } });
    const { fields, remove } = useFieldArray({ control: arr.control, name: 'titles' });
    return (
      <FormProvider methods={arr as never} schema={undefined as never} missingSummary={false}>
        {fields.map((f, i) => (
          <div key={keyBy === 'id' ? f.id : i}>
            <FormFields
              fields={withStatus ? statusRowFields : rowFields}
              namePrefix="titles"
              index={i}
            />
          </div>
        ))}
        <button onClick={() => remove(0)}>remove first</button>
        <button onClick={() => arr.reset(arr.getValues())}>save-reset</button>
      </FormProvider>
    );
  }

  it('after a row is removed, the row that moved up gives back its own text and quantity', async () => {
    const { user } = render(<ArrayHarness />);
    await user.click(screen.getByText('remove first'));
    expect(arr.getValues('titles')).toHaveLength(1);
    expect(arr.getValues('titles.0.registrationNumber')).toBe('BBB/2');

    await user.type(prefix(), '41310306');
    await user.type(start(), '1');
    await user.tab();
    expect(arr.getValues('titles.0.registrationNumber')).toBe('41-310-306-0001');
    expect(arr.getValues('titles.0.quantity')).toBe(1);

    await user.clear(start());
    await user.clear(prefix());
    // Not the removed row's 'AAA/1' and 1.
    expect(arr.getValues('titles.0.registrationNumber')).toBe('BBB/2');
    expect(arr.getValues('titles.0.quantity')).toBe(2);
  });

  it('after a save the row (kept mounted by index, as the title drawer is) restores the saved values', async () => {
    const { user } = render(<ArrayHarness keyBy="index" />);
    await user.type(
      screen.getAllByRole('textbox', { name: 'Registration number, first part' })[0],
      '41310306',
    );
    await user.type(screen.getAllByRole('textbox', { name: 'Start number' })[0], '1');
    await user.tab();
    await user.click(screen.getByText('save-reset'));
    await user.clear(screen.getAllByRole('textbox', { name: 'Start number' })[0]);
    await user.clear(
      screen.getAllByRole('textbox', { name: 'Registration number, first part' })[0],
    );
    expect(arr.getValues('titles.0.registrationNumber')).toBe('41-310-306-0001');
    expect(arr.getValues('titles.0.quantity')).toBe(1);
  });

  it('a field-array row does the same through the status clamp and restore', async () => {
    const { user } = render(<ArrayHarness keyBy="index" withStatus />);
    await user.type(
      screen.getAllByRole('textbox', { name: 'Registration number, first part' })[0],
      '41310306',
    );
    await user.type(screen.getAllByRole('textbox', { name: 'Start number' })[0], '1');
    await user.tab();
    expect(arr.getValues('titles.0.quantity')).toBe(1);
    await user.click(screen.getAllByRole('radio', { name: 'Unregistered' })[0]);
    expect(arr.getValues('titles.0.registrationNumber')).toBe('');
    await user.click(screen.getAllByRole('radio', { name: 'Registered' })[0]);
    expect(arr.getValues('titles.0.registrationNumber')).toBe('41-310-306-0001');
    await user.clear(screen.getAllByRole('textbox', { name: 'Start number' })[0]);
    await user.clear(
      screen.getAllByRole('textbox', { name: 'Registration number, first part' })[0],
    );
    // Back to the row's own stored text and quantity, not the typed number's.
    expect(arr.getValues('titles.0.registrationNumber')).toBe('AAA/1');
    expect(arr.getValues('titles.0.quantity')).toBe(1);
  });
});
