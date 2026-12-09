import { useEffect, useRef } from 'react';
import {
  useForm,
  useFieldArray,
  useWatch,
  type Control,
  type FieldErrors,
  type FieldValues,
  type UseFormRegister,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { ValidationText } from '@/shared/components/form/ValidationText';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { ActivityNameLockHint, useActivityNameLock } from './ActivityNameLock';
import { Field } from './Field';
import { StrategyList } from './StrategyList';
import { VARIABLE_HINTS_ID } from './VariableHints';
import { fanOutTaskFormSchema, type FanOutTaskFormValues } from '../../schemas';
import {
  fanOutToForm,
  formToFanOut,
  isMissingStageRef,
  missingStageName,
  newStageKey,
} from '../../mappers/fanOut';
import type { ActivityNodeData } from '../../adapters/toReactFlow';
import type { FanOutTaskProperties } from '../../types';

interface Props {
  nodeId: string;
}

type StageOption = { key: string; name: string };
type StageErrors = NonNullable<FieldErrors<FanOutTaskFormValues>['stages']>[number];

/** Fan-out: one task per company in `fanOutVariable`, moving through ordered stages (maker -> checker). */
export function FanOutTaskForm({ nodeId }: Props) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const updateActivityData = useWorkflowStore(s => s.updateActivityData);

  const node = nodes.find(n => n.id === nodeId);
  const data = node?.data as ActivityNodeData | undefined;
  const props = data?.properties as FanOutTaskProperties | undefined;
  // Published: the name keys running configuration (display `name` can still change)
  const nameLock = useActivityNameLock(nodeId, props?.activityName);

  const {
    register,
    getValues,
    setValue,
    reset,
    trigger,
    control,
    formState: { errors },
  } = useForm<FanOutTaskFormValues>({
    resolver: zodResolver(fanOutTaskFormSchema),
    mode: 'onChange',
    defaultValues: fanOutToForm(data, props),
  });

  // The stages the row keys were built from; commits rewrite the store's stages, so keep this one.
  const keyedFrom = useRef(props?.stages);
  const { fields: stageFields, append, remove } = useFieldArray({ control, name: 'stages' });
  const stages = useWatch({ control, name: 'stages' });
  const initialStage = useWatch({ control, name: 'initialStage' });
  const stageOptions = (stages ?? []).map(s => ({ key: s.key, name: s.name }));

  // `revision` = the document changed outside this form (undo/redo/reconnect/load)
  const revision = useWorkflowStore(s => s.revision);
  useEffect(() => {
    if (data) {
      reset(fanOutToForm(data, props));
      keyedFrom.current = props?.stages;
    }
    // Surface required-field errors immediately for the freshly selected node.
    // trigger() only validates — no commit, so the document is not marked dirty.
    void trigger();
  }, [nodeId, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  // Commit every change regardless of validity; required-ness is enforced by the
  // graph lint at publish, not by blocking typing.
  const commit = () =>
    updateActivityData(nodeId, formToFanOut(getValues(), props, keyedFrom.current));

  if (!data) return null;

  return (
    <form onChange={commit} className="flex flex-col gap-4">
      <div className="badge badge-warning gap-1 text-xs">{t('forms.badges.fanOutTask')}</div>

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
        label={t('forms.fields.activityName')}
        hint={
          nameLock.lockedName !== undefined ? (
            <ActivityNameLockHint
              lock={nameLock}
              onRestore={name => {
                // a name equal to the id is "no activityName": the key is left out
                setValue('activityName', name === nodeId ? '' : name, { shouldValidate: true });
                commit();
              }}
            />
          ) : (
            t('forms.hints.fanOutActivityName')
          )
        }
      >
        <input
          {...register('activityName')}
          onBlur={() => {
            // tidy padding when leaving the field, but never rewrite the exact name a published
            // version locked ("Review " stays "Review ")
            const raw = getValues('activityName') ?? '';
            if (raw === nameLock.lockedName || raw === raw.trim()) return;
            setValue('activityName', raw.trim());
            commit();
          }}
          readOnly={nameLock.readOnly}
          placeholder={nodeId}
          className={`input input-bordered input-sm w-full ${nameLock.readOnly ? 'bg-base-200' : ''}`}
        />
      </Field>

      <Field
        label={t('forms.fields.fanOutVariable')}
        hint={t('forms.hints.fanOutVariable')}
        error={errors.fanOutVariable?.message}
      >
        <input
          {...register('fanOutVariable')}
          list={VARIABLE_HINTS_ID}
          className="input input-bordered input-sm w-full"
        />
      </Field>

      <Field label={t('forms.fields.dueAtVariable')} hint={t('forms.hints.dueAtVariable')}>
        <input
          {...register('dueAtVariable')}
          list={VARIABLE_HINTS_ID}
          className="input input-bordered input-sm w-full"
        />
      </Field>

      <Field label={t('forms.fields.onTimeoutComplete')} hint={t('forms.hints.onTimeoutComplete')}>
        <input
          {...register('onTimeoutComplete')}
          className="input input-bordered input-sm w-full"
        />
      </Field>

      {stageFields.length === 0 && (
        <Field label={t('forms.fields.assigneeGroup')} hint={t('forms.hints.fanOutLegacyGroup')}>
          <input
            {...register('assigneeGroup')}
            className="input input-bordered input-sm w-full"
            placeholder="ExtAdmin"
          />
        </Field>
      )}

      <div className="divider text-xs">{t('forms.sections.stages')}</div>
      <p className="text-[10px] text-base-content/60">{t('forms.hints.stages')}</p>

      {stageFields.length > 0 && (
        <Field label={t('forms.fields.initialStage')} hint={t('forms.hints.initialStage')}>
          <select {...register('initialStage')} className="select select-bordered select-sm w-full">
            <option value="">{t('forms.placeholders.firstStage')}</option>
            <StageOptions options={stageOptions} current={initialStage} />
          </select>
        </Field>
      )}

      {stageFields.map((field, index) => (
        <StageCard
          key={field.id}
          index={index}
          control={control}
          register={register}
          error={errors.stages?.[index]}
          stageOptions={stageOptions}
          referencedBy={referencedBy(stages?.[index]?.key ?? '', stages, initialStage, t)}
          onRemove={() => {
            remove(index);
            commit();
          }}
          commit={commit}
        />
      ))}

      <button
        type="button"
        onClick={() => {
          append({
            key: newStageKey(getValues('stages')),
            name: '',
            assigneeGroup: '',
            initialAssignmentStrategies: [],
            revisitAssignmentStrategies: [],
            teamConstrained: false,
            excludeAssigneesFromText: '',
            actions: [],
          });
          setTimeout(commit, 0);
        }}
        className="btn btn-ghost btn-sm"
      >
        {t('forms.buttons.addStage')}
      </button>
    </form>
  );
}

function StageCard({
  index,
  control,
  register,
  error,
  stageOptions,
  referencedBy,
  onRemove,
  commit,
}: {
  index: number;
  control: Control<FanOutTaskFormValues>;
  register: UseFormRegister<FanOutTaskFormValues>;
  error: StageErrors | undefined;
  stageOptions: StageOption[];
  /** What still points at this stage; while non-empty it cannot be removed. */
  referencedBy: string[];
  onRemove: () => void;
  commit: () => void;
}) {
  const { t } = useTranslation('workflowBuilder');
  const {
    fields: actions,
    append,
    remove,
  } = useFieldArray({ control, name: `stages.${index}.actions` });
  const actionTargets = useWatch({ control, name: `stages.${index}.actions` });

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-base-300 p-2">
      <div className="flex gap-2">
        <input
          {...register(`stages.${index}.name`)}
          className="input input-bordered input-sm flex-1"
          placeholder={t('forms.placeholders.stageNameHint')}
        />
        <input
          {...register(`stages.${index}.assigneeGroup`)}
          className="input input-bordered input-sm flex-1"
          placeholder={t('forms.placeholders.assigneeGroupHint')}
        />
        <button
          type="button"
          onClick={onRemove}
          disabled={referencedBy.length > 0}
          className="btn btn-ghost btn-sm text-error"
          aria-label={t('forms.buttons.removeStage')}
        >
          ✕
        </button>
      </div>
      {referencedBy.length > 0 && (
        <span className="text-[10px] text-base-content/60">
          {t('forms.hints.stageReferenced', { refs: referencedBy.join(', ') })}
        </span>
      )}
      {(error?.name || error?.assigneeGroup) && (
        <span className="text-[10px] text-error">
          <ValidationText message={error?.name?.message ?? error?.assigneeGroup?.message} />
        </span>
      )}

      <details className="text-xs">
        <summary className="cursor-pointer text-base-content/70">
          {t('forms.sections.stageAssignment')}
        </summary>
        <div className="mt-2 flex flex-col gap-3">
          <Field label={t('forms.fields.initialAssignmentStrategy')}>
            <StrategyList
              control={control as unknown as Control<FieldValues>}
              name={`stages.${index}.initialAssignmentStrategies`}
              onCommit={commit}
            />
          </Field>
          <Field label={t('forms.fields.revisitAssignmentStrategy')}>
            <StrategyList
              control={control as unknown as Control<FieldValues>}
              name={`stages.${index}.revisitAssignmentStrategies`}
              onCommit={commit}
            />
          </Field>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              {...register(`stages.${index}.teamConstrained`)}
              className="checkbox checkbox-primary checkbox-xs"
            />
            <span className="text-xs">{t('forms.fields.teamConstrained')}</span>
          </label>
          <Field
            label={t('forms.fields.excludeAssigneesFrom')}
            hint={t('forms.hints.excludeAssigneesFrom')}
          >
            <input
              {...register(`stages.${index}.excludeAssigneesFromText`)}
              className="input input-bordered input-xs w-full"
            />
          </Field>
        </div>
      </details>

      <span className="text-xs font-medium">{t('forms.sections.actions')}</span>
      {actions.map((action, i) => (
        <div key={action.id} className="flex flex-col gap-1 rounded border border-base-200 p-1.5">
          <div className="flex gap-1">
            <input
              {...register(`stages.${index}.actions.${i}.value`)}
              className="input input-bordered input-xs flex-1"
              placeholder={t('forms.placeholders.actionValueHint')}
            />
            <input
              {...register(`stages.${index}.actions.${i}.label`)}
              className="input input-bordered input-xs flex-1"
              placeholder={t('forms.placeholders.actionLabelHint')}
            />
            <button
              type="button"
              onClick={() => {
                remove(i);
                commit();
              }}
              className="btn btn-ghost btn-xs text-error"
            >
              ✕
            </button>
          </div>
          <div className="flex gap-1">
            <select
              {...register(`stages.${index}.actions.${i}.to`)}
              className="select select-bordered select-xs flex-1"
              aria-label={t('forms.fields.actionTo')}
            >
              <option value="">{t('forms.placeholders.noNextStage')}</option>
              <StageOptions options={stageOptions} current={actionTargets?.[i]?.to} moveTo />
            </select>
            <input
              {...register(`stages.${index}.actions.${i}.complete`)}
              className="input input-bordered input-xs flex-1"
              placeholder={t('forms.placeholders.completeResultHint')}
            />
          </div>
          {error?.actions?.[i]?.value && (
            <span className="text-[10px] text-error">
              <ValidationText message={error.actions[i]?.value?.message} />
            </span>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() => {
          append({ value: '', label: '', to: '', complete: '' });
          setTimeout(commit, 0);
        }}
        className="btn btn-ghost btn-xs text-(--palette-primary-text)"
      >
        {t('forms.buttons.addAction')}
      </button>
    </div>
  );
}

/** `<option>`s for a stage reference: every stage by key, plus the reference itself when it points nowhere. */
function StageOptions({
  options,
  current,
  moveTo = false,
}: {
  options: StageOption[];
  current: string | undefined;
  moveTo?: boolean;
}) {
  const { t } = useTranslation('workflowBuilder');
  // a reference loaded from JSON to a stage that does not exist: written as "missing:<name>"
  const missingName = current && isMissingStageRef(current) ? missingStageName(current) : undefined;
  return (
    <>
      {missingName !== undefined && (
        <option value={current}>
          {t('forms.placeholders.missingStage', { name: missingName })}
        </option>
      )}
      {options.map(o => {
        const name = o.name || t('forms.placeholders.unnamedStage');
        return (
          <option key={o.key} value={o.key}>
            {moveTo ? t('forms.fields.actionToStage', { stage: name }) : name}
          </option>
        );
      })}
    </>
  );
}

/**
 * What still points at the stage with this row: the initial stage, and every action that moves to
 * it. A referenced stage cannot be removed; the references are changed first.
 */
function referencedBy(
  key: string,
  stages: FanOutTaskFormValues['stages'] | undefined,
  initialStage: string | undefined,
  t: TFunction<'workflowBuilder'>,
): string[] {
  const refs: string[] = [];
  if (initialStage === key) refs.push(t('forms.fields.initialStage'));
  for (const s of stages ?? []) {
    // the stage's own actions go with it: a stage that only loops to itself can be removed
    if (s.key === key) continue;
    for (const a of s.actions ?? []) {
      if (a.to === key)
        refs.push(`${s.name || t('forms.placeholders.unnamedStage')}: ${a.value || '…'}`);
    }
  }
  return refs;
}
