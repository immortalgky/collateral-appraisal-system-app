import { useEffect, useCallback, useState, useRef } from 'react';
import { useParams, useBlocker, useNavigate } from 'react-router-dom';
import { ReactFlowProvider } from '@xyflow/react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { useWorkflowStore } from '../hooks/useWorkflowStore';
import {
  useGetLatestVersion,
  useGetVersion,
  useCreateDefinition,
  useSaveDraftSchema,
  useCreateDraft,
  useValidateWorkflow,
  isDraftConflictError,
  isSaveValidationError,
} from '../api';
import { bodyErrorMessage, mergeServerIssues } from '../utils/saveFailure';
import DataErrorState from '@shared/components/DataErrorState';
import { WorkflowCanvas } from '../components/canvas/WorkflowCanvas';
import { ActivityPalette } from '../components/palette/ActivityPalette';
import { PropertyPanel } from '../components/panels/PropertyPanel';
import { WorkflowToolbar } from '../components/toolbar/WorkflowToolbar';
import { ProblemsStrip } from '../components/problems/ProblemsStrip';
import { NewActivityDialog } from '../components/palette/NewActivityDialog';
import { PublishPreviewModal } from '../components/publish/PublishPreviewModal';
import { ActivityType, VersionStatus } from '../types';
import type {
  PublishVersionResponse,
  ValidationIssue,
  WorkflowDefinitionVersion,
  WorkflowSchema,
} from '../types';
import { normalizeSchema } from '../utils/normalizeSchema';
import { validateGraph } from '../utils/validateGraph';
import { rowsHaveIssues } from '../mappers/variables';
import { formatIssue } from '../utils/issues';

const LINT_DEBOUNCE_MS = 300;

/** An immutable version (published / older / frozen) never shows the activity-name lock. */
const lintNames = (s: { readOnly: boolean; lockedActivityNames: Record<string, string> }) =>
  s.readOnly ? {} : s.lockedActivityNames;

/**
 * Fields like the outcome keys commit on blur. Safari does not focus a clicked button and Ctrl+S
 * never moves focus, so blur the field first or the save goes out without its last edit.
 */
const commitFocusedField = () => (document.activeElement as HTMLElement | null)?.blur();

