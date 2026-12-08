import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { ValidationText } from '@/shared/components/form/ValidationText';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { dynamicPropertyFormSchema, type DynamicPropertyFormValues } from '../../schemas';
import type { ActivityNodeData } from '../../adapters/toReactFlow';
import { useGetActivityTypes } from '../../api';

interface Props {
  nodeId: string;
}

export function DynamicPropertyForm({ nodeId }: Props) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const updateActivityData = useWorkflowStore(s => s.updateActivityData);
  const { data: activityTypes } = useGetActivityTypes();

  const node = nodes.find(n => n.id === nodeId);
  const data = node?.data as ActivityNodeData | undefined;

  const typeDef = activityTypes?.find(at => at.type === data?.type);

  const {
    register,
    getValues,
    reset,
    trigger,
    formState: { errors },
  } = useForm<DynamicPropertyFormValues>({
    resolver: zodResolver(dynamicPropertyFormSchema),
    mode: 'onChange',
    defaultValues: {
      name: data?.name ?? '',
      description: data?.description ?? '',
    },
  });

  // `revision` = the document changed outside this form (undo/redo/reconnect/load)
  const revision = useWorkflowStore(s => s.revision);
  useEffect(() => {
    if (data) {
      reset({ name: data.name, description: data.description });
    }
    // Surface required-field errors immediately for the freshly selected node.
    // trigger() only validates — no commit, so the document is not marked dirty.
    void trigger();
  }, [nodeId, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = (values: DynamicPropertyFormValues) => {
    updateActivityData(nodeId, {
      name: values.name,
      description: values.description,
    });
  };

  // Commit every change regardless of validity; required-ness is enforced by the
  // graph lint at publish, not by blocking typing.
  const commit = () => onSubmit(getValues());

  if (!data) return null;

  return (
    <form onChange={commit} className="flex flex-col gap-4">
      <div className="badge badge-neutral gap-1 text-xs">{typeDef?.name || data.type}</div>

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

      {typeDef?.properties && typeDef.properties.length > 0 && (
        <>
          <div className="divider text-xs">{t('forms.sections.properties')}</div>
          <p className="text-[10px] text-base-content/50">
            {t('forms.hints.dynamicPropertiesCount', { count: typeDef.properties.length })}
          </p>
          <div className="rounded-lg bg-base-200 p-3">
            <pre className="text-[10px] text-base-content/70">
              {JSON.stringify(data.properties, null, 2)}
            </pre>
          </div>
        </>
      )}
    </form>
  );
}
