import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { makeTransitionFormSchema, type TransitionFormValues } from '../../schemas';
import { TransitionType } from '../../types';
import { VARIABLE_HINTS_ID } from './VariableHints';
import { WithInsertVariable } from './WithInsertVariable';
import {
  buildCondition,
  isBuilderRepresentable,
  looksLikeText,
  parseCondition,
  type ConditionParts,
} from '../../utils/conditionBuilder';

interface TransitionFormProps {
  edgeId: string;
}

const TRANSITION_TYPES = Object.values(TransitionType);

function getEdgeType(data: Record<string, unknown> | undefined): TransitionType {
  const t = (data?.type as string) ?? (data?.Type as string);
  return (TRANSITION_TYPES as string[]).includes(t) ? (t as TransitionType) : 'Normal';
}

function getEdgeCondition(data: Record<string, unknown> | undefined): string | null {
  if (!data) return null;
  return (data.condition as string) ?? (data.Condition as string) ?? null;
}

/** The single-clause builder cannot represent `a == 1 && b == 2`; such strings stay raw. */
const isCompound = (condition: string | null | undefined) => /&&|\|\|/.test(condition ?? '');

/** Raw text only: compound, or any single expression the builder would rewrite (`!isUrgent`). */
const needsRaw = (condition: string | null | undefined) =>
  isCompound(condition) || !isBuilderRepresentable(condition);