export default function WorkflowBuilderPage() {
  const { t } = useTranslation('workflowBuilder');
  const { workflowId = 'new' } = useParams<{ workflowId: string }>();
  const isNew = workflowId === 'new';
  const navigate = useNavigate();
  const [showPublishModal, setShowPublishModal] = useState(false);
  // Problems that block publishing (client lint or backend validation), shown in the modal
  const [publishIssues, setPublishIssues] = useState<ValidationIssue[]>([]);

  const loadFromSchema = useWorkflowStore(s => s.loadFromSchema);
  const addActivity = useWorkflowStore(s => s.addActivity);
  const isDirty = useWorkflowStore(s => s.isDirty);
  const markClean = useWorkflowStore(s => s.markClean);
  const toSchema = useWorkflowStore(s => s.toSchema);
  const applyIssues = useWorkflowStore(s => s.applyIssues);
  const setProblems = useWorkflowStore(s => s.setProblems);
  const setReadOnly = useWorkflowStore(s => s.setReadOnly);
  const reset = useWorkflowStore(s => s.reset);
  const undo = useWorkflowStore(s => s.undo);
  const redo = useWorkflowStore(s => s.redo);
  const draftConflict = useWorkflowStore(s => s.draftConflict);
  const setDraftConflict = useWorkflowStore(s => s.setDraftConflict);
  // "Keep editing" collapses the conflict modal into a strip; Save stays blocked either way
  const [conflictAck, setConflictAck] = useState(false);

  // Fetch latest version for existing workflows
  const {
    data: latestVersion,
    refetch: refetchLatest,
    isLoading: latestLoading,
    isError: latestFailed,
  } = useGetLatestVersion(workflowId);
  // Another version opened read-only from the Versions popover (null = latest)
  const [viewVersion, setViewVersion] = useState<WorkflowDefinitionVersion | null>(null);
  const { data: viewedVersion } = useGetVersion(workflowId, viewVersion?.id ?? '');
  const viewingOld = viewVersion !== null;

  const createDefinitionMutation = useCreateDefinition();
  const saveDraftMutation = useSaveDraftSchema();
  const createDraftMutation = useCreateDraft();
  const validateMutation = useValidateWorkflow();

  // Published versions are immutable — editing requires creating a new draft version
  const isPublished = latestVersion?.status === VersionStatus.PUBLISHED;
  // The document is frozen while the first save of a new workflow is in flight and while the
  // created definition is loading: an edit made in either window would be marked clean and then
  // replaced by loadFromSchema. A failed load shows an error state instead (see below).
  const readOnly =
    isPublished || viewingOld || createDefinitionMutation.isPending || (!isNew && latestLoading);
  useEffect(() => {
    setReadOnly(readOnly);
    return () => setReadOnly(false);
  }, [readOnly, setReadOnly]);

  // Load data into store. Keyed on the version *identity*: a refetch of the same
  // version (after our own save, on window focus) must not reset the canvas.
  const latestVersionId = latestVersion?.id;
  useEffect(() => {
    if (isNew) {
      reset();
      addActivity(ActivityType.START, { x: 250, y: 50 });
      markClean();
      // the seeded Start node is the baseline, not an undo step
      useWorkflowStore.getState().clearHistory();
      return;
    }

    // While an old version is open, the latest stays out of the canvas
    const source = viewingOld ? viewedVersion : latestVersion;
    if (source?.jsonSchema) {
      try {
        const raw = JSON.parse(source.jsonSchema);
        const schema = normalizeSchema(raw);
        loadFromSchema(schema, source.updatedOn ?? null, source.lockedActivityNames);
      } catch {
        toast.error(t('errors.failedToParseSchema'));
      }
    }
  }, [isNew, latestVersionId, viewedVersion?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Conflict banner "Reload": fetch the draft again and replace the canvas (history is cleared).
  const handleReloadDraft = useCallback(async () => {
    const { data } = await refetchLatest();
    if (!data?.jsonSchema) {
      toast.error(t('concurrency.reloadFailed'));
      return;
    }
    try {
      loadFromSchema(
        normalizeSchema(JSON.parse(data.jsonSchema)),
        data.updatedOn ?? null,
        data.lockedActivityNames,
      );
      setConflictAck(false);
      toast.success(t('concurrency.reloaded'));
    } catch {
      toast.error(t('errors.failedToParseSchema'));
    }
  }, [refetchLatest, loadFromSchema, t]);

  // Synchronous in-flight guard shared by Save and the pre-publish save. `isPending` is a render
  // value: a burst of Ctrl+S reads a stale one through saveRef and sends a second request with the
  // old concurrency token, which 409s against the first.
  const saving = useRef(false);

  const openReadOnly = useCallback(
    (version: WorkflowDefinitionVersion) => {
      if (saving.current) {
        toast(t('toasts.saveInProgress'));
        return;
      }
      if (useWorkflowStore.getState().isDirty && !window.confirm(t('versionsV2.discardConfirm')))
        return;
      setViewVersion(version);
    },
    [t],
  );
  const openLatest = useCallback(() => {
    if (saving.current) {
      toast(t('toasts.saveInProgress'));
      return;
    }
    setViewVersion(null);
  }, [t]);

  // Live lint: debounce on document changes, push to the Problems strip and the canvas rings.
  // applyIssues rewrites node objects, so only re-apply when the issue set actually changed.
  const lastIssueSignature = useRef('');
  // Server-validator issues for the document as it was when they arrived (`doc`); they are kept
  // through lint runs until the document changes, then dropped as stale.
  const publishedDoc = useRef('');
  const serverIssues = useRef<{ issues: ValidationIssue[]; doc: string }>({ issues: [], doc: '' });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      const state = useWorkflowStore.getState();
      const schema = state.toSchema();
      if (serverIssues.current.issues.length && JSON.stringify(schema) !== serverIssues.current.doc)
        serverIssues.current = { issues: [], doc: '' };
      const lintResult = validateGraph(schema, lintNames(state), state.variableRows);
      const result = {
        errors: mergeServerIssues(lintResult.errors, serverIssues.current.issues),
        warnings: lintResult.warnings,
      };
      const signature = JSON.stringify(result);
      if (signature === lastIssueSignature.current) return;
      lastIssueSignature.current = signature;
      state.setProblems(result);
      // only errors ring the canvas red; warnings live in the Problems strip
      state.applyIssues(result.errors);
    };
    run();
    const unsubscribe = useWorkflowStore.subscribe((state, prev) => {
      if (
        state.nodes === prev.nodes &&
        state.edges === prev.edges &&
        state.workflowMeta === prev.workflowMeta &&
        state.variableRows === prev.variableRows &&
        state.readOnly === prev.readOnly
      )
        return;
      clearTimeout(timer);
      timer = setTimeout(run, LINT_DEBOUNCE_MS);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  // Unsaved changes guard. Reads the store at call time: after a first save markClean() and
  // navigate() run in the same tick, so a render-time `isDirty` would still block that navigation.
  useBlocker(
    useCallback(() => {
      if (useWorkflowStore.getState().isDirty) {
        return !window.confirm(t('unsavedChanges.confirm'));
      }
      return false;
    }, [t]),
  );

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // Keyboard shortcuts (text fields keep their native undo). Ctrl+S goes through a ref so it
  // always runs the latest handleSaveDraft (dirty / read-only / conflict state included).
  const saveRef = useRef<() => void>(() => {});
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        saveRef.current();
        return;
      }
      const target = e.target as HTMLElement | null;
      const inField =
        !!target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (inField) return;
      if (key === 'z' && e.shiftKey) {
        e.preventDefault();
        redo();
      } else if (key === 'z') {
        e.preventDefault();
        undo();
      } else if (key === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [undo, redo]);

  /** Run the client lint, highlight problems on the canvas, return it. */
  const lint = useCallback(
    (keepServerIssues = false) => {
      const state = useWorkflowStore.getState();
      const schema = toSchema();
      const linted = validateGraph(schema, lintNames(state), state.variableRows);
      // a save/publish that goes out is re-validated by the server; one that is refused is not.
      // Kept issues still go once the document is no longer the one they were about.
      if (!keepServerIssues || JSON.stringify(schema) !== serverIssues.current.doc)
        serverIssues.current = { issues: [], doc: '' };
      const result = {
        errors: mergeServerIssues(linted.errors, serverIssues.current.issues),
        warnings: linted.warnings,
      };
      setProblems(result);
      applyIssues(result.errors);
      return result;
    },
    [toSchema, applyIssues, setProblems],
  );

  /**
   * Server-validator issues join the client lint in the Problems strip, the toolbar badge and the
   * canvas rings. They are all errors, and go away once the document changes.
   */
  const showServerIssues = useCallback(
    (issues: ValidationIssue[]) => {
      const state = useWorkflowStore.getState();
      const { errors, warnings } = validateGraph(toSchema(), lintNames(state), state.variableRows);
      const merged = mergeServerIssues(errors, issues);
      serverIssues.current = { issues, doc: JSON.stringify(toSchema()) };
      lastIssueSignature.current = JSON.stringify({ errors: merged, warnings });
      setProblems({ errors: merged, warnings });
      applyIssues(merged);
    },
    [toSchema, setProblems, applyIssues],
  );

  const showBackendIssues = useCallback(
    (issues: ValidationIssue[], fallback: string) => {
      showServerIssues(issues);
      toast.error(
        issues.length
          ? `${t('errors.validationIssues', { count: issues.length })}\n${issues
              .slice(0, 3)
              .map(i => `• ${formatIssue(t, i)}`)
              .join('\n')}`
          : fallback,
      );
    },
    [showServerIssues, t],
  );

  /**
   * After a successful save: clear the dirty flag only if the document is still what was sent.
   * Edits made while the request was in flight stay dirty; only the concurrency token moves.
   * Returns false, touching nothing, when another document was loaded since the request left
   * (`loadedAt` = the store's loadVersion at send time): that save belongs to the old document.
   */
  const markSaved = useCallback(
    (sent: string, updatedOn: string | null, loadedAt: number): boolean => {
      if (useWorkflowStore.getState().loadVersion !== loadedAt) return false;
      if (JSON.stringify(toSchema()) === sent) {
        markClean({ savedAt: new Date(), updatedOn });
      } else {
        // `savedKey` = the document that was sent (the store's own serialization). The live
        // document is not it, so it stays dirty (also after an undo during the save) and the next
        // edit starts a new undo step instead of merging into the one from before the save.
        useWorkflowStore.setState({
          expectedUpdatedOn: updatedOn,
          savedKey: sent,
          isDirty: true,
          historyKey: null,
        });
      }
      return true;
    },
    [toSchema, markClean],
  );

  const handleSaveDraft = useCallback(() => {
    if (saving.current) return;
    commitFocusedField();
    // live read: the blur above can be what makes the document dirty
    if (!useWorkflowStore.getState().isDirty || readOnly) return;
    if (draftConflict) {
      toast.error(t('concurrency.saveBlocked'));
      return;
    }
    // a variable row that is not valid yet would be left out of the saved document
    if (rowsHaveIssues(useWorkflowStore.getState().variableRows)) {
      lint(true);
      toast.error(t('variables.saveBlocked'));
      return;
    }
    const schema = toSchema();

    // Save is allowed with problems; just say how many errors there are (warnings stay in the strip).
    const errorCount = lint().errors.length;
    if (errorCount > 0) toast(t('toasts.lintWarnings', { count: errorCount }), { icon: '⚠️' });

    // For new workflows, create definition + v1 draft first
    if (isNew) {
      saving.current = true;
      createDefinitionMutation
        .mutateAsync({
          name: schema.name || t('page.untitled'),
          description: schema.description || '',
          category: schema.category || 'General',
          workflowSchema: schema,
        })
        .then(
          result => {
            saving.current = false;
            // 201 = the definition exists even when the lint still has issues
            if (!result.isValid) {
              showBackendIssues(result.validationErrors ?? [], t('errors.validationFailed'));
            } else {
              toast.success(t('toasts.workflowCreated'));
            }
            markClean();
            navigate(`/workflow-builder/${result.id}`, { replace: true });
          },
          err => {
            saving.current = false;
            if (isSaveValidationError(err)) {
              showBackendIssues(
                err.failure.validationErrors,
                err.failure.errorMessage || t('errors.validationFailed'),
              );
              return;
            }
            toast.error(bodyErrorMessage(err) ?? t('errors.failedToCreate'));
          },
        );
      return;
    }

    // For existing workflows, update draft schema
    if (!latestVersion) {
      toast.error(t('errors.noVersionToSave'));
      return;
    }

    const sent = JSON.stringify(schema);
    const loadedAt = useWorkflowStore.getState().loadVersion;
    saving.current = true;
    saveDraftMutation
      .mutateAsync({
        definitionId: workflowId,
        versionId: latestVersion.id,
        workflowSchema: schema,
        expectedUpdatedOn: useWorkflowStore.getState().expectedUpdatedOn,
      })
      .then(
        result => {
          saving.current = false;
          if (!markSaved(sent, result.updatedOn ?? null, loadedAt)) return;
          if (result.validationErrors?.length) showServerIssues(result.validationErrors);
          toast.success(t('toasts.draftSaved'));
        },
        err => {
          saving.current = false;
          if (isDraftConflictError(err)) {
            setDraftConflict(err.conflict);
            setConflictAck(false);
            return;
          }
          if (isSaveValidationError(err)) {
            showBackendIssues(
              err.failure.validationErrors,
              err.failure.errorMessage || t('errors.saveFailed'),
            );
            return;
          }
          toast.error(bodyErrorMessage(err) ?? t('errors.failedToSaveDraft'));
        },
      );
  }, [
    readOnly,
    draftConflict,
    setDraftConflict,
    isNew,
    workflowId,
    latestVersion,
    toSchema,
    lint,
    showBackendIssues,
    showServerIssues,
    markSaved,
    markClean,
    navigate,
    createDefinitionMutation,
    saveDraftMutation,
    t,
  ]);

  saveRef.current = handleSaveDraft;

  // Create a new draft version (clone of the published schema) so the workflow can be edited.
  // The hook invalidates the latestVersion query; the load effect then reloads the new draft.
  const handleCreateDraft = useCallback(() => {
    createDraftMutation.mutate(
      { definitionId: workflowId },
      {
        onSuccess: result => {
          if (!result.isSuccess) {
            toast.error(result.errorMessage || t('errors.failedToCreateDraft'));
            return;
          }
          markClean();
          toast.success(t('toasts.draftVersionCreated'));
        },
        onError: () => {
          toast.error(t('errors.failedToCreateDraft'));
        },
      },
    );
  }, [workflowId, createDraftMutation, markClean, t]);

  const handlePublish = useCallback(() => {
    commitFocusedField();
    if (saving.current) {
      toast(t('toasts.saveInProgress'));
      return;
    }
    if (!latestVersion) {
      toast.error(t('errors.noVersionToPublish'));
      return;
    }
    // a stale draft cannot be published, saved first or not
    if (draftConflict) {
      toast.error(t('concurrency.saveBlocked'));
      return;
    }

    // 1. Client lint — errors block before anything hits the server
    // The gate is the client lint alone: a server issue kept on screen must not block every
    // later Publish. A refusal still shows the server issues that are still true.
    const lintState = useWorkflowStore.getState();
    const clientErrors = validateGraph(
      toSchema(),
      lintNames(lintState),
      lintState.variableRows,
    ).errors;
    if (clientErrors.length > 0) {
      setPublishIssues(lint(true).errors);
      setShowPublishModal(true);
      return;
    }
    lint(); // going out: the server validates it again

    // 3. Backend validation, then open the preview
    const validateThenOpen = (schema: WorkflowSchema) => {
      // what the preview and the publish are about; handlePublished compares against it
      publishedDoc.current = JSON.stringify(schema);
      validateMutation.mutate(schema, {
        onSuccess: result => {
          const issues = result.isValid ? [] : result.errors;
          showServerIssues(issues);
          setPublishIssues(issues);
          setShowPublishModal(true);
        },
        onError: () => {
          toast.error(t('errors.failedToPublish'));
        },
      });
    };

    // 2. Save draft first if dirty (a stale draft must be reloaded before it can be saved).
    // Edits made while a save is in flight are saved again before anything is previewed.
    if (useWorkflowStore.getState().isDirty) {
      const saveThenOpen = () => {
        // a version switch / reload made the page read-only or replaced the document: stop
        if (useWorkflowStore.getState().readOnly) return;
        // rows typed while the previous round was in flight would be left out of this one
        if (rowsHaveIssues(useWorkflowStore.getState().variableRows)) {
          setPublishIssues(lint(true).errors);
          setShowPublishModal(true);
          toast.error(t('variables.saveBlocked'));
          return;
        }
        const schema = toSchema();
        const sent = JSON.stringify(schema);
        const loadedAt = useWorkflowStore.getState().loadVersion;
        saving.current = true;
        saveDraftMutation
          .mutateAsync({
            definitionId: workflowId,
            versionId: latestVersion.id,
            workflowSchema: schema,
            expectedUpdatedOn: useWorkflowStore.getState().expectedUpdatedOn,
          })
          .then(
            result => {
              saving.current = false; // before a possible second round below
              if (!markSaved(sent, result.updatedOn ?? null, loadedAt)) return;
              if (useWorkflowStore.getState().isDirty) {
                saveThenOpen();
                return;
              }
              // edits made during the save were never linted: lint the final document
              const final = lint().errors;
              if (final.length > 0) {
                setPublishIssues(final);
                setShowPublishModal(true);
                return;
              }
              validateThenOpen(schema);
            },
            err => {
              saving.current = false;
              if (isDraftConflictError(err)) {
                setDraftConflict(err.conflict);
                setConflictAck(false);
                return;
              }
              if (isSaveValidationError(err)) {
                showBackendIssues(
                  err.failure.validationErrors,
                  err.failure.errorMessage || t('errors.saveFailed'),
                );
                return;
              }
              toast.error(bodyErrorMessage(err) ?? t('errors.failedToSaveBeforePublishing'));
            },
          );
      };
      saveThenOpen();
    } else {
      validateThenOpen(toSchema());
    }
  }, [
    workflowId,
    latestVersion,
    draftConflict,
    setDraftConflict,
    toSchema,
    lint,
    showServerIssues,
    showBackendIssues,
    markSaved,
    saveDraftMutation,
    validateMutation,
    t,
  ]);

  const handlePublished = useCallback(
    (result: PublishVersionResponse) => {
      setShowPublishModal(false);
      // edits made while validating / publishing are not part of the published version
      if (JSON.stringify(toSchema()) === publishedDoc.current) markClean();
      const hasInstances =
        result.impactReport &&
        (result.impactReport.safeCount > 0 || result.impactReport.unsafeCount > 0);
      // The instances endpoint is per version: Migrate needs the version just deprecated
      const previous =
        result.previousPublishedVersionId ??
        result.impactReport?.previousPublishedVersionId ??
        null;
      if (!previous) {
        toast.success(t('toasts.publishedNoMigrate'));
        return;
      }
      if (hasInstances) {
        navigate(
          `/workflow-builder/${workflowId}/versions/${result.versionId}/migrate?fromVersionId=${previous}`,
          { state: { impactReport: result.impactReport } },
        );
      }
    },
    [workflowId, navigate, markClean, toSchema, t],
  );

  const isPublishing = saveDraftMutation.isPending || validateMutation.isPending;

  const shownVersion = viewingOld ? viewVersion : latestVersion;

  const conflictMessage = draftConflict
    ? t('concurrency.message', {
        user: draftConflict.updatedBy ?? t('concurrency.unknownUser'),
        time: draftConflict.currentUpdatedOn
          ? new Date(draftConflict.currentUpdatedOn).toLocaleString()
          : t('concurrency.unknownTime'),
      })
    : '';

  if (!isNew && latestFailed && !latestVersion) {
    return <DataErrorState onRetry={() => void refetchLatest()} />;
  }

  return (
    <ReactFlowProvider>
      <div className="flex h-full min-h-0 flex-col">
        <WorkflowToolbar
          definitionId={isNew ? undefined : workflowId}
          onSaveDraft={handleSaveDraft}
          onPublish={handlePublish}
          onCreateDraft={handleCreateDraft}
          isSaving={saveDraftMutation.isPending || createDefinitionMutation.isPending}
          isPublishing={isPublishing}
          isCreatingDraft={createDraftMutation.isPending}
          isPublished={isPublished}
          versionId={shownVersion?.id}
          versionNumber={shownVersion?.version}
          versionStatus={shownVersion?.status}
          viewingOldVersion={viewingOld}
          onOpenReadOnly={openReadOnly}
          onOpenLatest={openLatest}
        />

        {viewingOld ? (
          <div role="status" className="alert alert-warning rounded-none py-2 text-sm">
            <span>
              {t('versionsV2.viewingBanner', {
                version: viewVersion?.version,
                status: viewVersion?.status,
              })}
            </span>
            <button type="button" className="btn btn-sm" onClick={openLatest}>
              {t('versionsV2.backToLatest')}
            </button>
          </div>
        ) : (
          isPublished && (
            <div role="status" className="alert alert-info rounded-none py-2 text-sm">
              <span>{t('toolbar.publishedBanner', { version: latestVersion?.version })}</span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleCreateDraft}
                disabled={createDraftMutation.isPending}
              >
                {t('toolbar.editNewVersion')}
              </button>
            </div>
          )
        )}

        {draftConflict && conflictAck && (
          <div role="alert" className="alert alert-error rounded-none py-2 text-sm">
            <span>{conflictMessage}</span>
            <button type="button" className="btn btn-sm" onClick={handleReloadDraft}>
              {t('concurrency.reload')}
            </button>
          </div>
        )}

        <div className="flex flex-1 overflow-hidden">
          <ActivityPalette disabled={readOnly} />

          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <div className="min-h-0 flex-1">
              <WorkflowCanvas readOnly={readOnly} />
            </div>
            <ProblemsStrip />
          </div>

          <PropertyPanel readOnly={readOnly} />
        </div>

        {/* Non-dismissable: no backdrop click, no Escape — only Reload or Keep editing */}
        {draftConflict && !conflictAck && (
          <dialog open className="modal modal-open" aria-labelledby="draft-conflict-title">
            <div className="modal-box">
              <h3 id="draft-conflict-title" className="text-lg font-bold text-error">
                {t('concurrency.title')}
              </h3>
              <p className="mt-3 text-sm">{conflictMessage}</p>
              <div className="modal-action">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConflictAck(true)}
                >
                  {t('concurrency.keepEditing')}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleReloadDraft}
                >
                  {t('concurrency.reload')}
                </button>
              </div>
            </div>
          </dialog>
        )}

        <NewActivityDialog />

        {showPublishModal && latestVersion && (
          <PublishPreviewModal
            open={showPublishModal}
            onClose={() => setShowPublishModal(false)}
            definitionId={workflowId}
            versionId={latestVersion.id}
            validationErrors={publishIssues}
            onValidationErrors={issues => {
              showServerIssues(issues);
              setPublishIssues(issues);
            }}
            onPublished={handlePublished}
          />
        )}
      </div>
    </ReactFlowProvider>
  );
}
