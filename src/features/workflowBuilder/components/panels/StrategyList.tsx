import { Controller, type Control, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ASSIGNMENT_STRATEGIES, type AssignmentStrategy } from '../../types';

const LABEL_KEY = {
  started_by: 'startedBy',
  round_robin: 'roundRobin',
  previous_owner: 'previousOwner',
  pool: 'pool',
  variable_assignee: 'variableAssignee',
  manual: 'manual',
  random: 'random',
  workload_based: 'workloadBased',
  supervisor: 'supervisor',
  team_constrained: 'teamConstrained',
  same_assignee_as_activity: 'sameAssigneeAsActivity',
} as const satisfies Record<AssignmentStrategy, string>;

/**
 * The assignment strategies of one activity, in the order the engine tries them: the first one
 * that finds an assignee wins. Rows can be moved and removed; the select adds a strategy that is
 * not in the list yet. The stored value is the same string array (snake_case names), in this order.
 */
export function StrategyList({
  control,
  name,
  onCommit,
}: {
  // loose on purpose: the same list is used for `initial…` and `revisit…`, top level and per stage
  control: Control<FieldValues>;
  name: string;
  /** Buttons raise no `change` event, so the form is told to save. */
  onCommit: () => void;
}) {
  const { t } = useTranslation('workflowBuilder');
  const label = (value: string) => t(`forms.strategies.${LABEL_KEY[value as AssignmentStrategy]}`);
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        const current: string[] = Array.isArray(field.value) ? field.value : [];
        const set = (next: string[]) => {
          field.onChange(next);
          onCommit();
        };
        const move = (from: number, to: number) => {
          const next = [...current];
          next.splice(to, 0, next.splice(from, 1)[0]);
          set(next);
        };
        const addable = ASSIGNMENT_STRATEGIES.filter(v => !current.includes(v));
        return (
          <div className="flex flex-col gap-1">
            <ol className="flex flex-col gap-1">
              {current.map((value, i) => (
                <li
                  key={value}
                  className="flex items-center gap-1 rounded-md border border-base-300 px-2 py-0.5"
                >
                  <span className="w-4 shrink-0 text-xs text-base-content/60">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-xs">{label(value)}</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    aria-label={t('forms.buttons.strategyUp', { strategy: label(value) })}
                    disabled={i === 0}
                    onClick={() => move(i, i - 1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    aria-label={t('forms.buttons.strategyDown', { strategy: label(value) })}
                    disabled={i === current.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs text-error"
                    aria-label={t('forms.buttons.strategyRemove', { strategy: label(value) })}
                    onClick={() => set(current.filter(v => v !== value))}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ol>
            {addable.length > 0 && (
              <select
                className="select select-bordered select-xs w-full"
                aria-label={t('forms.buttons.addStrategy')}
                value=""
                onChange={e => e.target.value && set([...current, e.target.value])}
              >
                <option value="">{t('forms.buttons.addStrategy')}</option>
                {addable.map(v => (
                  <option key={v} value={v}>
                    {label(v)}
                  </option>
                ))}
              </select>
            )}
            <p className="text-[10px] text-base-content/60">{t('forms.hints.strategyOrder')}</p>
          </div>
        );
      }}
    />
  );
}
