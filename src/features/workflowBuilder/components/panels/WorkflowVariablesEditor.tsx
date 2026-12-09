import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import {
  VARIABLE_TYPES,
  convertText,
  rowsFromVariables,
  variablesFromRows,
  type VariableRow,
  type VariableType,
} from '../../mappers/variables';

/**
 * Schema-level variables: the seed values every instance starts with (`dueDate: null`,
 * `isPma: false`, `invitedCompanyIds: []`...). Values keep their JSON type, so a number is
 * stored as a number.
 */
export function WorkflowVariablesEditor() {
  const { t } = useTranslation('workflowBuilder');
  const stored = useWorkflowStore(s => s.workflowMeta.variables);
  const draftRows = useWorkflowStore(s => s.variableRows);
  const setVariableRows = useWorkflowStore(s => s.setVariableRows);
  // The rows live in the store: leaving the editor with a row that is not valid yet keeps it.
  // The document's variables are written from them only while every row is valid.
  const rows = useMemo(() => draftRows ?? rowsFromVariables(stored), [draftRows, stored]);
  const apply = setVariableRows;

  const issues = variablesFromRows(rows).issues;
  const issueAt = (i: number) => issues.find(x => x.index === i)?.kind;

  const update = (i: number, patch: Partial<VariableRow>) =>
    apply(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-base-content/60">
        {t('variables.title')}
      </h4>
      <p className="text-[10px] text-base-content/60">{t('variables.hint')}</p>

      {rows.map((row, i) => {
        const issue = issueAt(i);
        return (
          <div key={i} className="flex flex-col gap-1">
            <div className="flex gap-1">
              <input
                value={row.name}
                onChange={e => update(i, { name: e.target.value })}
                className={`input input-bordered input-xs min-w-0 flex-[3] ${issue === 'duplicate' || issue === 'name' ? 'input-error' : ''}`}
                placeholder={t('variables.namePlaceholder')}
                aria-label={t('variables.name')}
              />
              <select
                value={row.type}
                onChange={e => {
                  const type = e.target.value as VariableType;
                  update(i, { type, text: convertText(row.type, type, row.text) });
                }}
                className="select select-bordered select-xs w-[72px] shrink-0 px-1"
                aria-label={t('variables.type')}
              >
                {VARIABLE_TYPES.map(type => (
                  <option key={type} value={type}>
                    {t(`variables.types.${type}`)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => apply(rows.filter((_, idx) => idx !== i))}
                className="btn btn-ghost btn-xs text-error"
                aria-label={t('variables.remove')}
              >
                ✕
              </button>
            </div>
            {row.type === 'boolean' ? (
              <select
                value={row.text}
                onChange={e => update(i, { text: e.target.value })}
                className="select select-bordered select-xs w-full"
                aria-label={t('variables.value')}
              >
                <option value="false">false</option>
                <option value="true">true</option>
              </select>
            ) : (
              <input
                value={row.text}
                onChange={e => update(i, { text: e.target.value })}
                className={`input input-bordered input-xs w-full font-mono ${issue === 'invalid' ? 'input-error' : ''}`}
                placeholder={t(`variables.valuePlaceholder.${row.type}`)}
                aria-label={t('variables.value')}
              />
            )}
            {issue && (
              <span className="text-[10px] text-error">{t(`variables.errors.${issue}`)}</span>
            )}
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => apply([...rows, { name: '', type: 'string', text: '' }])}
        className="btn btn-ghost btn-xs self-start text-(--palette-primary-text)"
      >
        {t('variables.add')}
      </button>
    </section>
  );
}
