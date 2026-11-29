import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { useFieldArray, useForm, type FieldValues, type UseFormReturn } from 'react-hook-form';
import { FormProvider } from '@/shared/components/form';
import { requestTitleDefault } from '../../schemas/form';
import { TitleDrawer } from './TitleDrawer';

// The real drawer, the real machinery title form and the real registration box: only the things
// around them are stubbed (keys stand in for translations).
vi.mock('react-i18next', async importOriginal => ({
  ...(await importOriginal<typeof import('react-i18next')>()),
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options ? `${key}${JSON.stringify(options)}` : key,
  }),
}));
vi.mock('@shared/api/axiosInstance', () => ({
  default: { get: () => Promise.resolve({ data: [] }) },
}));
vi.mock('@/shared/components/form/utils', async importOriginal => ({
  ...(await importOriginal<typeof import('@/shared/components/form/utils')>()),
  scrollToField: vi.fn(),
}));
vi.mock('../DocumentUploader', () => ({ TitleDocumentsSection: () => null }));
vi.mock('./TitleDeedBlock', () => ({ TitleDeedBlock: () => null }));
vi.mock('./DeedTypePills', () => ({ DeedTypePills: () => null }));
vi.mock('../../forms/TitleDocumentAddressForm', () => ({ default: () => null }));
vi.mock('../../forms/DopaAddressForm', () => ({ default: () => null }));
vi.mock('@/shared/utils/parameterUtils', () => ({
  useParametersByGroup: () => [{ code: '11', description: 'Machinery' }],
  useParameterOptions: () => [],
  useParameterAsRadioOptions: () => [],
}));

const machine = (over: Record<string, unknown>) => ({
  ...structuredClone(requestTitleDefault),
  collateralType: '11',
  machineType: '01',
  installationStatus: '1',
  ...over,
});

let form: UseFormReturn<FieldValues>;
function Harness() {
  form = useForm<FieldValues>({
    defaultValues: {
      titles: [
        // The first title is unregistered: its number is clamped to ''.
        machine({ registrationStatus: false, registrationNumber: '', numberOfMachine: 1 }),
        machine({ registrationStatus: true, registrationNumber: 'BBB/2', numberOfMachine: 2 }),
      ],
      meta: { isSubmitted: false, priorLocked: false },
      detail: {},
    },
  });
  const { fields, remove } = useFieldArray({ control: form.control, name: 'titles' });
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <FormProvider methods={form as never} schema={undefined as never} missingSummary={false}>
          {/* The drawer stays on index 0, as the page's does when the open title is removed. */}
          {fields.length > 0 && (
            <TitleDrawer
              index={0}
              rowKey={fields[0].id}
              position={1}
              total={fields.length}
              readOnly={false}
              onClose={() => {}}
              onSave={() => {}}
              onCancel={() => {}}
              onSaveAndAdd={() => {}}
            />
          )}
          <button type="button" onClick={() => remove(0)}>
            remove first
          </button>
        </FormProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('the title drawer on a machinery title', () => {
  it('after the open title is removed, the title that takes its place empties back to its own number and quantity', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByText('remove first'));
    expect(form.getValues('titles')).toHaveLength(1);
    expect(form.getValues('titles.0.registrationNumber')).toBe('BBB/2');

    const prefix = () => screen.getByRole('textbox', { name: 'machineRegistration.prefix' });
    const start = () => screen.getByRole('textbox', { name: 'machineRegistration.start' });
    await user.type(prefix(), '41310306');
    await user.type(start(), '1');
    await user.tab();
    expect(form.getValues('titles.0.registrationNumber')).toBe('41-310-306-0001');
    expect(form.getValues('titles.0.numberOfMachine')).toBe(1);

    await user.clear(start());
    await user.clear(prefix());
    // Its own 'BBB/2' and 2, not the removed title's '' and 1.
    expect(form.getValues('titles.0.registrationNumber')).toBe('BBB/2');
    expect(form.getValues('titles.0.numberOfMachine')).toBe(2);
  });
});
