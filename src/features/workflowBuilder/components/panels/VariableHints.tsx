import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';

/** `list` value for an input that takes a bare variable NAME (expressions use WithInsertVariable). */
export const VARIABLE_HINTS_ID = 'wb-variable-hints';

export interface VariableHint {
  name: string;
  /** Whose variable it is, in words: "button clicked in Maker", "workflow variable". */
  source: string;
}

/**
 * Names an expression can use: the workflow's declared variables plus the ones the engine writes
 * itself (`<id with - as _>_decisionTaken` for a Task, `<id>_decision` for an Approval, and the
 * outcome variables). Suggestions only: any text is still accepted.
 */
export function useVariableHints(): VariableHint[] {
  const { t } = useTranslation('workflowBuilder');
  const variables = useWorkflowStore(s => s.workflowMeta.variables);
  const nodes = useWorkflowStore(s => s.nodes);
  return useMemo(() => {
    const hints = new Map<string, string>();
    for (const name of Object.keys(variables)) hints.set(name, t('forms.variables.sourceVariable'));
    for (const n of nodes) {
      const id = n.id.replace(/-/g, '_');
      if (n.data.type === 'TaskActivity')
        hints.set(`${id}_decisionTaken`, t('forms.variables.sourceTask', { name: n.data.name }));
      if (n.data.type === 'ApprovalActivity')
        hints.set(`${id}_decision`, t('forms.variables.sourceApproval', { name: n.data.name }));
    }
    for (const v of ['decision', 'case', 'result', 'meetingOutcome'])
      if (!hints.has(v)) hints.set(v, t('forms.variables.sourceEngine'));
    return [...hints].map(([name, source]) => ({ name, source }));
  }, [variables, nodes, t]);
}

/** Mount once (PropertyPanel); inputs opt in with `list={VARIABLE_HINTS_ID}`. */
export function VariableHints() {
  const hints = useVariableHints();
  return (
    <datalist id={VARIABLE_HINTS_ID}>
      {hints.map(h => (
        <option key={h.name} value={h.name} />
      ))}
    </datalist>
  );
}
