import { useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { ValidationText } from '@/shared/components/form/ValidationText';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { WithInsertVariable } from './WithInsertVariable';
import { hasDuplicateKeys } from '../../mappers/shared';
import { useOutcomeRename } from '../../hooks/useOutcomeRename';
import { routingFormSchema, type RoutingFormValues } from '../../schemas';
import type { ActivityNodeData } from '../../adapters/toReactFlow';
import type { RoutingProperties } from '../../types';

interface RoutingFormProps {
  nodeId: string;
}

function recordToArray(record: Record<string, string>): { key: string; value: string }[] {
  return Object.entries(record).map(([key, value]) => ({ key, value }));
}

function arrayToRecord(arr: { key: string; value: string }[]): Record<string, string> {
  const record: Record<string, string> = {};
  for (const { key, value } of arr) {
    if (key) record[key] = value;
  }
  return record;
}

export function RoutingForm({ nodeId }: RoutingFormProps) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const updateActivityData = useWorkflowStore(s => s.updateActivityData);

  const node = nodes.find(n => n.id === nodeId);
  const data = node?.data as ActivityNodeData | undefined;
  const props = data?.properties as RoutingProperties | undefined;

  const {
    register,
    getValues,
    setValue,
    reset,
    trigger,
    control,
    watch,
    formState: { errors },
  } = useForm<RoutingFormValues>({
    resolver: zodResolver(routingFormSchema),
    mode: 'onChange',
    defaultValues: buildDefaults(data, props),
  });

  const {
    fields: conditionFields,
    append: appendCondition,
    remove: removeCondition,
  } = useFieldArray({ control, name: 'routingConditions' });

  // Renaming a condition key (on blur) moves its handle and rewrites `decision == 'old'` on its edges
  const watchedConditions = watch('routingConditions');
  const rename = useOutcomeRename(
    nodeId,
    () => getValues('routingConditions').map(c => c.key),
    (oldKey, newKey) => {
      if (getValues('defaultDecision') === oldKey) setValue('defaultDecision', newKey);
    },
  );

  // `revision` = the document changed outside this form (undo/redo/reconnect/load)
  const revision = useWorkflowStore(s => s.revision);
  useEffect(() => {
    if (data && props) {
      reset(buildDefaults(data, props));
    }
    // Surface required-field errors immediately for the freshly selected node.
    // trigger() only validates — no commit, so the document is not marked dirty.
    void trigger();
  }, [nodeId, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = (values: RoutingFormValues) => {
    updateActivityData(nodeId, {
      name: values.name,
      description: values.description,
      properties: {
        ...(props ?? {}),
        routingConditions: hasDuplicateKeys(values.routingConditions)
          ? (props?.routingConditions ?? {})
          : arrayToRecord(values.routingConditions),
        defaultDecision: values.defaultDecision,
      },
    });
  };

  // Commit every change regardless of validity; required-ness is enforced by the
  // graph lint at publish, not by blocking typing.
  const commit = () => onSubmit(getValues());

  if (!data) return null;

  const conditionKeys = (watchedConditions ?? []).map(c => c.key).filter(Boolean);

  return (
    <form onChange={commit} className="flex flex-col gap-4">
      <div className="badge badge-accent gap-1 text-xs">{t('forms.badges.routingActivity')}</div>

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

      {/* Routing Conditions */}
      <div className="divider text-xs">{t('forms.sections.routingConditions')}</div>

      <div className="flex flex-col gap-2">
        {conditionFields.map((field, index) => (
          <div key={field.id} className="flex flex-col gap-1">
            <div className="flex gap-2">
              <input
                {...register(`routingConditions.${index}.key`, {
                  // a clash is an error on the row that came second, whichever row was edited
                  onChange: () => void trigger('routingConditions'),
                })}
                className="input input-bordered input-xs flex-1"
                placeholder={t('forms.placeholders.routingConditionNameHint')}
                {...rename(index, commit)}
              />
              <WithInsertVariable className="min-w-0 flex-[2]">
                <input
                  {...register(`routingConditions.${index}.value`)}
                  className="input input-bordered input-xs w-full"
                  placeholder={t('forms.placeholders.routingExpressionHint')}
                />
              </WithInsertVariable>
              <button
                type="button"
                onClick={() => {
                  removeCondition(index);
                  commit();
                }}
                className="btn btn-ghost btn-xs text-error"
              >
                ✕
              </button>
            </div>
            {(errors.routingConditions?.[index]?.key ||
              errors.routingConditions?.[index]?.value) && (
              <span className="text-[10px] text-error">
                <ValidationText
                  message={
                    errors.routingConditions?.[index]?.key?.message ??
                    errors.routingConditions?.[index]?.value?.message
                  }
                />
              </span>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            appendCondition({ key: '', value: '' });
            setTimeout(commit, 0);
          }}
          className="btn btn-ghost btn-xs text-(--palette-primary-text)"
        >
          {t('forms.buttons.addCondition')}
        </button>
      </div>

      {/* Default Decision */}
      <div className="form-control">
        <label className="label">
          <span className="label-text text-xs font-medium">{t('forms.fields.condition')}</span>
        </label>
        <select
          {...register('defaultDecision')}
          className="select select-bordered select-sm w-full"
          onChange={e => {
            register('defaultDecision').onChange(e);
            commit();
          }}
        >
          <option value="">{t('forms.defaultDecision.none')}</option>
          {conditionKeys.map(key => (
            <option key={key} value={key}>
              {key}
            </option>
          ))}
        </select>
      </div>
    </form>
  );
}

function buildDefaults(
  data: ActivityNodeData | undefined,
  props: RoutingProperties | undefined,
): RoutingFormValues {
  return {
    name: data?.name ?? '',
    description: data?.description ?? '',
    routingConditions: recordToArray(props?.routingConditions ?? {}),
    defaultDecision: props?.defaultDecision ?? '',
  };
}
