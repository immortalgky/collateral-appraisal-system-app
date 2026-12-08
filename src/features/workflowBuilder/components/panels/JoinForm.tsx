import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { Field } from './Field';
import { joinFormSchema, type JoinFormValues } from '../../schemas';
import { joinToForm, formToJoin } from '../../mappers/join';
import type { ActivityNodeData } from '../../adapters/toReactFlow';
import type { JoinProperties } from '../../types';
import { JOIN_TIMEOUT_ACTIONS, MERGE_STRATEGIES } from '../../types';

interface Props {
  nodeId: string;
}

export function JoinForm({ nodeId }: Props) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const updateActivityData = useWorkflowStore(s => s.updateActivityData);

  const node = nodes.find(n => n.id === nodeId);
  const data = node?.data as ActivityNodeData | undefined;
  const props = data?.properties as JoinProperties | undefined;

  // The Join waits for one Fork; the engine keys it by that Fork's activity id.
  const forkNodes = nodes.filter(n => (n.data as ActivityNodeData).type === 'ForkActivity');

  const {
    register,
    getValues,
    reset,
    trigger,
    control,
    formState: { errors },
  } = useForm<JoinFormValues>({
    resolver: zodResolver(joinFormSchema),
    mode: 'onChange',
    defaultValues: joinToForm(data, props),
  });

  // Only 'all' is supported: every branch opens its human task at once, so a Join that continues
  // after fewer branches would leave the others' tasks orphaned. A stored any/first/majority is
  // still shown (and lints as an error) so it is not silently rewritten.
  const joinType = useWatch({ control, name: 'joinType' });
  const joinTypeOptions: JoinFormValues['joinType'][] =
    joinType === 'all' ? ['all'] : ['all', joinType];

  // `revision` = the document changed outside this form (undo/redo/reconnect/load)
  const revision = useWorkflowStore(s => s.revision);
  useEffect(() => {
    if (data) reset(joinToForm(data, props));
    // Surface required-field errors immediately for the freshly selected node.
    // trigger() only validates — no commit, so the document is not marked dirty.
    void trigger();
  }, [nodeId, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  // Commit every change regardless of validity; required-ness is enforced by the
  // graph lint at publish, not by blocking typing.
  const commit = () => updateActivityData(nodeId, formToJoin(getValues(), props));

  if (!data) return null;

  const currentForkId = props?.forkId ?? '';
  const forkMissing = currentForkId !== '' && !forkNodes.some(n => n.id === currentForkId);

  return (
    <form onChange={commit} className="flex flex-col gap-4">
      <div className="badge badge-success gap-1 text-xs">{t('forms.badges.join')}</div>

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

      <Field
        label={t('forms.fields.forkNode')}
        hint={t('forms.hints.joinFork')}
        error={errors.forkId?.message}
      >
        <select {...register('forkId')} className="select select-bordered select-sm w-full">
          <option value="">{t('forms.placeholders.selectForkNode')}</option>
          {forkMissing && (
            <option value={currentForkId}>
              {t('forms.placeholders.missingFork', { id: currentForkId })}
            </option>
          )}
          {forkNodes.map(fn => (
            <option key={fn.id} value={fn.id}>
              {(fn.data as ActivityNodeData).name || fn.id} ({fn.id})
            </option>
          ))}
        </select>
      </Field>

      <Field label={t('forms.fields.joinType')} hint={t('forms.hints.joinType')}>
        <select {...register('joinType')} className="select select-bordered select-sm w-full">
          {joinTypeOptions.map(type => (
            <option key={type} value={type}>
              {t(`forms.joinTypes.${type}`)}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label={t('forms.fields.timeoutMinutes')}
        hint={t('forms.hints.timeoutMinutes')}
        error={errors.timeoutMinutes?.message}
      >
        <input
          {...register('timeoutMinutes')}
          type="number"
          min={0}
          className="input input-bordered input-sm w-full"
        />
      </Field>

      <Field label={t('forms.fields.mergeStrategy')}>
        <select {...register('mergeStrategy')} className="select select-bordered select-sm w-full">
          {MERGE_STRATEGIES.map(type => (
            <option key={type} value={type}>
              {t(`forms.mergeStrategies.${type}`)}
            </option>
          ))}
        </select>
      </Field>

      <Field label={t('forms.fields.timeoutAction')}>
        <select {...register('timeoutAction')} className="select select-bordered select-sm w-full">
          {JOIN_TIMEOUT_ACTIONS.map(type => (
            <option key={type} value={type}>
              {t(`forms.timeoutActions.${type}`)}
            </option>
          ))}
        </select>
      </Field>
    </form>
  );
}
