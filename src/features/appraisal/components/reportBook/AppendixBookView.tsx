import { useMemo, type DragEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import Button from '@shared/components/Button';
import Icon from '@shared/components/Icon';
import type { AppendixDocumentDto, AppraisalAppendixDto } from '../../types/documentChecklist';
import type { OutlineAppendixGroup } from '../../api/reportBook';
import { thumbnailUrl } from '../../utils/marketComparableFormat';
import { isImageDocument } from '../documentShared';

/** A Photos-tab topic with its photos, as the appendix prints it. */
export interface PhotoTopicRow {
  id: string;
  topicName: string;
  sortOrder: number;
  displayColumns: number;
  photos: { id: string; documentId: string; label: string }[];
}

export interface AppendixBookViewProps {
  title: string;
  appendices: readonly AppraisalAppendixDto[];
  typeName: (appendix: AppraisalAppendixDto) => string;
  /** Photos-tab topics; a topic prints in the appendix where the outline lists it. */
  topics?: readonly PhotoTopicRow[];
  /** The outline's appendix groups in print order; absent from older sidecars. */
  pages?: readonly OutlineAppendixGroup[];
  /** The Photos tab, where a topic's photos are edited. */
  photosHref: string;
  readOnly: boolean;
  onChoose: () => void;
  /** Set when the outline lets this part be replaced by a custom section. */
  onReplace?: () => void;
  /** "Write my own" is loading the system's text: its button spins. */
  replacePending?: boolean;
  onAddFiles: (appendixId: string) => void;
  onLayoutChange: (appendix: AppraisalAppendixDto, columns: number) => void;
  onTopicLayoutChange: (topic: PhotoTopicRow, columns: number) => void;
  onView: (documentId: string) => void;
  onEdit: (appendixId: string, doc: AppendixDocumentDto) => void;
  onRemove: (appendixId: string, documentId: string) => void;
  onDropFiles: (files: File[], appendixId: string) => void;
}

type Row =
  | { type: 'appendix'; appendix: AppraisalAppendixDto; group?: OutlineAppendixGroup }
  | { type: 'topic'; topic: PhotoTopicRow; group: OutlineAppendixGroup };

const isPdf = (doc: AppendixDocumentDto) =>
  doc.mimeType ? doc.mimeType === 'application/pdf' : /\.pdf$/i.test(doc.fileName ?? '');

/**
 * The rows that print, in print order: the outline's order when it has one, then any appendix it
 * does not list (by its own order). Types without files are not rows; they are the chips.
 */
const buildRows = (
  appendices: readonly AppraisalAppendixDto[],
  topics: readonly PhotoTopicRow[],
  pages: readonly OutlineAppendixGroup[] = [],
) => {
  // Without an outline there is no order to read: the book prints the topics first, then the appendices.
  const outline: readonly OutlineAppendixGroup[] =
    pages.length > 0
      ? pages
      : [...topics]
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map(topic => ({
            kind: 'photoTopic',
            appendixId: null,
            topicId: topic.id,
            title: null,
            startPage: null,
            pageCount: null,
            pageLabel: null,
            endPageLabel: null,
          }));
  const bySort = [...appendices].sort((a, b) => a.sortOrder - b.sortOrder);
  const listed = new Set<string>();
  const rows: Row[] = [];
  for (const group of outline) {
    if (group.topicId && (group.kind === 'photoTopic' || !group.appendixId)) {
      const topic = topics.find(x => x.id === group.topicId);
      if (topic && topic.photos.length > 0) rows.push({ type: 'topic', topic, group });
    } else if (group.appendixId) {
      const appendix = bySort.find(a => a.id === group.appendixId);
      if (appendix) listed.add(appendix.id);
      if (appendix && appendix.documents.length > 0)
        rows.push({ type: 'appendix', appendix, group });
    }
  }
  for (const appendix of bySort) {
    if (!listed.has(appendix.id) && appendix.documents.length > 0) {
      rows.push({ type: 'appendix', appendix });
    }
  }
  return { rows, empty: bySort.filter(a => a.documents.length === 0) };
};

const LayoutPicker = ({
  columns,
  disabled,
  onChange,
}: {
  columns: number;
  disabled: boolean;
  onChange: (columns: number) => void;
}) => {
  const { t } = useTranslation('appraisal');
  return (
    <span className="flex items-center gap-1.5">
      <span className="text-xs text-(--palette-ink-2)">{t('reportBook.editor.perRow')}</span>
      <span
        role="radiogroup"
        aria-label={t('reportBook.editor.perRow')}
        className="flex overflow-hidden rounded-lg border border-(--palette-line-strong)"
      >
        {([1, 2, 3] as const).map(k => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={columns === k}
            aria-label={t('reportBook.editor.perRowN', { n: k })}
            disabled={disabled}
            onClick={() => onChange(k)}
            className={clsx(
              'flex h-7 w-[34px] cursor-pointer items-center justify-center gap-0.5 disabled:cursor-default',
              columns === k ? 'bg-primary-700' : 'bg-(--palette-surface)',
            )}
          >
            {Array.from({ length: k }, (_, i) => (
              <span
                key={i}
                className={clsx(
                  'block h-3 rounded-[2px]',
                  k === 1 ? 'w-3.5' : k === 2 ? 'w-[7px]' : 'w-[5px]',
                  columns === k ? 'bg-white' : 'bg-gray-400',
                )}
              />
            ))}
          </button>
        ))}
      </span>
    </span>
  );
};

