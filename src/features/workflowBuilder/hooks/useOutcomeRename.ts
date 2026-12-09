import { useRef, type KeyboardEvent } from 'react';
import { getFixedHandleIds, hasForbiddenOutcomeChars } from '../utils/activityHandles';
import { useWorkflowStore, type HistoryMark } from './useWorkflowStore';

/**
 * Renames an outcome (a decision / case / routing key / approving vote) when its input is DONE
 * being edited, not on every keystroke: the handle moves and `var == 'old'` is rewritten on the
 * node's outgoing edges.
 *
 * A key is captured when its input gains focus and compared with the current one on blur or Enter.
 * The rename happens only when the old name was non-empty, the new one is non-empty, and the new
 * one is neither another row's key nor one of the node's fixed handles (`getFixedHandleIds`: Switch `default`,
 * Approval `route_back` / `recall_to_meeting`), and the old name was not one either. Otherwise nothing
 * moves; the lint then shows the orphaned or duplicate outcome. While typing, the node's ports
 * lag behind the text, which is intended: renaming per keystroke made every name typed on the
 * way to another one (`route_back` on the way to `route_back_2`) a chance to take over its edges.
 *
 * Use: `const rename = useOutcomeRename(nodeId, () => keysOfTheRows)` and spread
 * `{...rename(index, commit)}` (onFocus / onBlur / onKeyDown) on row `index`'s key input; the
 * optional `commit` is the form's own commit, run first on blur.
 */
export function useOutcomeRename(
  nodeId: string,
  readKeys: () => string[],
  onRename?: (oldKey: string, newKey: string) => void,
) {
  const renameOutcome = useWorkflowStore(s => s.renameOutcome);
  const session = useRef<{
    index: number;
    from: string;
    fixed: string[];
    mark: HistoryMark;
  } | null>(null);

  const begin = (index: number) => {
    const keys = readKeys();
    const node = useWorkflowStore.getState().nodes.find(n => n.id === nodeId);
    session.current = {
      index,
      from: keys[index] ?? '',
      fixed: node ? getFixedHandleIds(node.data) : [],
      // the document now: the rename folds every step typed since into one step back to it
      mark: useWorkflowStore.getState().markHistory(),
    };
  };

  const finish = (index: number) => {
    const s = session.current;
    if (!s || s.index !== index) return;
    const keys = readKeys();
    const to = keys[index] ?? '';
    const others = keys.filter((_, j) => j !== index);
    if (!s.from || !to || s.from === to || others.includes(to)) return;
    // a fixed handle's edges are never a row's to move, in either direction
    if (s.fixed.includes(to) || s.fixed.includes(s.from)) return;
    if (hasForbiddenOutcomeChars(to)) return; // quotes/backslashes break the readers: the lint flags it
    // refused (the new name already carries edges) or nothing to move: leave everything as typed
    if (!renameOutcome(nodeId, s.from, to, s.mark)) return;
    onRename?.(s.from, to);
    s.from = to; // a later blur of the same focus session must not rename again
    s.mark = useWorkflowStore.getState().markHistory();
  };

  return (index: number, commit?: () => void) => ({
    onFocus: () => begin(index),
    onBlur: () => {
      commit?.(); // the form's own commit first: the store must hold the new key
      finish(index);
      session.current = null;
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      commit?.();
      finish(index);
    },
  });
}
