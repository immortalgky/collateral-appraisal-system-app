import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { ValidationText } from '@/shared/components/form/ValidationText';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { ifElseFormSchema, type IfElseFormValues } from '../../schemas';
import type { ActivityNodeData } from '../../adapters/toReactFlow';
import type { IfElseProperties } from '../../types';

interface Props {
  nodeId: string;
}

export function IfElseForm({ nodeId }: Props) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const updateActivityData = useWorkflowStore(s => s.updateActivityData);

  const node = nodes.find(n => n.id === nodeId);
  const data = node?.data as ActivityNodeData | undefined;
  const props = data?.properties as IfElseProperties | undefined;

  const {
    register,
    getValues,
    reset,
    trigger,
    formState: { errors },
  } = useForm<IfElseFormValues>({
    resolver: zodResolver(ifElseFormSchema),
    mode: 'onChange',
    defaultValues: {
      name: data?.name ?? '',
      description: data?.description ?? '',
      condition: props?.condition ?? '',
    },
  });

  // `revision` = the document changed outside this form (undo/redo/reconnect/load)
  const revision = useWorkflowStore(s => s.revision);
  useEffect(() => {
    if (data) {
      reset({
        name: data.name,
        description: data.description,
        condition: props?.condition ?? '',
      });
    }
    // Surface required-field errors immediately for the freshly selected node.
    // trigger() only validates — no commit, so the document is not marked dirty.
    void trigger();
  }, [nodeId, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = (values: IfElseFormValues) => {
    updateActivityData(nodeId, {
      name: values.name,
      description: values.description,
      properties: { ...props, condition: values.condition },
    });
  };

  // Commit every change regardless of validity; required-ness is enforced by the
  // graph lint at publish, not by blocking typing.
  const commit = () => onSubmit(getValues());

  if (!data) return null;

  return (
    <form onChange={commit} className="flex flex-col gap-4">
      <div className="badge badge-warning gap-1 text-xs">{t('forms.badges.ifElse')}</div>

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
          <span className="label-text text-xs font-medium">
            {t('forms.fields.conditionExpression')}
          </span>
        </label>
        <textarea
          {...register('condition')}
          className="textarea textarea-bordered textarea-sm w-full font-mono text-xs"
          rows={3}
          placeholder={t('forms.placeholders.conditionExpressionHint')}
        />
        {errors.condition && (
          <div className="label">
            <span className="label-text-alt text-error">
              <ValidationText message={errors.condition.message} />
            </span>
          </div>
        )}
        <p className="mt-1 text-[10px] text-base-content/50">{t('forms.hints.conditionRouting')}</p>
      </div>
    </form>
  );
}
