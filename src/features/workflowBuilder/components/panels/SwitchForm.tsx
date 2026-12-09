import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trans, useTranslation } from 'react-i18next';
import { ValidationText } from '@/shared/components/form/ValidationText';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { WithInsertVariable } from './WithInsertVariable';
import { useOutcomeRename } from '../../hooks/useOutcomeRename';
import { switchFormSchema, type SwitchFormValues } from '../../schemas';
import type { ActivityNodeData } from '../../adapters/toReactFlow';
import type { SwitchProperties } from '../../types';

interface Props {
  nodeId: string;
}

export function SwitchForm({ nodeId }: Props) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const updateActivityData = useWorkflowStore(s => s.updateActivityData);

  const node = nodes.find(n => n.id === nodeId);
  const data = node?.data as ActivityNodeData | undefined;
  const props = data?.properties as SwitchProperties | undefined;

  const {
    register,
    getValues,
    reset,
    trigger,
    watch,
    setValue,
    formState: { errors },
  } = useForm<SwitchFormValues>({
    resolver: zodResolver(switchFormSchema),
    mode: 'onChange',
    defaultValues: {
      name: data?.name ?? '',
      description: data?.description ?? '',
      expression: props?.expression ?? '',
      cases: props?.cases ?? [],
    },
  });

  const cases = watch('cases') ?? [];
  // Renaming a case (on blur) moves its handle and rewrites `case == 'old'` on its edges
  const rename = useOutcomeRename(nodeId, () => getValues('cases') ?? []);

  // `revision` = the document changed outside this form (undo/redo/reconnect/load)
  const revision = useWorkflowStore(s => s.revision);
  useEffect(() => {
    if (data) {
      reset({
        name: data.name,
        description: data.description,
        expression: props?.expression ?? '',
        cases: props?.cases ?? [],
      });
    }
    // Surface required-field errors immediately for the freshly selected node.
    // trigger() only validates — no commit, so the document is not marked dirty.
    void trigger();
  }, [nodeId, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = (values: SwitchFormValues) => {
    updateActivityData(nodeId, {
      name: values.name,
      description: values.description,
      properties: { ...props, expression: values.expression, cases: values.cases },
    });
  };

  const appendCase = () => {
    setValue('cases', [...cases, ''], { shouldDirty: true });
  };

  const removeCase = (index: number) => {
    const next = cases.filter((_, i) => i !== index);
    setValue('cases', next, { shouldDirty: true });
    commit();
  };

  // Commit every change regardless of validity; required-ness is enforced by the
  // graph lint at publish, not by blocking typing.
  const commit = () => onSubmit(getValues());

  if (!data) return null;

  return (
    <form onChange={commit} className="flex flex-col gap-4">
      <div className="badge badge-secondary gap-1 text-xs">{t('forms.badges.switch')}</div>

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
          <span className="label-text text-xs font-medium">{t('forms.fields.expression')}</span>
        </label>
        <WithInsertVariable>
          <input
            {...register('expression')}
            className="input input-bordered input-sm w-full font-mono text-xs"
            placeholder={t('forms.placeholders.expressionHint')}
          />
        </WithInsertVariable>
        {errors.expression && (
          <div className="label">
            <span className="label-text-alt text-error">
              <ValidationText message={errors.expression.message} />
            </span>
          </div>
        )}
      </div>

      <div className="divider text-xs">{t('forms.sections.cases')}</div>
      <p className="-mt-2 text-[11px] text-base-content/60">
        <Trans
          i18nKey="forms.hints.switchCases"
          ns="workflowBuilder"
          components={[<span key="0" />, <code key="1" className="font-mono" />]}
        />
      </p>

      {cases.map((_, index) => (
        <div key={index} className="flex gap-2">
          <input
            {...register(`cases.${index}` as const)}
            className="input input-bordered input-sm flex-1 font-mono text-xs"
            placeholder={t('forms.placeholders.caseValueHint')}
            {...rename(index)}
          />
          <button
            type="button"
            onClick={() => removeCase(index)}
            className="btn btn-ghost btn-sm text-error"
          >
            x
          </button>
          {errors.cases?.[index] && (
            <span className="self-center text-[10px] text-error">
              <ValidationText message={errors.cases[index]?.message} />
            </span>
          )}
        </div>
      ))}

      <button type="button" onClick={appendCase} className="btn btn-ghost btn-sm">
        {t('forms.buttons.addCase')}
      </button>
    </form>
  );
}
