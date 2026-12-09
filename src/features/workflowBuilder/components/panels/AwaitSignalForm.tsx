import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { ValidationText } from '@/shared/components/form/ValidationText';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { VARIABLE_HINTS_ID } from './VariableHints';
import { WithInsertVariable } from './WithInsertVariable';
import { awaitSignalFormSchema, type AwaitSignalFormValues } from '../../schemas';
import type { ActivityNodeData } from '../../adapters/toReactFlow';
import type { AwaitSignalProperties } from '../../types';

interface Props {
  nodeId: string;
}

export function AwaitSignalForm({ nodeId }: Props) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const updateActivityData = useWorkflowStore(s => s.updateActivityData);

  const node = nodes.find(n => n.id === nodeId);
  const data = node?.data as ActivityNodeData | undefined;
  const props = data?.properties as AwaitSignalProperties | undefined;

  const {
    register,
    getValues,
    reset,
    trigger,
    formState: { errors },
  } = useForm<AwaitSignalFormValues>({
    resolver: zodResolver(awaitSignalFormSchema),
    mode: 'onChange',
    defaultValues: {
      name: data?.name ?? '',
      description: data?.description ?? '',
      signalName: props?.signalName ?? '',
      correlationKey: props?.correlationKey ?? '',
      completionVariable: props?.completionVariable ?? '',
    },
  });

  // `revision` = the document changed outside this form (undo/redo/reconnect/load)
  const revision = useWorkflowStore(s => s.revision);
  useEffect(() => {
    reset({
      name: data?.name ?? '',
      description: data?.description ?? '',
      signalName: props?.signalName ?? '',
      correlationKey: props?.correlationKey ?? '',
      completionVariable: props?.completionVariable ?? '',
    });
    // Surface required-field errors immediately for the freshly selected node.
    // trigger() only validates — no commit, so the document is not marked dirty.
    void trigger();
  }, [nodeId, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = (values: AwaitSignalFormValues) => {
    updateActivityData(nodeId, {
      name: values.name,
      description: values.description,
      properties: {
        ...(props ?? {}),
        signalName: values.signalName,
        correlationKey: values.correlationKey,
        completionVariable: values.completionVariable,
      } satisfies AwaitSignalProperties,
    });
  };

  // Commit every change regardless of validity; required-ness is enforced by the
  // graph lint at publish, not by blocking typing.
  const commit = () => onSubmit(getValues());

  if (!data) return null;

  return (
    <form onChange={commit} className="flex flex-col gap-4">
      <div className="badge badge-info gap-1 text-xs">{t('forms.badges.awaitSignalActivity')}</div>

      <div className="form-control">
        <label className="label">
          <span className="label-text text-xs font-medium">{t('forms.fields.name')}</span>
        </label>
        <input {...register('name')} className="input input-bordered input-sm w-full" />
        {errors.name && (
          <div className="label">
            <span className="label-text-alt text-error">
              <ValidationText message={errors.name.message} />
            </span>
          </div>
        )}
      </div>

      <div className="form-control">
        <label className="label">
          <span className="label-text text-xs font-medium">{t('forms.fields.description')}</span>
        </label>
        <textarea
          {...register('description')}
          className="textarea textarea-bordered textarea-sm w-full"
          rows={2}
        />
      </div>

      <div className="form-control">
        <label className="label">
          <span className="label-text text-xs font-medium">{t('forms.fields.signalName')}</span>
        </label>
        <input
          {...register('signalName')}
          className="input input-bordered input-sm w-full"
          placeholder={t('forms.placeholders.signalNameHint')}
        />
        {errors.signalName && (
          <div className="label">
            <span className="label-text-alt text-error">
              <ValidationText message={errors.signalName.message} />
            </span>
          </div>
        )}
      </div>

      <div className="form-control">
        <label className="label">
          <span className="label-text text-xs font-medium">{t('forms.fields.correlationKey')}</span>
        </label>
        <WithInsertVariable>
          <input
            {...register('correlationKey')}
            className="input input-bordered input-sm w-full"
            placeholder={t('forms.placeholders.correlationKeyHint')}
          />
        </WithInsertVariable>
        {errors.correlationKey && (
          <div className="label">
            <span className="label-text-alt text-error">
              <ValidationText message={errors.correlationKey.message} />
            </span>
          </div>
        )}
      </div>

      <div className="form-control">
        <label className="label">
          <span className="label-text text-xs font-medium">
            {t('forms.fields.completionVariable')}
          </span>
        </label>
        <input
          {...register('completionVariable')}
          list={VARIABLE_HINTS_ID}
          className="input input-bordered input-sm w-full"
          placeholder={t('forms.placeholders.completionVariableHint')}
        />
        <label className="label">
          <span className="label-text-alt text-base-content/50">
            {t('forms.hints.completionVariableHint')}
          </span>
        </label>
      </div>
    </form>
  );
}
