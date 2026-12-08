import { useTranslation } from 'react-i18next';
import type {
  RunningInstanceSummary,
  InstanceImpact,
  MigrationAction,
  BreakingChange,
} from '../../types';

interface Props {
  instance: RunningInstanceSummary | null;
  classification: InstanceImpact | undefined;
  breakingChanges: BreakingChange[];
  currentAction: MigrationAction | undefined;
  onActionChange: (action: MigrationAction) => void;
}

/**
 * Same rule the backend's InstanceImpactAnalyzer uses to classify an instance.
 * migrationData keys are PascalCase: PropertyChanged carries `ActivityId` (affectedComponent is
 * `{activityId}.{property}`), TransitionRemoved carries `From`; ActivityRemoved only has
 * affectedComponent = activityId.
 */
function touchesActivity(change: BreakingChange, activityId: string): boolean {
  const md = change.migrationData ?? {};
  const owner = md.ActivityId ?? md.From ?? change.affectedComponent;
  return String(owner) === activityId;
}

export function InstanceActionPanel({
  instance,
  classification,
  breakingChanges,
  currentAction,
  onActionChange,
}: Props) {
  const { t } = useTranslation('workflowBuilder');

  if (!instance) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-sm text-base-content/50">
        {t('migrate.selectInstancePrompt')}
      </div>
    );
  }

  // Only the changes that hit where this instance is waiting; if none are attributable,
  // show the whole list and say so.
  const relevant = breakingChanges.filter(bc => touchesActivity(bc, instance.currentActivityId));
  const shownChanges = relevant.length > 0 ? relevant : breakingChanges;

  return (
    <div className="flex flex-col gap-4 p-4">
      <div>
        <p className="text-sm font-semibold">{instance.name}</p>
        <p className="font-mono text-xs text-base-content/60">{instance.id.slice(0, 8)}…</p>
        <p className="mt-1 text-xs text-base-content/60">
          {t('migrate.currentlyAt')}{' '}
          <span className="font-medium text-base-content">{instance.currentActivityId}</span>
        </p>
      </div>

      {/* Warning banner for unsafe instances */}
      {classification === 'Unsafe' && breakingChanges.length > 0 && (
        <div className="rounded-lg border border-error/30 bg-error/5 p-3">
          <p className="mb-1 text-xs font-semibold text-error">
            {t('migrate.breakingChangesTitle')}
          </p>
          {relevant.length === 0 && (
            <p className="mb-1 text-xs italic text-base-content/60">
              {t('migrate.breakingChangesAll')}
            </p>
          )}
          {shownChanges.map((bc, i) => (
            <p key={i} className="text-xs text-base-content/70">
              • {bc.description} ({bc.affectedComponent})
            </p>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2">
        {/* Only a Safe row can migrate; Unsafe and unclassified rows stay pinned */}
        {classification === 'Safe' && (
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              className="radio radio-sm radio-primary"
              checked={currentAction?.kind === 'bump'}
              onChange={() => onActionChange({ kind: 'bump' })}
            />
            <span className="text-sm">{t('migrate.actions.migrateLabel')}</span>
          </label>
        )}
        <label className="flex cursor-pointer items-start gap-2">
          <input
            type="radio"
            className="radio radio-sm mt-0.5"
            checked={currentAction?.kind === 'skip'}
            onChange={() => onActionChange({ kind: 'skip' })}
          />
          <span className="text-sm">
            {t('migrate.actions.pinLabel')}
            {classification !== 'Safe' && (
              <span className="badge badge-xs badge-ghost ml-1">
                {t('migrate.actions.recommended')}
              </span>
            )}
          </span>
        </label>
      </div>
    </div>
  );
}
