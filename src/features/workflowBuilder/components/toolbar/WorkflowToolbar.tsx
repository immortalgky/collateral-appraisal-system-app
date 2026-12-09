import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useWorkflowStore } from '../../hooks/useWorkflowStore';
import { VersionHistoryPanel } from '../VersionHistoryPanel';
import type { WorkflowDefinitionVersion } from '../../types';
import { groupIssues } from '../../utils/validateGraph';

interface WorkflowToolbarProps {
  definitionId?: string;
  onSaveDraft: () => void;
  onPublish: () => void;
  onCreateDraft?: () => void;
  isSaving?: boolean;
  isPublishing?: boolean;
  isCreatingDraft?: boolean;
  isPublished?: boolean;
  /** Version shown on the canvas (latest, or the one opened read-only). */
  versionId?: string;
  versionNumber?: number;
  versionStatus?: string;
  /** Another version is open read-only; Save/Publish are hidden. */
  viewingOldVersion?: boolean;
  onOpenReadOnly: (version: WorkflowDefinitionVersion) => void;
  onOpenLatest: () => void;
}

export function WorkflowToolbar({
  definitionId,
  onSaveDraft,
  onPublish,
  onCreateDraft,
  isSaving = false,
  isPublishing = false,
  isCreatingDraft = false,
  isPublished = false,
  versionId,
  versionNumber,
  versionStatus,
  viewingOldVersion = false,
  onOpenReadOnly,
  onOpenLatest,
}: WorkflowToolbarProps) {
  const { t } = useTranslation('workflowBuilder');
  const navigate = useNavigate();
  const isDirty = useWorkflowStore(s => s.isDirty);
  const savedAt = useWorkflowStore(s => s.savedAt);
  const workflowMeta = useWorkflowStore(s => s.workflowMeta);
  const updateMeta = useWorkflowStore(s => s.updateMeta);
  const canUndo = useWorkflowStore(s => s.past.length > 0);
  const canRedo = useWorkflowStore(s => s.future.length > 0);
  const undo = useWorkflowStore(s => s.undo);
  const redo = useWorkflowStore(s => s.redo);
  const hideBackEdges = useWorkflowStore(s => s.hideBackEdges);
  const toggleBackEdges = useWorkflowStore(s => s.toggleBackEdges);
  const problems = useWorkflowStore(s => s.problems);
  // grouped warnings count once, same as the strip
  const { visibleIssueCount: problemCount, visibleWarnings: warningCount } = groupIssues(problems);
  const errorCount = problems.errors.length;
  const readOnly = useWorkflowStore(s => s.readOnly);
  const draftConflict = useWorkflowStore(s => s.draftConflict);
  const [showSettings, setShowSettings] = useState(false);
  const [showVersions, setShowVersions] = useState(false);

  // A stale draft (someone else saved) blocks Save, and Publish saves first
  const saveBlockedReason = draftConflict ? t('concurrency.saveBlocked') : undefined;
  const publishBlockedReason = !versionId
    ? t('toolbarV2.noVersion')
    : errorCount > 0
      ? t('toolbarV2.publishBlocked', { count: errorCount })
      : saveBlockedReason;

  const chipClass =
    versionStatus === 'Published'
      ? 'border-success/40 bg-success/10 text-success'
      : versionStatus === 'Draft'
        ? 'border-warning/40 bg-warning/10 text-warning'
        : 'border-base-300 bg-base-200 text-base-content/70';

  const saveStatus = isDirty
    ? t('toolbarV2.unsaved')
    : savedAt
      ? t('toolbarV2.saved', {
          time: savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        })
      : '';

  return (
    <>
      <div className="flex h-12 items-center gap-2 border-b border-base-300 bg-base-100 px-3">
        <button
          onClick={() => navigate('/workflow-builder')}
          className="btn btn-ghost btn-sm btn-square"
          title={t('toolbar.backToList')}
          aria-label={t('toolbar.backToList')}
        >
          ←
        </button>
        <input
          className="input input-ghost input-sm w-56 shrink truncate font-semibold text-base-content"
          value={workflowMeta.name}
          onChange={e => updateMeta({ name: e.target.value })}
          placeholder={t('toolbar.workflowNamePlaceholder')}
          readOnly={readOnly}
          aria-label={t('toolbar.workflowNamePlaceholder')}
        />
        {versionNumber != null && (
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${chipClass}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />v{versionNumber} ·{' '}
            {versionStatus}
          </span>
        )}
        <span
          role="status"
          className={`shrink-0 text-xs ${isDirty ? 'text-warning' : 'text-base-content/60'}`}
        >
          {saveStatus}
        </span>

        <div className="mx-2 h-6 w-px bg-base-300" />

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={undo}
          disabled={!canUndo || readOnly}
          title={`${t('toolbarV2.undo')} (Ctrl+Z)`}
        >
          ↶ {t('toolbarV2.undo')}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={redo}
          disabled={!canRedo || readOnly}
          title={`${t('toolbarV2.redo')} (Ctrl+Shift+Z)`}
        >
          ↷ {t('toolbarV2.redo')}
        </button>
        <button
          onClick={() => useWorkflowStore.getState().autoLayout()}
          className="btn btn-ghost btn-sm"
          title={readOnly ? t('toolbar.autoLayoutViewOnlyTitle') : t('toolbar.autoLayoutTitle')}
        >
          {t('toolbar.autoLayout')}
        </button>
        <button
          type="button"
          className={`btn btn-sm ${hideBackEdges ? 'btn-ghost' : 'btn-outline btn-primary'}`}
          onClick={toggleBackEdges}
          aria-pressed={!hideBackEdges}
          title={t('toolbarV2.routeBacksTitle')}
        >
          {hideBackEdges ? '◌' : '◉'} {t('toolbarV2.routeBacks')}
        </button>

        <div className="flex-1" />

        <span
          className={`btn btn-sm pointer-events-none gap-1.5 ${errorCount ? 'btn-error btn-outline' : 'btn-ghost'}`}
          title={
            problemCount
              ? t('problems.summary', { errors: errorCount, warnings: warningCount })
              : t('problems.none')
          }
        >
          {t('toolbarV2.problems')}
          <span
            className={`badge badge-sm ${errorCount ? 'badge-error' : warningCount ? 'badge-warning' : 'badge-ghost'}`}
          >
            {problemCount}
          </span>
        </span>

        {definitionId && definitionId !== 'new' && (
          <div className="relative">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-haspopup="dialog"
              aria-expanded={showVersions}
              onClick={() => setShowVersions(v => !v)}
            >
              {t('toolbarV2.versions')} ▾
            </button>
            {/* Mounted only while open, so the per-version running counts are not fetched on page load */}
            {showVersions && (
              <>
                <button
                  type="button"
                  aria-label={t('settings.close')}
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setShowVersions(false)}
                />
                <div className="absolute right-0 z-50 mt-1">
                  <VersionHistoryPanel
                    definitionId={definitionId}
                    currentVersionId={versionId}
                    onOpenReadOnly={v => {
                      setShowVersions(false);
                      onOpenReadOnly(v);
                    }}
                    onOpenLatest={() => {
                      setShowVersions(false);
                      onOpenLatest();
                    }}
                  />
                </div>
              </>
            )}
          </div>
        )}

        <button
          onClick={() => setShowSettings(true)}
          className="btn btn-ghost btn-sm btn-square"
          title={t('toolbar.settingsTitle')}
          aria-label={t('toolbar.settingsTitle')}
        >
          ⚙
        </button>

        {viewingOldVersion ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={onOpenLatest}>
            {t('versionsV2.backToLatest')}
          </button>
        ) : isPublished ? (
          <button
            onClick={onCreateDraft}
            disabled={isCreatingDraft}
            className="btn btn-primary btn-sm"
          >
            {isCreatingDraft ? <span className="loading loading-spinner loading-xs" /> : null}
            {t('toolbar.editNewVersion')}
          </button>
        ) : (
          <>
            <button
              onClick={onSaveDraft}
              disabled={!isDirty || isSaving || !!saveBlockedReason}
              className="btn btn-outline btn-primary btn-sm"
              title={saveBlockedReason ?? t('toolbarV2.saveTitle')}
            >
              {isSaving ? <span className="loading loading-spinner loading-xs" /> : null}
              {t('toolbarV2.save')}
            </button>
            <span title={publishBlockedReason}>
              <button
                onClick={onPublish}
                disabled={isPublishing || !!publishBlockedReason}
                className="btn btn-primary btn-sm"
              >
                {isPublishing ? <span className="loading loading-spinner loading-xs" /> : null}
                {t('toolbar.publish')}…
              </button>
            </span>
          </>
        )}
      </div>

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </>
  );
}