/** One file: a 104x72 tile (image, red PDF, or its extension) with its name below, and optional hover actions. */
const Tile = ({
  label,
  documentId,
  kind,
  extension,
  onView,
  actions,
}: {
  label: string;
  documentId: string;
  kind: 'image' | 'pdf' | 'other';
  extension?: string | null;
  onView: (documentId: string) => void;
  actions?: ReactNode;
}) => (
  <div className="group relative flex w-[104px] flex-col gap-1">
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => onView(documentId)}
      className={clsx(
        'flex h-[72px] w-[104px] cursor-pointer items-center justify-center overflow-hidden rounded-lg text-xs',
        kind === 'pdf'
          ? 'bg-red-50 font-bold text-red-700'
          : 'bg-(--palette-surface-3) text-(--palette-ink-2)',
      )}
    >
      {kind === 'pdf' ? (
        'PDF'
      ) : kind === 'image' ? (
        <img
          src={thumbnailUrl(documentId)}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        (extension ?? '').toUpperCase()
      )}
    </button>
    <span className="truncate text-[11px] text-(--palette-ink-2)">{label}</span>
    {actions && (
      <span className="absolute top-1 right-1 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
        {actions}
      </span>
    )}
  </div>
);

const ghostButton =
  'h-[30px] cursor-pointer rounded-lg border border-(--palette-line-strong) bg-(--palette-surface) px-2.5 text-xs text-(--palette-ink) hover:bg-(--palette-surface-2)';
const tileAction =
  'flex size-6 cursor-pointer items-center justify-center rounded-md bg-white/90 shadow-sm hover:bg-white';

