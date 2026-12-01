import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';

import Button from '@/shared/components/Button';
import Textarea from '@/shared/components/inputs/Textarea';
import { type UpdateAgendaFormValues, useUpdateAgendaSchema } from '../schemas/meeting';
import { useUpdateMeetingAgenda } from '../api/meetings';

/** Mirrors the zod `.max(2000)` and the DB column length. */
const AGENDA_MAX_LENGTH = 2000;

interface AgendaFormProps {
  meetingId: string;
  initialValues: UpdateAgendaFormValues;
  editable: boolean;
  /** Meeting number of the most recently Ended meeting; substitutes into the certify-minutes label. */
  previousEndedMeetingNo: string | null;
}

const AgendaForm = ({
  meetingId,
  initialValues,
  editable,
  previousEndedMeetingNo,
}: AgendaFormProps) => {
  const { t } = useTranslation(['meeting', 'common']);
  const updateAgenda = useUpdateMeetingAgenda();
  const schema = useUpdateAgendaSchema();

  const {
    control,
    handleSubmit,
    reset,
    formState: { isDirty },
  } = useForm<UpdateAgendaFormValues>({
    resolver: zodResolver(schema),
    defaultValues: initialValues,
  });

  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  const onSubmit = (values: UpdateAgendaFormValues) => {
    updateAgenda.mutate(
      { meetingId, body: values },
      {
        onSuccess: () => {
          toast.success(t('toasts.agendaSaved'));
          reset(values);
        },
        onError: (error: unknown) => {
          const detail = (error as { apiError?: { detail?: string } })?.apiError?.detail;
          toast.error(detail || t('toasts.agendaSaveFailed'));
        },
      },
    );
  };

  const certifyLabel = previousEndedMeetingNo
    ? t('fields.agendaCertifyMinutesWithNo', { no: previousEndedMeetingNo })
    : t('fields.agendaCertifyMinutes');

  const fields = [
    {
      name: 'agendaCertifyMinutes',
      label: certifyLabel,
      placeholder: t('fields.agendaCertifyMinutesPlaceholder'),
    },
    {
      name: 'agendaChairmanInformed',
      label: t('fields.agendaChairmanInformed'),
      placeholder: t('fields.agendaChairmanInformedPlaceholder'),
    },
    {
      name: 'agendaOthers',
      label: t('fields.agendaOthers'),
      placeholder: t('fields.agendaOthersPlaceholder'),
    },
  ] as const;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {fields.map(({ name, label, placeholder }) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field, fieldState }) => (
            <Textarea
              {...field}
              value={field.value ?? ''}
              label={label}
              rows={6}
              maxLength={AGENDA_MAX_LENGTH}
              disabled={!editable}
              placeholder={placeholder}
              error={fieldState.error?.message}
            />
          )}
        />
      ))}

      {editable && (
        <div className="flex justify-end pt-2">
          <Button type="submit" size="sm" disabled={!isDirty || updateAgenda.isPending}>
            {updateAgenda.isPending ? t('common:status.saving') : t('buttons.saveAgenda')}
          </Button>
        </div>
      )}
    </form>
  );
};

export default AgendaForm;
