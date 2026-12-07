import { useCallback, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { closeHistory } from '@tiptap/pm/history';
import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import Button from '@shared/components/Button';
import ConfirmDialog from '@shared/components/ConfirmDialog';
import Icon from '@shared/components/Icon';
import Switch from '@shared/components/inputs/Switch';
import type { GalleryImage } from '../../types/gallery';
import {
  type OutlineItem,
  type ReportSection,
  type SectionOrientation,
  useCreateReportSection,
  useDeleteReportSection,
  useUpdateReportSection,
} from '../../api/reportBook';
import { MenuPicker } from './EditorMenus';
import { useSheetZoom } from './sheetZoom';
import ZoomControl from './ZoomControl';
import OrientationToggle from './OrientationToggle';
import PaneHeader, { StatusPill } from './PaneHeader';
import SectionEditor from './SectionEditor';
import {
  type DocNode,
  ensureTitle,
  hasTitleLine,
  normalizeTitle,
  sameDoc,
  serializeSectionDoc,
  textOf,
  titleOf,
} from './sectionDoc';
import { pageText } from './partMeta';

/** What the editor holds for one section. Kept by the page, so switching rows loses nothing. */
export interface SectionDraft {
  title: string;
  doc: DocNode;
  startNewPage: boolean;
  orientation: SectionOrientation;
}

/**
 * The system's own text for a part, to start a section from: "write my own" opens the editor on this
 * and nothing exists (or is saved) until the user saves.
 */
export interface DraftSeed {
  /** The starting document, from `seedDocFromPartHtml`; its first line is the title. */
  doc: DocNode;
  title: string;
  /**
   * The system prints no heading for this part (the cover): the seed has no title line and "print a
   * heading" starts off. Build the seed with `seedDocFromPartHtml(html, title, { untitled: true })`.
   */
  untitled?: boolean;
  /** What the new section will be anchored to and replace (a replacement: both are the part's key). */
  anchorPartKey: string;
  replacesPartKey: string | null;
}

interface CustomSectionPaneProps {
  appraisalId: string;
  /** The saved section being edited. Leave it out, and pass `seed`, to start a draft from the system's text. */
  section?: ReportSection;
  /** Draft mode (no `section`): see DraftSeed. */
  seed?: DraftSeed;
  item: OutlineItem | undefined;
  draft: SectionDraft;
  /** Edited since it was saved. In draft mode it is worked out here, against the seed. */
  dirty?: boolean;
  readOnly: boolean;
  /** Title of the system part this section replaces (empty = it is an inserted section). */
  replacesTitle: string;
  photos: GalleryImage[];
  onDraft: (patch: Partial<SectionDraft>) => void;
  /** Saved section deleted. */
  onDeleted?: () => void;
  /** Draft mode: the first save made the section; switch to it. */
  onCreated?: (sectionId: string) => void;
  /**
   * A fresh seed of the system's text for this part, built from the current data (the title line
   * first). With it, a saved replacement offers "load the system text again"; without it, the item is left out.
   */
  loadSeed?: () => Promise<DocNode>;
  /** Draft mode: "Cancel" in the header. Asked for confirmation when the draft was edited; the page drops the draft. */
  onCancelDraft?: () => void;
}

/** Does a seed hold anything below its title line: text, a table, a list, a box? */
const seedHasBody = (doc: DocNode): boolean =>
  (hasTitleLine(doc) ? (doc.content ?? []).slice(1) : (doc.content ?? [])).some(
    n =>
      n.type !== 'paragraph' ||
      textOf(n).trim() !== '' ||
      (n.content ?? []).some(c => c.type !== 'text'),
  );

/**
 * Editor for one custom section: the rich text (its first line is the title), save, a settings
 * popover (page, paper) and delete (delete of a replacement restores the original).
 */
const CustomSectionPane = ({
  appraisalId,
  section,
  seed,
  item,
  draft,
  dirty: savedDirty = false,
  readOnly,
  replacesTitle,
  photos,
  onDraft,
  onDeleted,
  onCreated,
  loadSeed,
  onCancelDraft,
}: CustomSectionPaneProps) => {
  const { t } = useTranslation('appraisal');
  const update = useUpdateReportSection();
  const create = useCreateReportSection();
  const remove = useDeleteReportSection();
  const isDraft = !section;
  const anchorPartKey = section?.anchorPartKey ?? seed?.anchorPartKey ?? '';
  const replacesPartKey = section ? section.replacesPartKey : (seed?.replacesPartKey ?? null);
  // in a draft, "unsaved" is "changed from the seed" (a section that is not saved cannot be clean)
  const dirty = isDraft
    ? !!seed &&
      (normalizeTitle(draft.title) !== (seed.untitled ? '' : normalizeTitle(seed.title)) ||
        !sameDoc(draft.doc, seed.doc) ||
        draft.startNewPage !== true ||
        draft.orientation !== 'Portrait')
    : savedDirty;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmReload, setConfirmReload] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const zoom = useSheetZoom();
  const [fit, setFit] = useState(1);
  const [reloading, setReloading] = useState(false);
  const editorRef = useRef<Editor | null>(null);
  const onEditor = useCallback((e: Editor | null) => {
    editorRef.current = e;
  }, []);
  // An untitled page (no heading printed) has an empty title and no title line. Turning it on or
  // off remakes the editor: its schema differs.
  const [mode, setMode] = useState(() => {
    // Untitled = an empty title. The one other case is the title line the user just turned on
    // and has not filled yet (an empty first heading): a section being titled, not a heading.
    const printTitle =
      !!draft.title.trim() || (hasTitleLine(draft.doc) && !textOf(draft.doc.content![0]).trim());
    // An older section with no title line gets one built from its stored title.
    return {
      printTitle,
      initialDoc: printTitle ? ensureTitle(draft.doc, draft.title) : draft.doc,
      rev: 0,
    };
  });
  const { printTitle } = mode;
  const replacement = !!replacesPartKey;
  const hasNumber = item?.number != null && item.number !== '';
  // A numbered part keeps its title line (the contents list it, and its number stays): it can only be
  // left out of print (`hideTitle` on the line). An insertion or an unnumbered part can go without a
  // title altogether: no title line, no number, no line in the contents.
  const mustTitle = replacement && hasNumber;
  const titleHidden = hasTitleLine(draft.doc) && draft.doc.content?.[0].attrs?.hideTitle === true;
  const titleMissing = !readOnly && printTitle && !draft.title.trim();

  /** Marks the title line as not printed, or printed again; the editor takes it as one edit (Undo reverts it). */
  const setTitleHidden = (hide: boolean) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor
      .chain()
      .command(({ tr, state }) => {
        const first = state.doc.firstChild;
        if (first?.type.name !== 'heading') return false;
        tr.setNodeMarkup(0, undefined, { ...first.attrs, hideTitle: hide ? true : null });
        return true;
      })
      .run();
  };
  const setPrintTitle = (on: boolean) => {
    const body = (hasTitleLine(draft.doc) ? draft.doc.content?.slice(1) : draft.doc.content) ?? [];
    const doc: DocNode = on
      ? { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 } }, ...body] }
      : { type: 'doc', content: body.length ? body : [{ type: 'paragraph' }] };
    setMode(m => ({ printTitle: on, initialDoc: doc, rev: m.rev + 1 }));
    onDraft({ doc, title: '' });
  };
  /** The system's text goes into the editor as one edit: unsaved until Save, and Undo brings the old text back. */
  const reload = async () => {
    if (!loadSeed) return;
    setConfirmReload(false);
    setReloading(true);
    try {
      const fresh = await loadSeed();
      // a title that was left out of print stays left out
      const seeded: DocNode =
        titleHidden && hasTitleLine(fresh)
          ? {
              ...fresh,
              content: [
                { ...fresh.content![0], attrs: { ...fresh.content![0].attrs, hideTitle: true } },
                ...fresh.content!.slice(1),
              ],
            }
          : fresh;
      // nothing to put in the editor: keep what is there (an empty seed would wipe the section)
      if (!seedHasBody(seeded)) throw new Error('empty seed');
      if (printTitle) {
        // one history event of its own: not joined to the typing before it, and nothing after it
        // (the seed is already mended, so no table fix-up follows as a step of its own)
        editorRef.current
          ?.chain()
          .command(({ tr }) => {
            closeHistory(tr);
            return true;
          })
          .setContent(seeded, { emitUpdate: true })
          .run();
      } else {
        // an untitled page takes a title line again: the editor is remade for it
        setMode(m => ({ printTitle: true, initialDoc: seeded, rev: m.rev + 1 }));
        onDraft({ doc: seeded, title: titleOf(seeded) });
      }
    } catch {
      toast.error(t('reportBook.custom.reloadFailed'));
    } finally {
      setReloading(false);
    }
  };
  const deleteLabel = replacement
    ? t('reportBook.custom.deleteRestore')
    : t('reportBook.custom.delete');

  const whole = printTitle ? ensureTitle(draft.doc, draft.title) : draft.doc;
  const body = {
    appraisalId,
    anchorPartKey,
    replacesPartKey,
    title: printTitle ? titleOf(whole) : '',
    contentJson: serializeSectionDoc(whole, { untitled: !printTitle }),
    startNewPage: draft.startNewPage,
    orientation: draft.orientation,
  };
  // What the API refused last: the same body is not sent again until something in it changes.
  // Only a refusal that repeats (400 / 409, not the count cap): a network or server error leaves Save open to retry.
  const bodyKey = JSON.stringify(body);
  const [refused, setRefused] = useState<string | null>(null);
  const save = () => {
    const onError = (error: unknown) => {
      const e = error as {
        response?: { status?: number };
        apiError?: { errorCode?: string | null };
      } | null;
      const status = e?.response?.status;
      // TOO_MANY_SECTIONS is about the book's count, not this body: it can pass after a delete
      if ((status === 400 || status === 409) && e?.apiError?.errorCode !== 'TOO_MANY_SECTIONS') {
        setRefused(bodyKey);
      }
    };
    if (section) {
      update.mutate(
        { ...body, sectionId: section.id },
        { onSuccess: () => toast.success(t('reportBook.saved')), onError },
      );
    } else if (seed) {
      // the first save: the section is made now, from what is in the editor
      create.mutate(body, {
        onSuccess: ({ id }) => {
          toast.success(t('reportBook.saved'));
          onCreated?.(id);
        },
        onError,
      });
    }
  };
  const saving = update.isPending || create.isPending;

  const doDelete = () =>
    section &&
    remove.mutate(
      { appraisalId, sectionId: section.id },
      {
        onSuccess: () => {
          setConfirmDelete(false);
          onDeleted?.();
        },
        onError: () => setConfirmDelete(false),
      },
    );

  const heading = printTitle
    ? `${hasNumber ? `${item.number}. ` : ''}${draft.title || t('reportBook.untitled')}`
    : replacement
      ? `${replacesTitle} · ${t('reportBook.custom.noHeading')}`
      : t('reportBook.custom.untitledPage');
  // what differs from the defaults (portrait, starts a new page), shown without opening the popover
  const nonDefault = [
    draft.orientation === 'Landscape' ? t('reportBook.custom.landscape') : '',
    draft.startNewPage ? '' : t('reportBook.custom.samePage'),
  ]
    .filter(Boolean)
    .join(' · ');
  const pages = item
    ? pageText(item, t('reportBook.outline.pagePrefix')).replace(/^\S+\s/, '')
    : '';
  const sameBoth = `${pages ? `${t('reportBook.pagesInPreview', { pages })} · ` : ''}${t('reportBook.custom.sameBothFormats')}`;

  const deleteButton = (
    <Button
      type="button"
      variant="dangerOutline"
      size="sm"
      aria-label={deleteLabel}
      title={deleteLabel}
      onClick={() => setConfirmDelete(true)}
    >
      <Icon name="trash" style="solid" className="size-3" />
    </Button>
  );

  return (
    // A container query, not a viewport one: the pane's width depends on the app's side panels.
    <div className="@container flex min-h-0 flex-1 flex-col">
      <PaneHeader
        title={heading}
        sub={
          <>
            <span className="shrink-0 rounded bg-blue-50 px-1.5 text-xs font-semibold text-blue-700">
              {t('reportBook.outline.tagCustom')}
            </span>
            {/* paper and page settings that differ from the defaults: a chip beside the tag, not a line of its own */}
            {nonDefault && (
              <span className="shrink-0 rounded bg-(--palette-surface-3) px-1.5 font-medium text-(--palette-ink-2)">
                {nonDefault}
              </span>
            )}
            {isDraft ? (
              <span
                className="min-w-0 truncate font-medium text-(--palette-warn)"
                title={t('reportBook.custom.draftHint')}
              >
                {t('reportBook.custom.draftHint')}
              </span>
            ) : (
              <span className="min-w-0 truncate" title={sameBoth}>
                {sameBoth}
              </span>
            )}
          </>
        }
        tools={<ZoomControl state={zoom} fitScale={fit} />}
        actions={
          <>
            {readOnly ? (
              <StatusPill tone="locked">{t('reportBook.approvedLocked')}</StatusPill>
            ) : (
              <>
                {/* a draft is never "saved": the hint says what it is, and the pill only when it is edited */}
                {(!isDraft || dirty) && (
                  <StatusPill
                    tone={dirty ? 'unsaved' : 'saved'}
                    // narrow: only the dot on Save says it (below)
                    className={dirty ? 'hidden @min-[44rem]:inline' : ''}
                  >
                    {dirty ? t('reportBook.unsavedPill') : t('reportBook.savedPill')}
                  </StatusPill>
                )}
                {isDraft && onCancelDraft && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => (dirty ? setConfirmCancel(true) : onCancelDraft())}
                  >
                    {t('reportBook.custom.cancelDraft')}
                  </Button>
                )}
                <span
                  className="relative inline-flex"
                  title={dirty ? t('reportBook.unsavedPill') : undefined}
                >
                  <Button
                    type="button"
                    size="sm"
                    variant={dirty ? 'primary' : 'secondary'}
                    disabled={!dirty || saving || titleMissing || refused === bodyKey}
                    onClick={save}
                  >
                    {t('reportBook.save')}
                  </Button>
                  {dirty && (
                    <span
                      aria-hidden
                      className="absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-(--palette-surface) bg-(--palette-warn) @min-[44rem]:hidden"
                    />
                  )}
                </span>
              </>
            )}
            {/* a draft has the same settings: print title, new page and orientation are saved with it on the first save */}
            <Popover className="relative">
              {({ open }) => (
                <>
                  <PopoverButton
                    disabled={readOnly}
                    aria-label={t('reportBook.custom.settingsAria')}
                    title={t('reportBook.custom.settingsAria')}
                    className={clsx(
                      'flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-(--palette-line-strong) px-2.5 text-xs font-medium text-(--palette-ink) hover:bg-(--palette-surface-3) disabled:cursor-not-allowed disabled:opacity-50',
                      open && 'bg-(--palette-accent-wash) text-(--palette-accent-ink)',
                    )}
                  >
                    <Icon name="gear" style="regular" className="size-3.5" />
                    <span className="hidden @min-[36rem]:inline">
                      {t('reportBook.custom.settings')}
                    </span>
                  </PopoverButton>
                  <PopoverPanel
                    focus
                    anchor={{ to: 'bottom end', gap: 6 }}
                    className="z-50 flex w-80 flex-col gap-3 rounded-xl border border-(--palette-line) bg-(--palette-surface) p-4 shadow-(--palette-shadow-lift)"
                  >
                    <Switch
                      label={t('reportBook.custom.printTitle')}
                      description={
                        mustTitle ? t('reportBook.custom.printTitleNumbered') : undefined
                      }
                      checked={mustTitle ? !titleHidden : printTitle}
                      onChange={on => (mustTitle ? setTitleHidden(!on) : setPrintTitle(on))}
                      size="sm"
                      variant="primary"
                    />
                    <Switch
                      label={t('reportBook.custom.newPage')}
                      checked={draft.startNewPage}
                      onChange={startNewPage => onDraft({ startNewPage })}
                      size="sm"
                      variant="primary"
                    />
                    <div className="flex items-center justify-between gap-2 text-sm font-medium text-(--palette-ink)">
                      {t('reportBook.custom.orientation')}
                      <OrientationToggle
                        value={draft.orientation}
                        onChange={orientation => onDraft({ orientation })}
                      />
                    </div>
                    {replacement && (
                      <p className="rounded-lg bg-(--palette-surface-2) px-3 py-2 text-xs text-(--palette-ink-2)">
                        {t('reportBook.custom.replaces')} <strong>{replacesTitle}</strong> ·{' '}
                        {hasNumber
                          ? t('reportBook.custom.replacesNote')
                          : t('reportBook.custom.replacesNoteNoNumber')}
                      </p>
                    )}
                  </PopoverPanel>
                </>
              )}
            </Popover>
            {!readOnly && !isDraft && replacement && (
              <MenuPicker
                ariaLabel={t('reportBook.custom.systemMenu')}
                panelWidth="w-60"
                triggerClassName="h-8 border border-(--palette-line-strong) px-2.5 font-medium"
                label={
                  <>
                    <Icon name="rotate-left" style="regular" className="size-3.5" />
                    <span className="hidden @min-[36rem]:inline">
                      {t('reportBook.custom.systemMenu')}
                    </span>
                  </>
                }
                items={[
                  ...(loadSeed
                    ? [
                        {
                          key: 'reload',
                          label: t('reportBook.custom.reloadSystem'),
                          disabled: reloading,
                          onSelect: () => (dirty ? setConfirmReload(true) : void reload()),
                        },
                      ]
                    : []),
                  {
                    key: 'useSystem',
                    label: t('reportBook.custom.useSystem'),
                    onSelect: () => setConfirmDelete(true),
                  },
                ]}
              />
            )}
            {!readOnly && !isDraft && !replacement && deleteButton}
          </>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col p-5">
        <SectionEditor
          key={mode.rev}
          appraisalId={appraisalId}
          initialDoc={mode.initialDoc}
          titled={printTitle}
          orientation={draft.orientation}
          onEditor={onEditor}
          zoom={zoom}
          onFit={setFit}
          // the cover prints raw in the book: no running header, no page number
          runningBands={replacesPartKey !== 'cover'}
          onChange={doc => onDraft({ doc, title: printTitle ? titleOf(doc) : '' })}
          readOnly={readOnly}
          photos={photos}
          number={hasNumber ? `${item.number}.` : ''}
          titleMissing={titleMissing}
        />
      </div>

      <ConfirmDialog
        isOpen={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => {
          setConfirmCancel(false);
          onCancelDraft?.();
        }}
        variant="warning"
        title={t('reportBook.custom.discardTitle')}
        message={t('reportBook.custom.discardMessage')}
        confirmText={t('reportBook.custom.discardAction')}
      />
      <ConfirmDialog
        isOpen={confirmReload}
        onClose={() => setConfirmReload(false)}
        onConfirm={() => void reload()}
        variant="warning"
        title={t('reportBook.custom.reloadSystem')}
        message={t('reportBook.custom.reloadConfirm')}
        confirmText={t('reportBook.custom.reloadAction')}
      />
      <ConfirmDialog
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
        variant="danger"
        isLoading={remove.isPending}
        title={replacement ? t('reportBook.custom.deleteRestore') : t('reportBook.custom.delete')}
        message={
          replacement
            ? t('reportBook.custom.deleteRestoreConfirm')
            : t('reportBook.custom.deleteConfirm')
        }
      />
    </div>
  );
};

export default CustomSectionPane;