export function TransitionForm({ edgeId }: TransitionFormProps) {
  const { t } = useTranslation('workflowBuilder');
  const edges = useWorkflowStore(s => s.edges);
  const nodes = useWorkflowStore(s => s.nodes);
  const updateTransition = useWorkflowStore(s => s.updateTransition);

  const edge = edges.find(e => e.id === edgeId);
  const edgeData = edge?.data as Record<string, unknown> | undefined;
  const sourceNode = edge ? nodes.find(n => n.id === edge.source) : null;
  const targetNode = edge ? nodes.find(n => n.id === edge.target) : null;

  const [isRawMode, setIsRawMode] = useState(() => needsRaw(getEdgeCondition(edgeData)));

  const { register, reset, watch, setValue, getValues } = useForm<TransitionFormValues>({
    resolver: zodResolver(makeTransitionFormSchema()),
    defaultValues: {
      type: getEdgeType(edgeData),
      condition: getEdgeCondition(edgeData),
    },
  });

  const watchType = watch('type');
  const watchCondition = watch('condition');
  const compound = isCompound(watchCondition);
  const rawOnly = needsRaw(watchCondition);
  // The mode comes from isRawMode alone (set on mount and on edge/revision change); what is typed
  // never flips it. rawOnly only blocks the switch back from raw to the builder.
  const rawMode = isRawMode;

  // Reset form when edge changes
  // `revision` = the document changed outside this form (undo/redo/reconnect/load)
  const revision = useWorkflowStore(s => s.revision);
  useEffect(() => {
    const data = edge?.data as Record<string, unknown> | undefined;
    const condition = getEdgeCondition(data);
    reset({ type: getEdgeType(data), condition });
    setIsRawMode(needsRaw(condition));
  }, [edgeId, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = () => {
    const values = getValues();
    updateTransition(edgeId, {
      condition: values.type === 'Normal' ? null : values.condition,
      type: values.type,
    });
  };

  if (!edge) return null;

  const sourceName = sourceNode?.data
    ? ((sourceNode.data as Record<string, unknown>).name as string)
    : edge.source;
  const targetName = targetNode?.data
    ? ((targetNode.data as Record<string, unknown>).name as string)
    : edge.target;

  return (
    <form onChange={commit} className="flex flex-col gap-4">
      {/* Connection info */}
      <div className="rounded-lg bg-base-200 p-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-medium">{t('forms.connection.from')}</span>
          <span className="badge badge-sm">{sourceName}</span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <span className="font-medium">{t('forms.connection.to')}</span>
          <span className="badge badge-sm">{targetName}</span>
        </div>
      </div>

      {/* Type */}
      <div className="form-control">
        <label className="label">
          <span className="label-text text-xs font-medium">{t('forms.fields.transitionType')}</span>
        </label>
        <select
          value={watchType}
          className="select select-bordered select-sm w-full"
          onChange={e => {
            const val = e.target.value as TransitionType;
            setValue('type', val);
            if (val === 'Normal') {
              setValue('condition', null);
            }
            commit();
          }}
        >
          <option value="Normal">{t('forms.transitionTypes.normal')}</option>
          <option value="Conditional">{t('forms.transitionTypes.conditional')}</option>
          <option value="Exception">{t('forms.transitionTypes.exception')}</option>
          <option value="Timeout">{t('forms.transitionTypes.timeout')}</option>
        </select>
      </div>

      {/* Condition */}
      {watchType !== 'Normal' && (
        <div className="form-control">
          <div className="flex items-center justify-between">
            <label className="label">
              <span className="label-text text-xs font-medium">{t('forms.fields.condition')}</span>
            </label>
            <button
              type="button"
              onClick={() => setIsRawMode(!isRawMode)}
              className="btn btn-ghost btn-xs"
              disabled={rawMode && rawOnly}
              title={compound ? t('forms.hints.compoundCondition') : undefined}
            >
              {rawMode ? t('forms.buttons.builderMode') : t('forms.buttons.rawMode')}
            </button>
          </div>

          {rawMode ? (
            <>
              <WithInsertVariable>
                <textarea
                  {...register('condition')}
                  className="textarea textarea-bordered textarea-sm w-full font-mono text-xs"
                  rows={3}
                  placeholder={t('forms.placeholders.decisionBuilderConditionHint')}
                />
              </WithInsertVariable>
              {compound && (
                <span className="mt-1 text-[10px] text-base-content/60">
                  {t('forms.hints.compoundCondition')}
                </span>
              )}
            </>
          ) : (
            <ConditionBuilder
              key={`${edgeId}-${revision}`}
              // seeded from the document, not the form: the form still holds the previous edge's
              // (or the pre-undo) value until the reset effect has run
              value={getEdgeCondition(edgeData) ?? ''}
              onChange={val => {
                setValue('condition', val);
                commit();
              }}
            />
          )}
        </div>
      )}
    </form>
  );
}

interface ConditionBuilderProps {
  value: string;
  onChange: (value: string) => void;
}

/**
 * The three parts live in local state: `buildCondition` is '' until variable and value are both
 * set, so deriving them from the committed string would wipe the first keystroke. The parent
 * remounts this (key) when the document changes from outside the form.
 */
function ConditionBuilder({ value, onChange }: ConditionBuilderProps) {
  const { t } = useTranslation('workflowBuilder');
  const [parts, setParts] = useState(() => parseCondition(value));
  const update = (patch: Partial<ConditionParts>) => {
    const next = { ...parts, ...patch };
    setParts(next);
    onChange(buildCondition(next.variable, next.operator, next.value, next.quoted));
  };

  // The panel is ~300px wide: variable on its own row, operator + value share the next one
  return (
    <div className="flex flex-col gap-2">
      <input
        className="input input-bordered input-sm w-full"
        list={VARIABLE_HINTS_ID}
        placeholder={t('forms.placeholders.conditionBuilderVariableHint')}
        value={parts.variable}
        onChange={e => update({ variable: e.target.value })}
      />
      <div className="flex gap-2">
        <select
          className="select select-bordered select-sm w-20 shrink-0"
          value={parts.operator}
          onChange={e => update({ operator: e.target.value })}
        >
          <option value="==">=</option>
          <option value="!=">!=</option>
          <option value=">">{'>'}</option>
          <option value="<">{'<'}</option>
          <option value=">=">{'>='} </option>
          <option value="<=">{'<='}</option>
        </select>
        <input
          className="input input-bordered input-sm min-w-0 flex-1"
          list={VARIABLE_HINTS_ID}
          placeholder={t('forms.placeholders.conditionBuilderValueHint')}
          value={parts.value}
          onChange={e => update({ value: e.target.value })}
        />
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-xs">
        <input
          type="checkbox"
          className="checkbox checkbox-xs"
          checked={parts.quoted ?? (parts.value !== '' && looksLikeText(parts.value))}
          onChange={e => update({ quoted: e.target.checked })}
        />
        {t('forms.fields.conditionValueAsText')}
      </label>
    </div>
  );
}