const parseTags = (text: string) =>
  text
    .split(',')
    .map(tag => tag.trim())
    .filter(Boolean);

function SettingsModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('workflowBuilder');
  const workflowMeta = useWorkflowStore(s => s.workflowMeta);
  const updateMeta = useWorkflowStore(s => s.updateMeta);
  const updateMetadata = useWorkflowStore(s => s.updateMetadata);
  // raw text while typing: re-joining the parsed tags on every key would eat the comma
  const [tagsText, setTagsText] = useState(() => workflowMeta.metadata.tags.join(', '));
  const readOnly = useWorkflowStore(s => s.readOnly);

  return (
    <dialog open className="modal modal-open">
      <div className="modal-box">
        <h3 className="text-lg font-bold">{t('settings.title')}</h3>

        <fieldset disabled={readOnly} className="mt-4 flex flex-col gap-4">
          <div className="form-control">
            <label className="label">
              <span className="label-text text-sm font-medium">{t('settings.name')}</span>
            </label>
            <input
              className="input input-bordered input-sm w-full"
              value={workflowMeta.name}
              onChange={e => updateMeta({ name: e.target.value })}
            />
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text text-sm font-medium">{t('settings.description')}</span>
            </label>
            <textarea
              className="textarea textarea-bordered textarea-sm w-full"
              rows={3}
              value={workflowMeta.description}
              onChange={e => updateMeta({ description: e.target.value })}
            />
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text text-sm font-medium">{t('settings.category')}</span>
            </label>
            <input
              className="input input-bordered input-sm w-full"
              value={workflowMeta.category}
              onChange={e => updateMeta({ category: e.target.value })}
            />
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text text-sm font-medium">{t('settings.author')}</span>
            </label>
            <input
              className="input input-bordered input-sm w-full"
              value={workflowMeta.metadata.author}
              onChange={e => updateMetadata({ author: e.target.value })}
            />
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text text-sm font-medium">{t('settings.version')}</span>
            </label>
            <input
              className="input input-bordered input-sm w-full"
              value={workflowMeta.metadata.version}
              onChange={e => updateMetadata({ version: e.target.value })}
            />
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text text-sm font-medium">{t('settings.tags')}</span>
            </label>
            <input
              className="input input-bordered input-sm w-full"
              value={tagsText}
              onChange={e => {
                setTagsText(e.target.value);
                updateMetadata({ tags: parseTags(e.target.value) });
              }}
              onBlur={() => setTagsText(workflowMeta.metadata.tags.join(', '))}
            />
          </div>
        </fieldset>

        <div className="modal-action">
          <button onClick={onClose} className="btn btn-sm">
            {t('settings.close')}
          </button>
        </div>
      </div>
      <button
        type="button"
        aria-label={t('settings.close')}
        className="modal-backdrop"
        onClick={onClose}
      />
    </dialog>
  );
}
