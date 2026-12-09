import { useEffect } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { ValidationText } from '@/shared/components/form/ValidationText';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { ActivityNameLockHint, useActivityNameLock } from './ActivityNameLock';
import { useOutcomeRename } from '../../hooks/useOutcomeRename';
import { Field } from './Field';
import { WithInsertVariable } from './WithInsertVariable';
import { approvalFormSchema, type ApprovalFormValues } from '../../schemas';
import { DEFAULT_TARGET_VOTE, approvalToForm, formToApproval } from '../../mappers/approval';
import type { ActivityNodeData } from '../../adapters/toReactFlow';
import type { ApprovalProperties } from '../../types';
import { MAJORITY_TYPES, MEMBER_SOURCE_TYPES, QUORUM_TYPES } from '../../types';

interface Props {
  nodeId: string;
}

export function ApprovalForm({ nodeId }: Props) {
  const { t } = useTranslation('workflowBuilder');
  const nodes = useWorkflowStore(s => s.nodes);
  const updateActivityData = useWorkflowStore(s => s.updateActivityData);

  const node = nodes.find(n => n.id === nodeId);
  const data = node?.data as ActivityNodeData | undefined;
  const props = data?.properties as ApprovalProperties | undefined;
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
  } = useForm<ApprovalFormValues>({
    resolver: zodResolver(approvalFormSchema),
    mode: 'onChange',
    defaultValues: approvalToForm(data, props),
  });

  const {
    fields: decisionFields,
    append: appendDecision,
    remove: removeDecision,
  } = useFieldArray({ control, name: 'decisionConditions' });

  const {
    fields: voteMovementFields,
    append: appendVoteMovement,
    remove: removeVoteMovement,
  } = useFieldArray({ control, name: 'voteMovements' });

  const {
    fields: thresholdFields,
    append: appendThreshold,
    remove: removeThreshold,
  } = useFieldArray({ control, name: 'thresholds' });

  // `revision` = the document changed outside this form (undo/redo/reconnect/load)
  const revision = useWorkflowStore(s => s.revision);
  useEffect(() => {
    reset(approvalToForm(data, props));
    // Surface required-field errors immediately for the freshly selected node.
    // trigger() only validates — no commit, so the document is not marked dirty.
    void trigger();
  }, [nodeId, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const [memberSourceType, quorumType, majorityType] = useWatch({
    control,
    name: ['memberSourceType', 'quorumType', 'majorityType'],
  });

  // Commit every change regardless of validity; required-ness is enforced by the
  // graph lint at publish, not by blocking typing.
  const commit = () => updateActivityData(nodeId, formToApproval(getValues(), props));

  // The approving vote and each decision key are outcome ports: renaming one (on blur) moves its
  // handle and rewrites `decision == 'old'` on its edges. route_back and recall_to_meeting are fixed.
  const rename = useOutcomeRename(nodeId, () => [
    // an empty approving vote is the engine's default, so that is the port it names
    getValues('targetVote') || DEFAULT_TARGET_VOTE,
    ...getValues('decisionConditions').map(d => d.key),
  ]);

  if (!data) return null;

  return (
    <form onChange={commit} className="flex flex-col gap-4">
      <div className="badge badge-success gap-1 text-xs">{t('forms.badges.approvalActivity')}</div>

      {/* Name */}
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

      {/* Description */}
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

      {/* Activity Name */}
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
          className={`input input-bordered input-sm w-full ${nameLock.readOnly ? 'bg-base-200' : ''}`}
          placeholder={nodeId}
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
      </div>

      <div className="divider text-xs">{t('forms.sections.memberSource')}</div>

      {/* Source Type */}
      <div className="form-control">
        <label className="label">
          <span className="label-text text-xs font-medium">
            {t('forms.fields.memberSourceType')}
          </span>
        </label>
        <select
          {...register('memberSourceType')}
          className="select select-bordered select-sm w-full"
        >
          {MEMBER_SOURCE_TYPES.map(type => (
            <option key={type} value={type}>
              {t(`forms.memberSourceTypes.${type}`)}
            </option>
          ))}
        </select>
        {errors.memberSourceType && (
          <div className="label">
            <span className="label-text-alt text-error">
              <ValidationText message={errors.memberSourceType.message} />
            </span>
          </div>
        )}
      </div>

      {memberSourceType === 'inline' && (
        <Field
          label={t('forms.fields.members')}
          hint={t('forms.hints.members')}
          error={errors.membersText?.message}
        >
          <input {...register('membersText')} className="input input-bordered input-sm w-full" />
        </Field>
      )}

      {memberSourceType === 'committee' && (
        <Field
          label={t('forms.fields.committeeCode')}
          hint={t('forms.hints.committeeCode')}
          error={errors.committeeCode?.message}
        >
          <input
            {...register('committeeCode')}
            className="input input-bordered input-sm w-full"
            placeholder={t('forms.placeholders.committeeCodeHint')}
          />
        </Field>
      )}

      {/* Threshold-specific fields */}
      {memberSourceType === 'threshold' && (
        <>
          <div className="form-control">
            <label className="label">
              <span className="label-text text-xs font-medium">
                {t('forms.fields.valueExpression')}
              </span>
            </label>
            <WithInsertVariable>
              <input
                {...register('valueExpression')}
                className="input input-bordered input-sm w-full"
                placeholder={t('forms.placeholders.expressionHint')}
              />
            </WithInsertVariable>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium">{t('forms.thresholds.title')}</span>
            {thresholdFields.map((field, index) => (
              <div key={field.id} className="flex gap-2 items-center">
                <input
                  {...register(`thresholds.${index}.committeeCode`)}
                  className="input input-bordered input-xs flex-[2]"
                  placeholder={t('forms.placeholders.committeeCodeHint')}
                  onBlur={commit}
                />
                <input
                  {...register(`thresholds.${index}.maxValue`)}
                  className="input input-bordered input-xs flex-1"
                  placeholder={t('forms.placeholders.maxValueHint')}
                  type="number"
                />
                <button
                  type="button"
                  onClick={() => {
                    removeThreshold(index);
                    commit();
                  }}
                  className="btn btn-ghost btn-xs text-error"
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                appendThreshold({ committeeCode: '', maxValue: '' });
                setTimeout(commit, 0);
              }}
              className="btn btn-ghost btn-xs text-(--palette-primary-text)"
            >
              {t('forms.buttons.addThreshold')}
            </button>
          </div>
        </>
      )}

      {memberSourceType === 'inline' ? (
        <>
          <div className="divider text-xs">{t('forms.sections.quorumMajority')}</div>

          <div className="grid grid-cols-2 gap-2">
            <Field label={t('forms.fields.quorumType')}>
              <select
                {...register('quorumType')}
                className="select select-bordered select-sm w-full"
              >
                <option value="">{t('forms.quorumTypes.all')}</option>
                {QUORUM_TYPES.map(type => (
                  <option key={type} value={type}>
                    {t(`forms.quorumTypes.${type}`)}
                  </option>
                ))}
              </select>
            </Field>
            {quorumType && (
              <Field label={t('forms.fields.quorumValue')} error={errors.quorumValue?.message}>
                <input
                  type="number"
                  {...register('quorumValue')}
                  className="input input-bordered input-sm w-full"
                  min={1}
                />
              </Field>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Field label={t('forms.fields.majorityType')}>
              <select
                {...register('majorityType')}
                className="select select-bordered select-sm w-full"
              >
                {MAJORITY_TYPES.map(type => (
                  <option key={type} value={type}>
                    {t(`forms.majorityTypes.${type}`)}
                  </option>
                ))}
              </select>
            </Field>
            {majorityType === 'FixedCount' && (
              <Field label={t('forms.fields.majorityValue')} error={errors.majorityValue?.message}>
                <input
                  type="number"
                  {...register('majorityValue')}
                  className="input input-bordered input-sm w-full"
                  min={1}
                />
              </Field>
            )}
          </div>

          <Field label={t('forms.fields.targetVote')} hint={t('forms.hints.targetVote')}>
            <input
              {...register('targetVote')}
              className="input input-bordered input-sm w-full"
              {...rename(0, commit)}
            />
          </Field>
        </>
      ) : (
        <p className="text-[10px] text-base-content/60">{t('forms.hints.committeeOwnsQuorum')}</p>
      )}

      <div className="form-control">
        <label className="label">
          <span className="label-text text-xs font-medium">
            {t('forms.fields.timeoutDurationApproval')}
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

      <div className="divider text-xs">{t('forms.sections.voteMovements')}</div>

      <div className="flex flex-col gap-2">
        {voteMovementFields.map((field, index) => (
          <div key={field.id} className="flex flex-col gap-1">
            <div className="flex gap-2">
              <input
                {...register(`voteMovements.${index}.key`, {
                  // a clash is an error on the row that came second, whichever row was edited
                  onChange: () => void trigger('voteMovements'),
                })}
                className="input input-bordered input-xs flex-1"
                placeholder={t('forms.placeholders.voteOptionHint')}
                onBlur={commit}
              />
              <input
                {...register(`voteMovements.${index}.value`)}
                className="input input-bordered input-xs w-16"
                placeholder={t('forms.placeholders.voteMovementHint')}
              />
              <button
                type="button"
                onClick={() => {
                  removeVoteMovement(index);
                  commit();
                }}
                className="btn btn-ghost btn-xs text-error"
              >
                ✕
              </button>
            </div>
            {errors.voteMovements?.[index]?.key && (
              <span className="text-[10px] text-error">
                <ValidationText message={errors.voteMovements[index]?.key?.message} />
              </span>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            appendVoteMovement({ key: '', value: '' });
            setTimeout(commit, 0);
          }}
          className="btn btn-ghost btn-xs text-(--palette-primary-text)"
        >
          {t('forms.buttons.addVoteMovement')}
        </button>
      </div>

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
                {...rename(index + 1, commit)}
              />
              <WithInsertVariable className="min-w-0 flex-[2]">
                <input
                  {...register(`decisionConditions.${index}.value`)}
                  className="input input-bordered input-xs w-full"
                  placeholder={t('forms.placeholders.conditionHint')}
                />
              </WithInsertVariable>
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
            {errors.decisionConditions?.[index]?.key && (
              <span className="text-[10px] text-error">
                <ValidationText message={errors.decisionConditions[index]?.key?.message} />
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
    </form>
  );
}
