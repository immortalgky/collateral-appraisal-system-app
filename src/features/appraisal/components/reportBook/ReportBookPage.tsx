import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Button from '@shared/components/Button';
import Icon from '@shared/components/Icon';
import ConfirmDialog from '@shared/components/ConfirmDialog';
import DataErrorState from '@shared/components/DataErrorState';
import UnsavedChangesDialog from '@shared/components/UnsavedChangesDialog';
import { useUnsavedChangesWarning } from '@shared/hooks/useUnsavedChangesWarning';
import { usePageReadOnly } from '@/shared/contexts/PageReadOnlyContext';
import { errorText } from '@/shared/utils/errorUtils';
import { useAppraisalId, useAppraisalReadOnly } from '../../context/AppraisalContext';
import {
  type OutlineItem,
  type ReportSection,
  reportBookKeys,
  fetchPartSeed,
  useCreateReportSection,
  useDeleteReportSection,
  useGetPartSeed,
  useGetReportBook,
  useGetReportOutline,
  useLatestBookPreviewJobId,
  useReorderReportSections,
  useSectionErrorToast,
  useSetPartHidden,
} from '../../api/reportBook';
import { useReportFormat } from '../../api/reportFormat';
import { useGetGalleryPhotos } from '../../api/gallery';
import { toGalleryImage } from '../../types/gallery';
import { useReportPreviewStore } from '../../store/reportPreviewStore';
import AppendixTab from '../tabs/AppendixTab';
import BookHeader from './BookHeader';
import BookOutline from './BookOutline';
import CustomSectionPane, { type DraftSeed, type SectionDraft } from './CustomSectionPane';
import PaneHeader from './PaneHeader';
import PaneSkeleton from './PaneSkeleton';
import ReplacedBanner from './ReplacedBanner';
import { draftFromSeed, seedDocFromPartHtml } from './seedDoc';
import SystemSectionPane from './SystemSectionPane';
import { useAutoToggle, useElementWidth } from './useElementWidth';
import { APPENDIX_KEY, INTRO_KEY, isShown, numberText, rowId, sectionIdOf } from './partMeta';
import { emptyDoc, parseSectionDoc, sameDoc, serializeSectionDoc, textOf } from './sectionDoc';

const draftOf = (s: ReportSection): SectionDraft => ({
  title: s.title,
  doc: parseSectionDoc(s.contentJson),
  startNewPage: s.startNewPage,
  orientation: s.orientation,
});

const isDirty = (draft: SectionDraft, s: ReportSection) =>
  draft.title.trim() !== s.title ||
  draft.startNewPage !== s.startNewPage ||
  draft.orientation !== s.orientation ||
  !sameDoc(draft.doc, parseSectionDoc(s.contentJson));

/** A "write my own" draft not saved yet: the seed it started from, and what is being typed. */
type SeedDraft = { seed: DraftSeed; draft: SectionDraft };

/** Changed from the seed it started from (the same rule the pane shows its Save by). */
const seedDirty = ({ seed, draft }: SeedDraft) =>
  draft.title.trim() !== (seed.untitled ? '' : seed.title.trim()) ||
  !sameDoc(draft.doc, seed.doc) ||
  draft.startNewPage !== true ||
  draft.orientation !== 'Portrait';

/** Container widths (px) where the page gives up a column; the container, not the viewport, because the side panel takes room. */
const RAIL_BELOW = 800;
const STACK_BELOW = 640;
/** Parts the system prints without a heading: "write my own" starts them without one too. */
const COVER_KEY = 'cover';
const UNTITLED_PARTS = new Set([COVER_KEY]);
/** How many characters of an untitled page's text name its outline row. */
const UNTITLED_PREVIEW = 30;
/** The outline row of a section that is being added: selected at once, replaced by the real one. */
const PENDING_ID = 'pending:new';
const OUTLINE_LIST_ID = 'report-book-outline-list';

const bySortOrder = (a: ReportSection, b: ReportSection) => a.sortOrder - b.sortOrder;

/** Where a new section goes at the end of an anchor: the API's rule, max + 1 (removals leave gaps). */
const endOf = (group: ReportSection[]) => Math.max(-1, ...group.map(s => s.sortOrder)) + 1;

