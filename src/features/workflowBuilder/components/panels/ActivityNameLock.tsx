import { useTranslation } from 'react-i18next';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';

/**
 * A published activity's name keys running configuration, so it must stay what it was. The
 * effective name is `activityName` when non-empty, else the activity id (the engine's fallback).
 * The input is read-only only while it still equals the locked name; if a draft already differs
 * (an older edit) it stays editable so the user can put it back.
 */
export function useActivityNameLock(nodeId: string, activityName: string | undefined) {
  // an immutable (published / old) version shows no lock UI: nothing there can be edited anyway
  const lockedName = useWorkflowStore(s =>
    s.readOnly ? undefined : s.lockedActivityNames[nodeId],
  );
  const effective = activityName || nodeId;
  return {
    lockedName,
    readOnly: lockedName !== undefined && effective === lockedName,
    mismatch: lockedName !== undefined && effective !== lockedName,
  };
}

type Lock = ReturnType<typeof useActivityNameLock>;

/** One-line hint under the input: why it is locked, or what it must be plus a restore button. */
export function ActivityNameLockHint({
  lock,
  onRestore,
}: {
  lock: Lock;
  onRestore: (lockedName: string) => void;
}) {
  const { t } = useTranslation('workflowBuilder');
  if (lock.lockedName === undefined) return null;
  if (lock.readOnly) return <>{t('forms.hints.activityNameLocked')}</>;
  return (
    <span className="flex flex-wrap items-center gap-1">
      {t('forms.hints.activityNameMustBe', { name: lock.lockedName })}
      <button
        type="button"
        className="link link-primary"
        onClick={() => onRestore(lock.lockedName!)}
      >
        {t('forms.buttons.restoreActivityName', { name: lock.lockedName })}
      </button>
    </span>
  );
}
