import { useState } from 'react';
import {
  useWatch,
  type Control,
  type UseFormRegister,
  type UseFormSetValue,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { TaskFormValues } from '../../schemas';
import { parseTaskDecision, taskDecisionExpression } from '../../utils/conditionBuilder';
import { WithInsertVariable } from './WithInsertVariable';

/**
 * The condition of one Task decision: a picker over the Task's own actions ("when the user
 * clicks P") or, for anything else, the raw expression. The raw box is also a checkbox the user
 * can tick. Nothing is rewritten on load: only a pick writes. A stored expression the picker
 * cannot show (another variable, an action that no longer exists) stays raw and cannot be switched
 * back until it is cleared or matches again, like the transition form's text mode.
 */
export function TaskDecisionValue({
  nodeId,
  index,
  control,
  register,
  setValue,
}: {
  nodeId: string;
  index: number;
  control: Control<TaskFormValues>;
  register: UseFormRegister<TaskFormValues>;
  setValue: UseFormSetValue<TaskFormValues>;
}) {
  const { t } = useTranslation('workflowBuilder');
  const name = `decisionConditions.${index}.value` as const;
  const value = useWatch({ control, name }) ?? '';
  const actions = (useWatch({ control, name: 'actions' }) ?? []).filter(a => a?.value);
  const [wantRaw, setWantRaw] = useState(false);

  const picked = parseTaskDecision(value, nodeId);
  const pickable =
    value.trim() === '' || (picked !== null && actions.some(a => a.value === picked));
  // once the row is raw it stays raw until the user unticks, even while its text is cleared to retype
  if (!pickable && !wantRaw) setWantRaw(true);
  const raw = wantRaw || !pickable;

  return (
    <div className="flex min-w-0 flex-[2] flex-col gap-1">
      {raw ? (
        <WithInsertVariable>
          <input
            {...register(name)}
            className="input input-bordered input-xs w-full"
            placeholder={t('forms.placeholders.conditionHint')}
          />
        </WithInsertVariable>
      ) : (
        <select
          className="select select-bordered select-xs w-full"
          aria-label={t('forms.fields.decisionClicked')}
          value={picked ?? ''}
          onChange={e =>
            setValue(name, e.target.value ? taskDecisionExpression(nodeId, e.target.value) : '', {
              shouldValidate: true,
            })
          }
        >
          <option value="">{t('forms.fields.decisionClicked')}</option>
          {actions.map(a => (
            <option key={a.value} value={a.value}>
              {a.label ? `${a.value} · ${a.label}` : a.value}
            </option>
          ))}
        </select>
      )}
      <label className="flex cursor-pointer items-center gap-1 text-[10px] text-base-content/70">
        <input
          type="checkbox"
          className="checkbox checkbox-xs"
          checked={raw}
          disabled={raw && !pickable}
          onChange={e => setWantRaw(e.target.checked)}
        />
        {t('forms.fields.decisionWriteMyself')}
      </label>
    </div>
  );
}