/**
 * "สร้างเล่มรายงาน": the book's outline (left), the editor for the selected part (middle) and its
 * preview (right). `allowGenerate` is false for the embedded, view-only copy. `onDirtyChange` tells
 * the host when there are unsaved edits (false again on unmount), so it can guard its own tab switch.
 */
const ReportBookPage = ({
  allowGenerate = true,
  onDirtyChange,
}: {
  allowGenerate?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}) => {
  const { t } = useTranslation('appraisal');
  const queryClient = useQueryClient();
  const appraisalId = useAppraisalId();
  const readOnly = usePageReadOnly();
  const { isTerminalStatus: approved } = useAppraisalReadOnly();

  const outlineQuery = useGetReportOutline(appraisalId);
  const book = useGetReportBook(appraisalId).data;
  const format = useReportFormat(appraisalId);
  const gallery = useGetGalleryPhotos(appraisalId);
  const photos = useMemo(() => (gallery.data?.photos ?? []).map(toGalleryImage), [gallery.data]);
  const sections = useMemo(() => book?.sections ?? [], [book?.sections]);

  const create = useCreateReportSection();
  const reorder = useReorderReportSections();
  const remove = useDeleteReportSection();
  const setHidden = useSetPartHidden();
  const reportSectionError = useSectionErrorToast();

  const [selected, setSelected] = useState<string>();
  const [drafts, setDrafts] = useState<Record<string, SectionDraft>>({});
  // "Write my own" drafts by part key: nothing exists on the server until the first save.
  const [seedDrafts, setSeedDrafts] = useState<Record<string, SeedDraft>>({});
  // Counts the cancelled drafts, so a pane started again is a new one (its editor reads its doc once).
  const [draftEpoch, setDraftEpoch] = useState(0);
  // The part whose seed is being fetched for "write my own": its pane shows a spinner, not an empty editor.
  const [starting, setStarting] = useState<string>();
  // A section is being added after this row: its placeholder shows, and adding waits.
  const [pendingAdd, setPendingAdd] = useState<{ afterId: string } | null>(null);
  // The system text is being fetched again into a saved replacement (its "↺ system text" action).
  const [reloadingSeed, setReloadingSeed] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<OutlineItem | null>(null);
  // Row actions that ask first: delete a custom section, hide a system part.
  const [deleteTarget, setDeleteTarget] = useState<OutlineItem | null>(null);
  // `unsaved` is read when the dialog opens, so its text does not change while it closes.
  const [hideTarget, setHideTarget] = useState<{ item: OutlineItem; unsaved: boolean } | null>(
    null,
  );

  // Layout follows the container's width. A manual toggle holds until the container crosses its
  // threshold again (it remembers which side it was made on).
  const [rootRef, width] = useElementWidth();
  const measured = width !== undefined;
  const stacked = measured && width < STACK_BELOW;
  const autoRail = measured && width < RAIL_BELOW;
  const [rail, toggleRail] = useAutoToggle(autoRail);

  const items = useMemo(() => outlineQuery.data?.items ?? [], [outlineQuery.data]);
  const introItem = items.find(i => i.kind === 'system' && i.key === INTRO_KEY);
  const introReplaced = introItem?.status === 'replaced';
  const sectionOf = (id: string | null | undefined) => sections.find(s => s.id === id);
  const draftFor = (s: ReportSection) => drafts[s.id] ?? draftOf(s);

  // The book was re-rendered: the page numbers are new, and the API no longer calls them stale.
  const previewStatus = useReportPreviewStore(s =>
    appraisalId ? s.previews.get(appraisalId)?.status : undefined,
  );
  useEffect(() => {
    if (previewStatus !== 'ready') return;
    void queryClient.invalidateQueries({ queryKey: reportBookKeys.outline(appraisalId) });
  }, [previewStatus, appraisalId, queryClient]);

  // A preview that already exists is shown on open (a reload, or someone else made it).
  const adopt = useReportPreviewStore(s => s.adopt);
  const existing = useLatestBookPreviewJobId(appraisalId, outlineQuery.data);
  const existingJobId = existing?.jobId;
  const existingKnownDone = existing?.fromOutline;
  useEffect(() => {
    if (appraisalId && existingJobId) {
      adopt(appraisalId, existingJobId, { completed: existingKnownDone });
    }
  }, [appraisalId, existingJobId, existingKnownDone, adopt]);

  // The intro is always a draft of the system's text until it is saved as the appraiser's own.
  const introSeedQuery = useGetPartSeed(appraisalId, INTRO_KEY, !readOnly && !introReplaced);
  const introSeedHtml = introSeedQuery.data;
  const introTitle = introItem?.title;
  // The converter reads the part's styles, so it is asynchronous: its result is a query of its own.
  const introDocQuery = useQuery({
    queryKey: [
      ...reportBookKeys.partSeed(appraisalId, INTRO_KEY),
      'doc',
      introTitle,
      introSeedHtml,
    ],
    queryFn: () => seedDocFromPartHtml(introSeedHtml ?? '', introTitle ?? ''),
    enabled: introSeedHtml !== undefined && introTitle !== undefined,
    staleTime: Infinity,
  });
  const introDoc = introDocQuery.data;
  const introSeed = useMemo<DraftSeed | undefined>(
    () =>
      introDoc === undefined || introTitle === undefined
        ? undefined
        : {
            doc: introDoc,
            title: introTitle,
            anchorPartKey: INTRO_KEY,
            replacesPartKey: INTRO_KEY,
            sortOrder: endOf(sections.filter(s => s.anchorPartKey === INTRO_KEY)),
          },
    [introDoc, introTitle, sections],
  );
  const draftEntryOf = (key: string): SeedDraft | undefined =>
    seedDrafts[key] ??
    (key === INTRO_KEY && introSeed
      ? { seed: introSeed, draft: draftFromSeed(introSeed) }
      : undefined);

  const unsavedSections = sections.filter(s => drafts[s.id] && isDirty(drafts[s.id], s));
  const dirtySeedKeys = Object.keys(seedDrafts).filter(k => seedDirty(seedDrafts[k]));
  const unsavedIds = new Set<string>([
    ...unsavedSections.map(s => `c:${s.id}`),
    ...dirtySeedKeys.map(k => `s:${k}`),
  ]);
  const hasUnsaved = unsavedSections.length + dirtySeedKeys.length > 0 && !readOnly;
  const { blocker } = useUnsavedChangesWarning(hasUnsaved, {
    pathnameOnly: true, // the Documents page switches its tabs through ?tab=; it asks through onDirtyChange
  });
  useEffect(() => {
    onDirtyChange?.(hasUnsaved);
    return () => onDirtyChange?.(false);
  }, [hasUnsaved, onDirtyChange]);

  if (outlineQuery.isLoading) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Icon
          name="spinner"
          style="solid"
          className="size-6 animate-spin text-(--palette-primary-text)"
        />
      </div>
    );
  }
  // Only when there is nothing to show: a failed background refetch keeps the page it has.
  if ((outlineQuery.isError && !outlineQuery.data) || !appraisalId) {
    return (
      <DataErrorState
        variant="inline"
        title={t('reportBook.loadFailed')}
        message={(outlineQuery.error as Error | null)?.message}
        onRetry={() => outlineQuery.refetch()}
      />
    );
  }

  // Nothing chosen yet, or the part chosen is hidden: the book opens on its cover, else its first row.
  const shown = items.filter(isShown);
  const picked =
    shown.find(i => rowId(i) === selected) ??
    shown.find(i => i.kind === 'system' && i.key === COVER_KEY) ??
    shown[0];
  // A replaced intro opens on its replacement: the intro has no pane of its own to show.
  const introReplacement =
    picked?.kind === 'system' && picked.key === INTRO_KEY && picked.status === 'replaced'
      ? items.find(
          i => i.kind === 'custom' && sectionOf(i.sectionId)?.replacesPartKey === INTRO_KEY,
        )
      : undefined;
  const current = introReplacement ?? picked;
  const currentId = current ? rowId(current) : undefined;
  const currentSection =
    current?.kind === 'custom' ? sectionOf(sectionIdOf(rowId(current))) : undefined;
  // The system part open now, when it is not replaced: a draft of its text, or its own pane.
  const systemPart =
    current?.kind === 'system' && current.status !== 'replaced' && current.status !== 'hidden'
      ? current
      : undefined;
  const seedEntry = systemPart ? draftEntryOf(systemPart.key) : undefined;

  const selectSystem = (key: string) => setSelected(`s:${key}`);
  // An untitled page has no title to show: it is "Inserted page" and the start of its own text.
  const sectionLabel = (s: ReportSection) => {
    if (s.title.trim()) return s.title;
    const text = textOf(parseSectionDoc(s.contentJson)).replace(/\s+/g, ' ').trim();
    const start = text.length > UNTITLED_PREVIEW ? `${text.slice(0, UNTITLED_PREVIEW)}…` : text;
    const label = t('reportBook.outline.untitledPage');
    return start ? `${label} · ${start}` : label;
  };
  const labelOf = (item: OutlineItem) => {
    if (item.title.trim()) return item.title;
    const own = item.kind === 'custom' ? sectionOf(item.sectionId) : undefined;
    return own ? sectionLabel(own) : t('reportBook.untitled');
  };
  const titleOf = (id: string | null | undefined) => {
    const own = sectionOf(id);
    return own ? sectionLabel(own) : '';
  };
  const addSection = async (
    anchorPartKey: string,
    replacesPartKey: string | null,
    title: string,
    sortOrder: number,
  ) => {
    const { id } = await create.mutateAsync({
      appraisalId,
      title,
      contentJson: serializeSectionDoc(emptyDoc()),
      startNewPage: true,
      orientation: 'Portrait',
      anchorPartKey,
      replacesPartKey,
      sortOrder,
    });
    return id;
  };

  const insertAfter = async (item: OutlineItem) => {
    const own = item.kind === 'custom' ? sectionOf(item.sectionId) : undefined;
    const anchor = own?.anchorPartKey ?? item.key;
    const group = sections.filter(s => s.anchorPartKey === anchor).sort(bySortOrder);
    const index = own ? group.findIndex(s => s.id === own.id) + 1 : 0;
    if (pendingAdd) return; // one at a time: a second click while one is on its way does nothing
    // At once, before anything is asked of the server: the placeholder, selected, and the button spinning.
    const back = selected;
    setPendingAdd({ afterId: rowId(item) });
    setSelected(PENDING_ID);
    let id: string | undefined;
    try {
      // created at the end of its anchor: if the move below fails, it is left there
      id = await addSection(anchor, null, t('reportBook.newSectionTitle'), endOf(group));
      if (index < group.length) {
        // Not at the end of its anchor: renumber, so the new one lands where the user pointed.
        const order = [
          ...group.slice(0, index).map(s => s.id),
          id,
          ...group.slice(index).map(s => s.id),
        ];
        await reorder.mutateAsync({
          appraisalId,
          entries: order.map((sid, i) => ({ id: sid, anchorPartKey: anchor, sortOrder: i })),
        });
      }
      setSelected(`c:${id}`);
    } catch (error) {
      // Not created: the mutation's onError has toasted, and the page is where it was. Created but not
      // moved: the section exists, so it is selected, and the toast gives the known reason or says it
      // is not where they pointed.
      if (id) {
        setSelected(`c:${id}`);
        reportSectionError(error, t('reportBook.errors.addedNotMoved'));
      } else {
        setSelected(back);
      }
    } finally {
      setPendingAdd(null);
    }
  };

  // "Write my own": open a draft of what the system prints for the part. Nothing is saved until the
  // first Save. A part with no text to start from (404) starts with its title only.
  // The system's text for a part as a document (a 404: the title alone). Always asked for afresh.
  // The cover prints no heading, so its seed has none either.
  const seedDocOf = async (key: string, title: string) =>
    seedDocFromPartHtml(
      (await queryClient.fetchQuery({
        queryKey: reportBookKeys.partSeed(appraisalId, key),
        queryFn: () => fetchPartSeed(appraisalId, key),
        staleTime: 0,
      })) ?? '',
      title,
      { untitled: UNTITLED_PARTS.has(key) },
    );

  const startDraft = async (item: OutlineItem) => {
    if (starting) return; // one at a time: a second click while one is on its way does nothing
    if (seedDrafts[item.key]) {
      setSelected(`s:${item.key}`);
      return;
    }
    setStarting(item.key);
    try {
      const seed: DraftSeed = {
        doc: await seedDocOf(item.key, item.title),
        title: item.title,
        untitled: UNTITLED_PARTS.has(item.key),
        anchorPartKey: item.key,
        replacesPartKey: item.key,
        sortOrder: endOf(sections.filter(s => s.anchorPartKey === item.key)),
      };
      setSeedDrafts(prev => ({ ...prev, [item.key]: { seed, draft: draftFromSeed(seed) } }));
      setSelected(`s:${item.key}`);
    } catch (error) {
      toast.error(errorText(error, t('reportBook.saveFailed')));
    } finally {
      setStarting(undefined);
    }
  };

  const dropDraft = (id: string) =>
    setDrafts(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });

  // A part goes back to the system's text (its replacement is gone, or a draft was thrown away): any
  // draft of it, and every seed we kept of it, is dropped, so the next one is made from the system's
  // text as it is now, never from what was left over.
  const resetPartDraft = (key: string) => {
    setSeedDrafts(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    queryClient.removeQueries({ queryKey: reportBookKeys.partSeed(appraisalId, key) });
    setDraftEpoch(n => n + 1);
  };

  const deleteSection = (item: OutlineItem) => {
    const section = sectionOf(item.sectionId);
    if (!section) return setDeleteTarget(null);
    remove.mutate(
      { appraisalId, sectionId: section.id },
      {
        onSuccess: () => {
          dropDraft(section.id);
          if (section.replacesPartKey) resetPartDraft(section.replacesPartKey);
          if (selected === `c:${section.id}`) {
            setSelected(section.replacesPartKey ? `s:${section.replacesPartKey}` : undefined);
          }
          setDeleteTarget(null);
        },
        onError: () => setDeleteTarget(null),
      },
    );
  };

  const hidePart = (item: OutlineItem, hidden: boolean) =>
    setHidden.mutate(
      { appraisalId, key: item.key, hidden },
      {
        onSuccess: () => {
          // a hidden part is not printed: its unsaved "write my own" draft must not keep guarding the page
          if (hidden) resetPartDraft(item.key);
        },
        onSettled: () => setHideTarget(null),
      },
    );

  const restorePart = (item: OutlineItem) => {
    const sectionId = item.replacedBySectionId;
    if (!sectionId) return;
    remove.mutate(
      { appraisalId, sectionId },
      {
        onSuccess: () => {
          dropDraft(sectionId);
          resetPartDraft(item.key);
          setRestoreTarget(null);
          selectSystem(item.key);
        },
        onError: () => setRestoreTarget(null),
      },
    );
  };

  const partTitle = (key: string) =>
    items.find(i => i.kind === 'system' && i.key === key)?.title ?? key;
  const staleLabels = [
    ...unsavedSections.map(s => `${sectionLabel(s)} (${t('reportBook.unsavedTag')})`),
    ...dirtySeedKeys.map(k => `${partTitle(k)} (${t('reportBook.unsavedTag')})`),
  ];

  const draft = currentSection ? draftFor(currentSection) : undefined;
  const dirty = !!(currentSection && draft && isDirty(draft, currentSection));
  const replacesTitle = currentSection?.replacesPartKey
    ? (items.find(i => i.kind === 'system' && i.key === currentSection.replacesPartKey)?.title ??
      '')
    : '';

  // The PDF is older than the book: what changed (an unsaved edit), or that the outline moved on.
  const stale = staleLabels.length > 0 || !!outlineQuery.data?.pagesStale;
  const staleHint =
    staleLabels.length > 0
      ? t('reportBook.header.staleList', { list: staleLabels.join(' · ') })
      : t('reportBook.header.staleGeneric');

  return (
    <div ref={rootRef} className="flex flex-col gap-3">
      <BookHeader
        appraisalId={appraisalId}
        format={format}
        outline={outlineQuery.data}
        stale={stale}
        staleHint={staleHint}
        openAtPage={current?.startPage}
        canEdit={!readOnly}
        showGenerate={allowGenerate}
        canGenerate={allowGenerate && !approved}
        approved={approved}
        onPickItem={item => setSelected(rowId(item))}
      />

      {approved && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <span>
            <strong>{t('reportBook.approvedBanner.title')}</strong>{' '}
            {t('reportBook.approvedBanner.body')}
          </span>
          <Link
            to={`/standalone/appraisal-data-correction/${appraisalId}`}
            className="font-semibold underline"
          >
            {t('reportBook.approvedBanner.link')} →
          </Link>
        </div>
      )}

      <div
        className={clsx(
          'grid items-stretch gap-4',
          stacked ? 'grid-cols-1' : 'h-[max(36rem,calc(100vh-18rem))]',
        )}
        style={
          stacked
            ? undefined
            : {
                gridTemplateColumns: `${rail ? '3.5rem' : 'minmax(15rem,22rem)'} minmax(0,1fr)`,
              }
        }
      >
        {stacked ? (
          <div className="flex items-center gap-2 rounded-2xl border border-(--palette-line) bg-(--palette-surface) p-3">
            <label htmlFor="report-book-section" className="sr-only">
              {t('reportBook.outline.jump')}
            </label>
            <select
              id="report-book-section"
              className="select min-w-0 flex-1"
              value={pendingAdd ? PENDING_ID : currentId}
              onChange={e => setSelected(e.target.value)}
            >
              {pendingAdd && <option value={PENDING_ID}>{t('reportBook.pending.newPage')}</option>}
              {shown.map(item => (
                <option key={rowId(item)} value={rowId(item)}>
                  {`${numberText(item) && numberText(item) !== '–' ? `${numberText(item)}. ` : ''}${labelOf(item)}${item.kind === 'system' && item.status === 'hidden' ? ` (${t('reportBook.outline.hiddenShort')})` : ''}`}
                </option>
              ))}
            </select>
            {!readOnly && current?.insertable && current.status !== 'replaced' && (
              <button
                type="button"
                aria-label={t('reportBook.outline.addAfter', { title: labelOf(current) })}
                aria-busy={!!pendingAdd}
                disabled={!!pendingAdd}
                onClick={() => insertAfter(current)}
                className="inline-flex h-[2.1429rem] shrink-0 cursor-pointer items-center gap-1.5 rounded-ctl border border-(--palette-input-edge) px-3 text-xs font-medium text-(--palette-ink) hover:bg-(--palette-surface-3) disabled:cursor-default disabled:text-(--palette-ink-2)"
              >
                {pendingAdd ? (
                  <>
                    <Icon name="spinner" style="solid" className="animate-spin" />
                    {t('reportBook.pending.adding')}
                  </>
                ) : (
                  t('reportBook.outline.add')
                )}
              </button>
            )}
          </div>
        ) : (
          <section className="flex min-h-0 flex-col rounded-2xl border border-(--palette-line) bg-(--palette-surface)">
            <div
              className={clsx(
                'flex items-center gap-2 py-3.5',
                rail ? 'justify-center px-1' : 'justify-between px-4',
              )}
            >
              {!rail && (
                <div className="flex min-w-0 items-baseline gap-2">
                  <h3 className="text-base font-semibold text-(--palette-ink)">
                    {t('reportBook.outline.title')}
                  </h3>
                  <span className="truncate text-xs text-(--palette-ink-2)">
                    {t('reportBook.outline.orderNote')}
                  </span>
                </div>
              )}
              <button
                type="button"
                aria-expanded={!rail}
                aria-controls={OUTLINE_LIST_ID}
                aria-label={
                  rail ? t('reportBook.outline.expand') : t('reportBook.outline.collapse')
                }
                title={rail ? t('reportBook.outline.expand') : t('reportBook.outline.collapse')}
                onClick={toggleRail}
                className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-(--palette-ink-2) hover:bg-(--palette-surface-3)"
              >
                <Icon
                  name={rail ? 'angles-right' : 'angles-left'}
                  style="solid"
                  className="size-3.5"
                />
              </button>
            </div>
            <div
              id={OUTLINE_LIST_ID}
              className="min-h-0 flex-1 overflow-y-auto border-t border-(--palette-line-soft) pt-2"
            >
              <BookOutline
                items={items}
                selectedId={currentId}
                onSelect={setSelected}
                unsavedIds={unsavedIds}
                readOnly={readOnly}
                onInsertAfter={insertAfter}
                labelOf={labelOf}
                onReplace={startDraft}
                onRestore={setRestoreTarget}
                onDelete={setDeleteTarget}
                isReplacement={i => !!sectionOf(i.sectionId)?.replacesPartKey}
                onHide={item => setHideTarget({ item, unsaved: unsavedIds.has(rowId(item)) })}
                onShow={item => hidePart(item, false)}
                pendingAdd={pendingAdd}
                startingKey={starting}
                collapsed={rail}
              />
            </div>
          </section>
        )}

        <section
          className={clsx(
            'flex min-h-0 flex-col rounded-2xl border border-(--palette-line) bg-(--palette-surface)',
            // Each pane keeps its header and scrolls its own body; stacked, the page scrolls instead.
            stacked ? 'min-h-[24rem]' : 'overflow-hidden',
          )}
        >
          {pendingAdd ? (
            <PaneSkeleton />
          ) : (
            <>
              {currentSection && draft && !gallery.isLoading && (
                <div className="relative flex min-h-0 flex-1 flex-col">
                  <CustomSectionPane
                    key={currentSection.id}
                    appraisalId={appraisalId}
                    section={currentSection}
                    item={current}
                    draft={draft}
                    dirty={dirty}
                    readOnly={readOnly}
                    replacesTitle={replacesTitle}
                    photos={photos}
                    loadSeed={
                      currentSection.replacesPartKey
                        ? () => {
                            setReloadingSeed(true);
                            return seedDocOf(
                              currentSection.replacesPartKey!,
                              partTitle(currentSection.replacesPartKey!),
                            ).finally(() => setReloadingSeed(false));
                          }
                        : undefined
                    }
                    onDraft={patch =>
                      setDrafts(prev => ({
                        ...prev,
                        [currentSection.id]: {
                          ...(prev[currentSection.id] ?? draftOf(currentSection)),
                          ...patch,
                        },
                      }))
                    }
                    onDeleted={() => {
                      dropDraft(currentSection.id);
                      if (currentSection.replacesPartKey)
                        resetPartDraft(currentSection.replacesPartKey);
                      setSelected(
                        currentSection.replacesPartKey
                          ? `s:${currentSection.replacesPartKey}`
                          : `s:${INTRO_KEY}`,
                      );
                    }}
                  />
                  {reloadingSeed && (
                    // the text is on its way into the editor: the pane answers at once, the editor stays
                    <div className="absolute inset-0 z-20 flex flex-col bg-(--palette-surface)/85">
                      <PaneSkeleton />
                    </div>
                  )}
                </div>
              )}
              {current?.kind === 'custom' && !currentSection && (
                <div className="flex h-40 items-center justify-center">
                  <Icon
                    name="spinner"
                    style="solid"
                    className="size-6 animate-spin text-(--palette-primary-text)"
                  />
                </div>
              )}

              {systemPart && seedEntry && (
                <CustomSectionPane
                  // Remounts once saved: the section then exists, and the page switches to it.
                  key={`draft:${systemPart.key}:${draftEpoch}`}
                  appraisalId={appraisalId}
                  seed={seedEntry.seed}
                  item={systemPart}
                  draft={seedEntry.draft}
                  readOnly={readOnly}
                  replacesTitle={systemPart.title}
                  photos={photos}
                  onDraft={patch =>
                    setSeedDrafts(prev => ({
                      ...prev,
                      [systemPart.key]: {
                        seed: seedEntry.seed,
                        draft: { ...(prev[systemPart.key]?.draft ?? seedEntry.draft), ...patch },
                      },
                    }))
                  }
                  onCancelDraft={() => {
                    // Gone: the part shows its system section again. The intro is always a draft, so it
                    // starts over from a fresh seed.
                    resetPartDraft(systemPart.key);
                    if (systemPart.key === INTRO_KEY) void introSeedQuery.refetch();
                  }}
                  onCreated={id => {
                    resetPartDraft(systemPart.key);
                    setSelected(`c:${id}`);
                  }}
                />
              )}
              {systemPart && !seedEntry && systemPart.key === INTRO_KEY && !readOnly && (
                <PaneSkeleton />
              )}

              {current &&
                current.kind === 'system' &&
                current.key === APPENDIX_KEY &&
                current.status !== 'hidden' &&
                !seedEntry &&
                (current.status === 'replaced' ? (
                  // The files stay stored; the book just does not print them, so no upload UI is shown.
                  <div className="flex min-h-0 flex-1 flex-col">
                    <PaneHeader
                      title={current.title}
                      aside={t('reportBook.system.notPrintedReplaced')}
                    />
                    <div className="min-h-0 flex-1 overflow-y-auto p-5">
                      <ReplacedBanner
                        title={titleOf(current.replacedBySectionId)}
                        readOnly={readOnly}
                        onRestore={() => setRestoreTarget(current)}
                      />
                    </div>
                  </div>
                ) : (
                  <AppendixTab
                    book={{
                      title: current.title,
                      pages: outlineQuery.data?.appendixGroups,
                      onReplace:
                        current.replaceable && !readOnly ? () => startDraft(current) : undefined,
                      starting: starting === current.key,
                    }}
                  />
                ))}

              {current && current.kind === 'system' && current.status === 'hidden' && (
                // Not printed: nothing to preview or edit, only the way back
                <div className="flex min-h-0 flex-1 flex-col">
                  <PaneHeader title={current.title} aside={t('reportBook.outline.hiddenLabel')} />
                  <div className="flex flex-col items-start gap-3 p-5">
                    <p className="w-full rounded-xl bg-(--palette-surface-2) px-4 py-3 text-sm text-(--palette-ink)">
                      {t('reportBook.hide.banner')}
                    </p>
                    {!readOnly && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        isLoading={setHidden.isPending}
                        onClick={() => hidePart(current, false)}
                      >
                        {t('reportBook.hide.showSection')}
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {current &&
                current.kind === 'system' &&
                current.status !== 'hidden' &&
                current.key !== APPENDIX_KEY &&
                !seedEntry &&
                !(systemPart?.key === INTRO_KEY && !readOnly) && (
                  <SystemSectionPane
                    key={current.key}
                    item={current}
                    format={format}
                    readOnly={readOnly}
                    replacedByTitle={titleOf(current.replacedBySectionId)}
                    onReplace={() => startDraft(current)}
                    onRestore={() => setRestoreTarget(current)}
                    onHide={() =>
                      setHideTarget({ item: current, unsaved: unsavedIds.has(rowId(current)) })
                    }
                    starting={starting === current.key}
                  />
                )}
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        isOpen={!!restoreTarget}
        onClose={() => setRestoreTarget(null)}
        onConfirm={() => restoreTarget && restorePart(restoreTarget)}
        variant="danger"
        isLoading={remove.isPending}
        title={t('reportBook.custom.deleteRestore')}
        message={t('reportBook.custom.deleteRestoreConfirm')}
      />
      <ConfirmDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteSection(deleteTarget)}
        variant="danger"
        isLoading={remove.isPending}
        title={
          sectionOf(deleteTarget?.sectionId)?.replacesPartKey
            ? t('reportBook.custom.deleteRestore')
            : t('reportBook.custom.delete')
        }
        message={
          sectionOf(deleteTarget?.sectionId)?.replacesPartKey
            ? t('reportBook.custom.deleteRestoreConfirm')
            : t('reportBook.custom.deleteConfirm')
        }
      />
      <ConfirmDialog
        isOpen={!!hideTarget}
        onClose={() => setHideTarget(null)}
        onConfirm={() => hideTarget && hidePart(hideTarget.item, true)}
        variant="warning"
        isLoading={setHidden.isPending}
        title={t('reportBook.hide.title')}
        message={
          hideTarget?.unsaved ? t('reportBook.hide.messageUnsaved') : t('reportBook.hide.message')
        }
        confirmText={t('reportBook.hide.confirm')}
      />
      <UnsavedChangesDialog blocker={blocker} />
    </div>
  );
};

export default ReportBookPage;