/** The appendix pane of the report book: one row per group in print order, its files as thumbnails. */
const AppendixBookView = ({
  title,
  appendices,
  typeName,
  topics = [],
  pages,
  photosHref,
  readOnly,
  onChoose,
  onReplace,
  replacePending = false,
  onAddFiles,
  onLayoutChange,
  onTopicLayoutChange,
  onView,
  onEdit,
  onRemove,
  onDropFiles,
}: AppendixBookViewProps) => {
  const { t } = useTranslation('appraisal');
  const { rows, empty } = useMemo(
    () => buildRows(appendices, topics, pages),
    [appendices, topics, pages],
  );
  const fileCount = rows.reduce(
    (n, r) => n + (r.type === 'topic' ? r.topic.photos.length : r.appendix.documents.length),
    0,
  );

  const pagesOf = (group?: OutlineAppendixGroup) => {
    if (!group?.pageLabel) return '';
    const range =
      group.endPageLabel && (group.pageCount ?? 1) > 1
        ? `${group.pageLabel}–${group.endPageLabel}`
        : group.pageLabel;
    return `${t('reportBook.outline.pagePrefix')} ${range}`;
  };

  const dropOn = (e: DragEvent, appendixId: string) => {
    if (readOnly || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    if (e.type === 'drop') onDropFiles(Array.from(e.dataTransfer.files), appendixId);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="sticky top-0 z-10 flex shrink-0 items-center gap-2.5 rounded-t-2xl border-b border-(--palette-line) bg-(--palette-surface) px-5 py-3.5">
        <h3 className="shrink-0 text-[1.0714rem] font-semibold whitespace-nowrap text-(--palette-ink)">
          {title}
        </h3>
        <span className="min-w-0 text-xs text-(--palette-ink-2)">
          {[
            t('reportBook.appendix.groupsCount', { count: rows.length }),
            t('reportBook.appendix.filesCount', { count: fileCount }),
            t('reportBook.appendix.summaryNote'),
          ].join(' · ')}
        </span>
        <span className="flex-1" />
        {!readOnly && onReplace && (
          <Button
            variant="outline"
            size="sm"
            isLoading={replacePending}
            disabled={replacePending}
            onClick={onReplace}
            className="shrink-0 whitespace-nowrap"
          >
            {t('reportBook.outline.replace')}
          </Button>
        )}
        {!readOnly && appendices.length > 0 && (
          <Button
            variant="primary"
            size="sm"
            onClick={onChoose}
            className="shrink-0 whitespace-nowrap"
          >
            <Icon name="plus" className="mr-1.5" />
            {t('valuationDocuments.appendix.addFiles')}
          </Button>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pt-2 pb-4">
        {rows.length === 0 && (
          <p className="py-6 text-sm text-(--palette-ink-2)">{t('reportBook.appendix.noFiles')}</p>
        )}
        {rows.map((row, index) => {
          const isTopic = row.type === 'topic';
          const appendix = row.type === 'appendix' ? row.appendix : undefined;
          const docs = appendix
            ? [...appendix.documents].sort((a, b) => a.displaySequence - b.displaySequence)
            : [];
          const appendixId = appendix?.id ?? '';
          const pdfCount = docs.filter(isPdf).length;
          const name = isTopic ? (row.group.title ?? row.topic.topicName) : typeName(row.appendix);
          const count = isTopic ? row.topic.photos.length : docs.length;
          const meta = isTopic
            ? `${t('reportBook.appendix.fromPhotosTab')} · ${t('reportBook.appendix.photosCount', { count })} · ${t('reportBook.appendix.printedFirst')}`
            : `${row.appendix.appendixTypeCode} · ${t(
                pdfCount === count
                  ? 'reportBook.appendix.pdfFiles'
                  : 'reportBook.appendix.filesCount',
                { count },
              )}${pdfCount > 0 ? ` · ${t('reportBook.appendix.pdfAfter')}` : ''}`;
          return (
            <div
              key={isTopic ? `t:${row.topic.id}` : row.appendix.id}
              onDragOver={appendix ? e => dropOn(e, appendix.id) : undefined}
              onDrop={appendix ? e => dropOn(e, appendix.id) : undefined}
              className="flex flex-col gap-2.5 border-b border-(--palette-line-soft) py-3.5"
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
                <span className="flex size-[22px] shrink-0 items-center justify-center rounded-md bg-(--palette-surface-3) text-xs font-semibold text-(--palette-ink-2)">
                  {index + 1}
                </span>
                <span className="flex min-w-[10rem] flex-1 flex-col gap-0.5">
                  <span className="font-semibold text-(--palette-ink)">{name}</span>
                  <span className="text-xs text-(--palette-ink-2)">{meta}</span>
                </span>
                <span className="ml-auto flex items-center gap-2.5">
                  <span className="text-xs whitespace-nowrap text-(--palette-ink-2)">
                    {pagesOf(row.group)}
                  </span>
                  <LayoutPicker
                    columns={isTopic ? row.topic.displayColumns : row.appendix.layoutColumns}
                    disabled={readOnly}
                    onChange={k =>
                      isTopic ? onTopicLayoutChange(row.topic, k) : onLayoutChange(row.appendix, k)
                    }
                  />
                  {!readOnly &&
                    (isTopic ? (
                      <Link
                        to={photosHref}
                        className={clsx(ghostButton, 'inline-flex items-center')}
                      >
                        {t('reportBook.appendix.editInPhotos')}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        aria-label={t('reportBook.appendix.addTo', { name })}
                        onClick={() => onAddFiles(row.appendix.id)}
                        className={ghostButton}
                      >
                        {t('reportBook.appendix.addFile')}
                      </button>
                    ))}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 pl-8">
                {isTopic
                  ? row.topic.photos.map(photo => (
                      <Tile
                        key={photo.id}
                        label={photo.label}
                        documentId={photo.documentId}
                        kind="image"
                        onView={onView}
                      />
                    ))
                  : docs.map(doc => {
                      const pdf = isPdf(doc);
                      const label = doc.fileName ?? '';
                      return (
                        <Tile
                          key={doc.id}
                          label={label}
                          documentId={doc.documentId}
                          kind={
                            pdf
                              ? 'pdf'
                              : isImageDocument(doc.fileName, doc.mimeType)
                                ? 'image'
                                : 'other'
                          }
                          extension={doc.fileExtension}
                          onView={onView}
                          actions={
                            readOnly ? undefined : (
                              <>
                                {!pdf && (
                                  <button
                                    type="button"
                                    aria-label={t('valuationDocuments.appendix.editImage')}
                                    onClick={() => onEdit(appendixId, doc)}
                                    className={clsx(tileAction, 'text-(--palette-ink)')}
                                  >
                                    <Icon name="pencil" className="text-[10px]" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  aria-label={t('reportBook.appendix.removeFile', { name: label })}
                                  onClick={() => onRemove(appendixId, doc.id)}
                                  className={clsx(tileAction, 'text-red-700')}
                                >
                                  <Icon name="xmark" className="text-[10px]" />
                                </button>
                              </>
                            )
                          }
                        />
                      );
                    })}
              </div>
            </div>
          );
        })}

        {!readOnly && empty.length > 0 && (
          <div className="flex flex-col gap-2 pt-3.5">
            <span className="text-xs text-(--palette-ink-2)">
              {t('reportBook.appendix.emptyTypes', { count: empty.length })}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {empty.map(appendix => (
                <button
                  key={appendix.id}
                  type="button"
                  onClick={() => onAddFiles(appendix.id)}
                  onDragOver={e => dropOn(e, appendix.id)}
                  onDrop={e => dropOn(e, appendix.id)}
                  className="h-7 cursor-pointer rounded-full border border-dashed border-(--palette-line-strong) bg-(--palette-surface) px-2.5 text-xs text-(--palette-ink) hover:bg-(--palette-surface-2)"
                >
                  + {typeName(appendix)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AppendixBookView;
