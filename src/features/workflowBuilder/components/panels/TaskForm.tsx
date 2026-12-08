import { useEffect } from 'react';
import { useForm, useFieldArray, useWatch, type Control, type FieldValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { ValidationText } from '@/shared/components/form/ValidationText';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { ActivityNameLockHint, useActivityNameLock } from './ActivityNameLock';
import { useOutcomeRename } from '../../hooks/useOutcomeRename';
import { AssignmentCrossLinks } from './AssignmentCrossLinks';
import { Field } from './Field';
import { StrategyList } from './StrategyList';
import { TaskDecisionValue } from './TaskDecisionValue';
import { VARIABLE_HINTS_ID } from './VariableHints';
import { WithInsertVariable } from './WithInsertVariable';
import { taskFormSchema, type TaskFormValues } from '../../schemas';
import { formToTask, taskToForm } from '../../mappers/task';
import type { ActivityNodeData } from '../../adapters/toReactFlow';
import type { TaskProperties } from '../../types';

interface TaskFormProps {
  nodeId: string;
}

export function TaskForm({ nodeId }: TaskFormProps) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const updateActivityData = useWorkflowStore(s => s.updateActivityData);

  const node = nodes.find(n => n.id === nodeId);
  const data = node?.data as ActivityNodeData | undefined;
  const props = data?.properties as TaskProperties | undefined;
  // Published: the name keys running configuration (display `name` can still change)
  const nameLock = useActivityNameLock(nodeId, props?.activityName);

  const movementOptions = [
    { value: 'F', label: t('forms.movements.forward') },
    { value: 'B', label: t('forms.movements.backward') },
    { value: 'C', label: t('forms.movements.complete') },
  ];

  const {
    register,
    getValues,
    setValue,
    reset,
    trigger,
    control,
    formState: { errors },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    mode: 'onChange',
    defaultValues: taskToForm(data, props),
  });

  const {
    fields: decisionFields,
    append: appendDecision,
    remove: removeDecision,
  } = useFieldArray({ control, name: 'decisionConditions' });
  // Renaming a decision key (on blur) moves its handle and rewrites `decision == 'old'` on its edges
  const rename = useOutcomeRename(nodeId, () => getValues('decisionConditions').map(d => d.key));
  const [
    taskType,
    watchedInitial,
    watchedRevisit,
    assignee,
    assigneeVariable,
    assignedTypeVariable,
    sameAs,
  ] = useWatch({
    control,
    name: [
      'taskType',
      'initialAssignmentStrategies',
      'revisitAssignmentStrategies',
      'assignee',
      'assigneeVariable',
      'assignedTypeVariable',
      'sameAssigneeAsActivity',
    ],
  });
  // only decides which extra fields show; the cross-links show the two orders separately
  const strategies = Array.from(new Set([...(watchedInitial ?? []), ...(watchedRevisit ?? [])]));
  const uses = (strategy: string, value?: string) => strategies.includes(strategy) || !!value;
  const otherActivities = nodes.filter(n => n.id !== nodeId);

  const {
    fields: actionFields,
    append: appendAction,
    remove: removeAction,
  } = useFieldArray({ control, name: 'actions' });

  const {
    fields: mappingFields,
    append: appendMapping,
    remove: removeMapping,
  } = useFieldArray({ control, name: 'inputMappings' });

  const {
    fields: outputFields,
    append: appendOutput,
    remove: removeOutput,
  } = useFieldArray({ control, name: 'outputMappings' });

  // `revision` = the document changed outside this form (undo/redo/reconnect/load)
  const revision = useWorkflowStore(s => s.revision);
  useEffect(() => {
    if (data && props) {
      reset(taskToForm(data, props));
    }
    // Surface required-field errors immediately for the freshly selected node.
    // trigger() only validates — no commit, so the document is not marked dirty.
    void trigger();
  }, [nodeId, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  // Commit every change regardless of validity; required-ness is enforced by the
  // graph lint at publish, not by blocking typing.
  const commit = () => updateActivityData(nodeId, formToTask(getValues(), props));

  if (!data) return null;

  return (
    <form onChange={commit} className="flex flex-col gap-4">
      <div className="badge badge-primary gap-1 text-xs">{t('forms.badges.taskActivity')}</div>

      {/* Basic info */}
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
          <span className="label-text text-xs font-medium">{t('forms.fields.activityName')}</span>
        </label>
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
        {nameLock.lockedName !== undefined && (
          <p className="mt-1 text-[10px] text-base-content/60">
            <ActivityNameLockHint
              lock={nameLock}
              onRestore={name => {
                // a name equal to the id is "no activityName": the key is left out
                setValue('activityName', name === nodeId ? '' : name, { shouldValidate: true });
                commit();
              }}
            />
          </p>
        )}
        {errors.activityName && (
          <div className="label">
            <span className="label-text-alt text-error">
              <ValidationText message={errors.activityName.message} />
            </span>
          </div>
        )}
      </div>

      <Field
        label={t('forms.fields.taskType')}
        hint={taskType === 'system' ? t('forms.hints.systemTask') : undefined}
      >
        <select {...register('taskType')} className="select select-bordered select-sm w-full">
          <option value="human">{t('forms.taskTypes.human')}</option>
          <option value="system">{t('forms.taskTypes.system')}</option>
        </select>
      </Field>

      {taskType !== 'system' && (
        <>
          {/* Assignment */}
          <div className="divider text-xs">{t('forms.sections.assignment')}</div>

          <Field label={t('forms.fields.assigneeRole')}>
            <input
              {...register('assigneeRole')}
              className="input input-bordered input-sm w-full"
              placeholder={t('forms.placeholders.assigneeRoleHint')}
            />
          </Field>

          <Field label={t('forms.fields.assigneeGroup')} error={errors.assigneeGroup?.message}>
            <input
              {...register('assigneeGroup')}
              className="input input-bordered input-sm w-full"
              placeholder={t('forms.placeholders.assigneeGroupHint')}
            />
          </Field>

          <Field label={t('forms.fields.initialAssignmentStrategy')}>
            <StrategyList
              control={control as unknown as Control<FieldValues>}
              name="initialAssignmentStrategies"
              onCommit={commit}
            />
          </Field>

          <Field label={t('forms.fields.revisitAssignmentStrategy')}>
            <StrategyList
              control={control as unknown as Control<FieldValues>}
              name="revisitAssignmentStrategies"
              onCommit={commit}
            />
          </Field>

          {uses('manual', assignee) && (
            <Field label={t('forms.fields.assignee')} hint={t('forms.hints.assignee')}>
              <input {...register('assignee')} className="input input-bordered input-sm w-full" />
            </Field>
          )}

          {uses('variable_assignee', assigneeVariable) && (
            <Field label={t('forms.fields.assigneeVariable')}>
              <input
                {...register('assigneeVariable')}
                list={VARIABLE_HINTS_ID}
                className="input input-bordered input-sm w-full"
                placeholder={t('forms.placeholders.assigneeVariableHint')}
              />
            </Field>
          )}

          {uses('variable_assignee', assignedTypeVariable) && (
            <Field
              label={t('forms.fields.assignedTypeVariable')}
              hint={t('forms.hints.assignedTypeVariable')}
            >
              <input
                {...register('assignedTypeVariable')}
                list={VARIABLE_HINTS_ID}
                className="input input-bordered input-sm w-full"
              />
            </Field>
          )}

          {uses('same_assignee_as_activity', sameAs) && (
            <Field
              label={t('forms.fields.sameAssigneeAsActivity')}
              hint={t('forms.hints.sameAssigneeAsActivity')}
            >
              <select
                {...register('sameAssigneeAsActivity')}
                className="select select-bordered select-sm w-full"
              >
                <option value="">{t('forms.placeholders.selectActivity')}</option>
                {otherActivities.map(n => (
                  <option key={n.id} value={n.id}>
                    {(n.data as ActivityNodeData).name || n.id} ({n.id})
                  </option>
                ))}
              </select>
            </Field>
          )}
        </>
      )}

      {/* Timeout */}
      <div className="form-control">
        <label className="label">
          <span className="label-text text-xs font-medium">
            {t('forms.fields.timeoutDuration')}
          </span>
        </label>
        <input
          {...register('timeoutDuration')}
          className="input input-bordered input-sm w-full"
          placeholder={t('forms.placeholders.timeoutDurationHint')}
        />
        {errors.timeoutDuration && (
          <div className="label">
            <span className="label-text-alt text-error">
              <ValidationText message={errors.timeoutDuration.message} />
            </span>
          </div>
        )}
      </div>

      {/* Required Roles */}
      <Field label={t('forms.fields.requiredRoles')} hint={t('forms.hints.commaSeparated')}>
        <input
          {...register('requiredRolesText')}
          className="input input-bordered input-sm w-full"
        />
      </Field>

      {/* Decision Conditions */}
      <AssignmentCrossLinks
        activityId={nodeId}
        initial={watchedInitial ?? []}
        revisit={watchedRevisit ?? []}
      />

      <div className="divider text-xs">{t('forms.sections.decisionConditions')}</div>

      <div className="flex flex-col gap-2">
        {decisionFields.map((field, index) => (
          <div key={field.id} className="flex flex-col gap-1">
            <div className="flex gap-2">
              <input
                {...register(`decisionConditions.${index}.key`, {
                  // a clash is an error on the row that came second, whichever row was edited
                  onChange: () => void trigger('decisionConditions'),
                })}
                className="input input-bordered input-xs flex-1"
                placeholder={t('forms.placeholders.decisionNameHint')}
                {...rename(index, commit)}
              />
              <TaskDecisionValue
                nodeId={nodeId}
                index={index}
                control={control}
                register={register}
                setValue={setValue}
              />
              <button
                type="button"
                onClick={() => {
                  removeDecision(index);
                  commit();
                }}
                className="btn btn-ghost btn-xs text-error"
              >
                ✕
              </button>
            </div>
            {(errors.decisionConditions?.[index]?.key ||
              errors.decisionConditions?.[index]?.value) && (
              <span className="text-[10px] text-error">
                <ValidationText
                  message={
                    errors.decisionConditions?.[index]?.key?.message ??
                    errors.decisionConditions?.[index]?.value?.message
                  }
                />
              </span>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            appendDecision({ key: '', value: '' });
            setTimeout(commit, 0);
          }}
          className="btn btn-ghost btn-xs text-(--palette-primary-text)"
        >
          {t('forms.buttons.addDecision')}
        </button>
      </div>

      {/* Actions */}
      <div className="divider text-xs">{t('forms.sections.actions')}</div>

      <div className="flex flex-col gap-3">
        {actionFields.map((field, index) => (
          <div key={field.id} className="border border-base-300 rounded-lg p-2 flex flex-col gap-2">
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="label py-0">
                  <span className="label-text text-xs">{t('forms.actionFields.value')}</span>
                </label>
                <input
                  {...register(`actions.${index}.value`)}
                  className="input input-bordered input-xs w-full"
                  placeholder={t('forms.placeholders.actionValueHint')}
                />
              </div>
              <div className="flex-1">
                <label className="label py-0">
                  <span className="label-text text-xs">{t('forms.actionFields.label')}</span>
                </label>
                <input
                  {...register(`actions.${index}.label`)}
                  className="input input-bordered input-xs w-full"
                  placeholder={t('forms.placeholders.actionLabelHint')}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  removeAction(index);
                  commit();
                }}
                className="btn btn-ghost btn-xs text-error self-end"
              >
                ✕
              </button>
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="label py-0">
                  <span className="label-text text-xs">
                    {t('forms.actionFields.assignmentMode')}
                  </span>
                </label>
                <select
                  {...register(`actions.${index}.assignmentMode`)}
                  className="select select-bordered select-xs w-full"
                >
                  <option value="system">{t('forms.assignmentModes.system')}</option>
                  <option value="user">{t('forms.assignmentModes.user')}</option>
                </select>
              </div>
              <div className="flex-1">
                <label className="label py-0">
                  <span className="label-text text-xs">{t('forms.actionFields.movement')}</span>
                </label>
                <select
                  {...register(`actions.${index}.movement`)}
                  className="select select-bordered select-xs w-full"
                >
                  {movementOptions.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="label py-0">
                <span className="label-text text-xs">{t('forms.actionFields.condition')}</span>
              </label>
              <WithInsertVariable>
                <input
                  {...register(`actions.${index}.condition`)}
                  className="input input-bordered input-xs w-full"
                  placeholder={t('forms.placeholders.actionConditionHint')}
                />
              </WithInsertVariable>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            appendAction({
              value: '',
              label: '',
              assignmentMode: 'system',
              movement: 'F',
              condition: '',
            });
            setTimeout(commit, 0);
          }}
          className="btn btn-ghost btn-xs text-(--palette-primary-text)"
        >
          {t('forms.buttons.addAction')}
        </button>
      </div>

      {/* Additional Options */}
      <div className="divider text-xs">{t('forms.sections.additionalOptions')}</div>

      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            {...register('canRaiseFollowup')}
            className="checkbox checkbox-primary checkbox-xs"
          />
          <span className="text-xs">{t('forms.checkboxes.canRaiseFollowup')}</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            {...register('canRaiseQuotation')}
            className="checkbox checkbox-primary checkbox-xs"
          />
          <span className="text-xs">{t('forms.checkboxes.canRaiseQuotation')}</span>
        </label>
      </div>

      {/* Team Assignment */}
      <div className="divider text-xs">{t('forms.sections.teamAssignment')}</div>

      <div className="form-control">
        <label className="label">
          <span className="label-text text-xs font-medium">{t('forms.fields.teamIdVariable')}</span>
        </label>
        <input
          {...register('teamIdVariable')}
          list={VARIABLE_HINTS_ID}
          className="input input-bordered input-sm w-full"
          placeholder={t('forms.placeholders.teamIdVariableHint')}
        />
      </div>

      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          {...register('teamConstrained')}
          className="checkbox checkbox-primary checkbox-xs"
        />
        <span className="text-xs">{t('forms.fields.teamConstrained')}</span>
      </label>

      <Field
        label={t('forms.fields.excludeAssigneesFrom')}
        hint={t('forms.hints.excludeAssigneesFrom')}
      >
        <input
          {...register('excludeAssigneesFromText')}
          className="input input-bordered input-sm w-full"
        />
      </Field>

      {/* Input Mappings */}
      <div className="divider text-xs">{t('forms.sections.inputMappings')}</div>

      <div className="flex flex-col gap-2">
        {mappingFields.map((field, index) => (
          <div key={field.id} className="flex flex-col gap-1">
            <div className="flex gap-2">
              <input
                {...register(`inputMappings.${index}.key`, {
                  // a clash is an error on the row that came second, whichever row was edited
                  onChange: () => void trigger('inputMappings'),
                })}
                className="input input-bordered input-xs flex-1"
                placeholder={t('forms.placeholders.inputMappingKeyHint')}
                onBlur={commit}
              />
              <input
                {...register(`inputMappings.${index}.value`)}
                list={VARIABLE_HINTS_ID}
                className="input input-bordered input-xs flex-[2]"
                placeholder={t('forms.placeholders.inputMappingValueHint')}
              />
              <button
                type="button"
                onClick={() => {
                  removeMapping(index);
                  commit();
                }}
                className="btn btn-ghost btn-xs text-error"
              >
                ✕
              </button>
            </div>
            {errors.inputMappings?.[index]?.key && (
              <span className="text-[10px] text-error">
                <ValidationText message={errors.inputMappings[index]?.key?.message} />
              </span>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            appendMapping({ key: '', value: '' });
            setTimeout(commit, 0);
          }}
          className="btn btn-ghost btn-xs text-(--palette-primary-text)"
        >
          {t('forms.buttons.addMapping')}
        </button>
      </div>
      {/* Output Mappings */}
      <div className="divider text-xs">{t('forms.sections.outputMappings')}</div>

      <div className="flex flex-col gap-2">
        {outputFields.map((field, index) => (
          <div key={field.id} className="flex flex-col gap-1">
            <div className="flex gap-2">
              <input
                {...register(`outputMappings.${index}.key`, {
                  // a clash is an error on the row that came second, whichever row was edited
                  onChange: () => void trigger('outputMappings'),
                })}
                className="input input-bordered input-xs flex-1"
                placeholder={t('forms.placeholders.outputMappingKeyHint')}
                onBlur={commit}
              />
              <input
                {...register(`outputMappings.${index}.value`)}
                list={VARIABLE_HINTS_ID}
                className="input input-bordered input-xs flex-[2]"
                placeholder={t('forms.placeholders.outputMappingValueHint')}
              />
              <button
                type="button"
                onClick={() => {
                  removeOutput(index);
                  commit();
                }}
                className="btn btn-ghost btn-xs text-error"
              >
                ✕
              </button>
            </div>
            {errors.outputMappings?.[index]?.key && (
              <span className="text-[10px] text-error">
                <ValidationText message={errors.outputMappings[index]?.key?.message} />
              </span>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            appendOutput({ key: '', value: '' });
            setTimeout(commit, 0);
          }}
          className="btn btn-ghost btn-xs text-(--palette-primary-text)"
        >
          {t('forms.buttons.addOutputMapping')}
        </button>
      </div>
    </form>
  );
}
