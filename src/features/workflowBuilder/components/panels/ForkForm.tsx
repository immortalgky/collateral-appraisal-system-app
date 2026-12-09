import { useEffect } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { ValidationText } from '@/shared/components/form/ValidationText';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { Field } from './Field';
import { WithInsertVariable } from './WithInsertVariable';
import { forkFormSchema, type ForkFormValues } from '../../schemas';
import { forkToForm, formToFork, newBranchId } from '../../mappers/fork';
import type { ActivityNodeData } from '../../adapters/toReactFlow';
import type { ForkProperties } from '../../types';
import { FORK_TYPES } from '../../types';

interface Props {
  nodeId: string;
}

export function ForkForm({ nodeId }: Props) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const updateActivityData = useWorkflowStore(s => s.updateActivityData);

  const node = nodes.find(n => n.id === nodeId);
  const data = node?.data as ActivityNodeData | undefined;
  const props = data?.properties as ForkProperties | undefined;

  const {
    register,
    getValues,
    reset,
    trigger,
    control,
    formState: { errors },
  } = useForm<ForkFormValues>({
    resolver: zodResolver(forkFormSchema),
    mode: 'onChange',
    defaultValues: forkToForm(data, props),
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'branches' });
  const forkType = useWatch({ control, name: 'forkType' });
  const branches = useWatch({ control, name: 'branches' });

  // `revision` = the document changed outside this form (undo/redo/reconnect/load)
  const revision = useWorkflowStore(s => s.revision);
  useEffect(() => {
    if (data) reset(forkToForm(data, props));
    // Surface required-field errors immediately for the freshly selected node.
    // trigger() only validates — no commit, so the document is not marked dirty.
    void trigger();
  }, [nodeId, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  // Commit every change regardless of validity; required-ness is enforced by the
  // graph lint at publish, not by blocking typing.
  const commit = () => updateActivityData(nodeId, formToFork(getValues(), props));

  if (!data) return null;

  return (
    <form onChange={commit} className="flex flex-col gap-4">
      <div className="badge badge-secondary gap-1 text-xs">{t('forms.badges.fork')}</div>

      <Field label={t('forms.fields.name')} error={errors.name?.message}>
        <input {...register('name')} className="input input-bordered input-sm w-full" />
      </Field>

      <Field label={t('forms.fields.description')}>
        <textarea
          {...register('description')}
          className="textarea textarea-bordered textarea-sm w-full"
          rows={2}
        />
      </Field>

      <Field label={t('forms.fields.forkType')} hint={t(`forms.hints.forkType.${forkType}`)}>
        <select {...register('forkType')} className="select select-bordered select-sm w-full">
          {FORK_TYPES.map(type => (
            <option key={type} value={type}>
              {t(`forms.forkTypes.${type}`)}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label={t('forms.fields.maxConcurrency')}
        hint={t('forms.hints.maxConcurrency')}
        error={errors.maxConcurrency?.message}
      >
        <input
          {...register('maxConcurrency')}
          type="number"
          min={1}
          className="input input-bordered input-sm w-full"
        />
      </Field>

      <div className="divider text-xs">{t('forms.sections.branches')}</div>
      <p className="text-[10px] text-base-content/60">{t('forms.hints.branches')}</p>

      {fields.map((field, index) => (
        <div key={field.id} className="flex flex-col gap-2 rounded-lg border border-base-300 p-2">
          <div className="flex items-center gap-2">
            <input
              {...register(`branches.${index}.name`)}
              className="input input-bordered input-sm flex-1"
              placeholder={t('forms.placeholders.branchNameHint')}
            />
            <span className="font-mono text-[10px] text-base-content/60">
              {branches?.[index]?.id}
            </span>
            <button
              type="button"
              onClick={() => {
                remove(index);
                commit();
              }}
              className="btn btn-ghost btn-sm text-error"
              aria-label={t('forms.buttons.removeBranch')}
            >
              ✕
            </button>
          </div>
          {errors.branches?.[index]?.name && (
            <span className="text-[10px] text-error">
              <ValidationText message={errors.branches[index]?.name?.message} />
            </span>
          )}
          {forkType === 'conditional' && (
            <WithInsertVariable>
              <input
                {...register(`branches.${index}.condition`)}
                className="input input-bordered input-xs w-full"
                placeholder={t('forms.placeholders.branchConditionHint')}
              />
            </WithInsertVariable>
          )}
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-base-content/60">{t('forms.fields.priority')}</span>
            <input
              {...register(`branches.${index}.priority`)}
              type="number"
              min={0}
              className="input input-bordered input-xs w-20"
            />
            {errors.branches?.[index]?.priority && (
              <span className="text-[10px] text-error">
                <ValidationText message={errors.branches[index]?.priority?.message} />
              </span>
            )}
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() => {
          append({
            id: newBranchId(getValues('branches')),
            name: '',
            condition: '',
            priority: '',
          });
          setTimeout(commit, 0);
        }}
        className="btn btn-ghost btn-sm"
      >
        {t('forms.buttons.addBranch')}
      </button>
    </form>
  );
}
