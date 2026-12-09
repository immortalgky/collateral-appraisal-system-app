import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trans, useTranslation } from 'react-i18next';
import { ValidationText } from '@/shared/components/form/ValidationText';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { Field } from './Field';
import { textOrAbsent } from '../../mappers/shared';
import {
  internalFollowupSelectionFormSchema,
  type InternalFollowupSelectionFormValues,
} from '../../schemas';
import type { ActivityNodeData } from '../../adapters/toReactFlow';

interface Props {
  nodeId: string;
}

export function InternalFollowupSelectionForm({ nodeId }: Props) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const updateActivityData = useWorkflowStore(s => s.updateActivityData);

  const node = nodes.find(n => n.id === nodeId);
  const data = node?.data as ActivityNodeData | undefined;
  const props = data?.properties as { sameAssigneeAsActivity?: string } | undefined;

  const {
    register,
    getValues,
    reset,
    trigger,
    formState: { errors },
  } = useForm<InternalFollowupSelectionFormValues>({
    resolver: zodResolver(internalFollowupSelectionFormSchema),
    mode: 'onChange',
    defaultValues: {
      name: data?.name ?? '',
      description: data?.description ?? '',
      sameAssigneeAsActivity: props?.sameAssigneeAsActivity ?? '',
    },
  });

  // `revision` = the document changed outside this form (undo/redo/reconnect/load)
  const revision = useWorkflowStore(s => s.revision);
  useEffect(() => {
    reset({
      name: data?.name ?? '',
      description: data?.description ?? '',
      sameAssigneeAsActivity: props?.sameAssigneeAsActivity ?? '',
    });
    // Surface required-field errors immediately for the freshly selected node.
    // trigger() only validates — no commit, so the document is not marked dirty.
    void trigger();
  }, [nodeId, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = (values: InternalFollowupSelectionFormValues) => {
    updateActivityData(nodeId, {
      name: values.name,
      description: values.description,
      properties: {
        ...props,
        sameAssigneeAsActivity: textOrAbsent(values.sameAssigneeAsActivity),
      },
    });
  };

  // Commit every change regardless of validity; required-ness is enforced by the
  // graph lint at publish, not by blocking typing.
  const commit = () => onSubmit(getValues());

  if (!data) return null;

  return (
    <form onChange={commit} className="flex flex-col gap-4">
      <div className="badge badge-info gap-1 text-xs">
        {t('forms.badges.internalFollowupSelection')}
      </div>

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

      <Field
        label={t('forms.fields.sameAssigneeAsActivity')}
        hint={t('forms.hints.sameAssigneeAsActivity')}
      >
        <select
          {...register('sameAssigneeAsActivity')}
          className="select select-bordered select-sm w-full"
        >
          <option value="">{t('forms.placeholders.selectActivity')}</option>
          {nodes
            .filter(n => n.id !== nodeId)
            .map(n => (
              <option key={n.id} value={n.id}>
                {(n.data as ActivityNodeData).name || n.id} ({n.id})
              </option>
            ))}
        </select>
      </Field>

      <div className="alert alert-info text-xs">
        {/* daisyUI .alert is a grid: without this wrapper every text/<code> run of the sentence becomes its own column */}
        <p className="min-w-0">
          <Trans
            i18nKey="forms.hints.internalFollowupRouting"
            ns="workflowBuilder"
            components={[<span key="0" />, <code key="1" className="font-mono" />]}
          />
        </p>
      </div>
    </form>
  );
}
