import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import Button from '@shared/components/Button';
import Icon from '@shared/components/Icon';
import { useDateFormatter } from '@shared/hooks/useFormatters';
import { type ReportFormat, useSaveReportFormat } from '../../api/reportFormat';
import type { OutlineItem, ReportOutline } from '../../api/reportBook';
import { useReportPreviewStore } from '../../store/reportPreviewStore';
import SegmentedChoice from '../administration/SegmentedChoice';
import BookPdfDialog from './BookPdfDialog';

const HINT_ID = 'report-format-hint';
// dd/MM/yyyy HH:mm in local time. The formatter's locale gives the year's era (Buddhist in Thai); its
// own order does not (en-US is month first), so the parts are put together here.
const STAMP: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
};

interface BookHeaderProps {
  appraisalId: string;
  format: ReportFormat;
  outline: ReportOutline | undefined;
  /** Something changed since the last preview. */
  stale: boolean;
  /** The format and the preview can be changed (false = approved, read-only, or the embedded copy). */
  canEdit: boolean;
  /** The button is drawn (false for the embedded, view-only copy). */
  showGenerate: boolean;
  /** ...and works (false once approved: it is drawn disabled). */
  canGenerate: boolean;
  approved: boolean;
  /** What changed since the PDF was made (its tooltip, on the "open book PDF" button's badge). */
  staleHint: string;
  /** The book page the PDF opens at: the open part's first page, when known. */
  openAtPage?: number | null;
  /** Select an outline item (the blank-fields count jumps to the first one that has some). */
  onPickItem: (item: OutlineItem) => void;
}

/** The book's header: format switch, what the last preview was, open the PDF, make a new one. */
const BookHeader = ({
  appraisalId,
  format,
  outline,
  stale,
  canEdit,
  showGenerate,
  canGenerate,
  approved,
  staleHint,
  openAtPage,
  onPickItem,
}: BookHeaderProps) => {
  const { t } = useTranslation('appraisal');
  const stamp = useDateFormatter(STAMP);
  const save = useSaveReportFormat();
  const entry = useReportPreviewStore(s => s.previews.get(appraisalId));
  const generate = useReportPreviewStore(s => s.generate);
  const generating = entry?.status === 'generating';
  const pdfUrl = entry?.pdfUrl ?? null;
  const [pdfOpen, setPdfOpen] = useState(false);
  // A failed render says so (it used to show in the preview pane, which is gone).
  const lastStatus = useRef(entry?.status);
  useEffect(() => {
    if (entry?.status === 'error' && lastStatus.current !== 'error') {
      toast.error(t('reportPreview.renderFailed'));
    }
    lastStatus.current = entry?.status;
  }, [entry?.status, t]);

  // The control shows the pending choice while the request is in flight; a failure falls back to the saved one.
  const value = save.isPending && save.variables ? save.variables.reportFormat : format;
  const handleFormat = (reportFormat: ReportFormat) => {
    if (reportFormat === value) return;
    // The outline (and the stale badge) follow the format; the book is NOT re-rendered on its own.
    save.mutate({ appraisalId, reportFormat });
  };

  const hint = `${
    value === 'Short' ? t('reportBook.header.shortTitle') : t('reportBook.header.fullTitle')
  }. ${value === 'Short' ? t('reportBook.header.shortHint') : t('reportBook.header.fullHint')} · ${
    approved ? t('reportBook.header.approvedNote') : t('reportBook.header.changeUntilApproved')
  }`;

  // The book at a glance, from what the outline really says.
  const items = outline?.items ?? [];
  const blankCount = items.reduce((n, i) => n + (i.blanks?.length ?? 0), 0);
  const firstWithBlanks = items.find(i => (i.blanks?.length ?? 0) > 0);
  const status: { key: string; node: ReactNode }[] = [];
  if (outline?.totalPages && !outline.pagesStale) {
    status.push({
      key: 'pages',
      node: <span>{t('reportBook.header.pages', { n: outline.totalPages })}</span>,
    });
  }
  if (items.length > 0) {
    status.push({
      key: 'sections',
      node: (
        <span>
          {t('reportBook.header.sectionsCount', {
            count: items.filter(i => i.status === 'printed').length,
          })}
        </span>
      ),
    });
  }
  const custom = items.filter(i => i.kind === 'custom').length;
  if (custom > 0) {
    status.push({
      key: 'custom',
      node: <span>{t('reportBook.header.customCount', { count: custom })}</span>,
    });
  }
  if (items.some(i => i.blanks)) {
    const label = t('reportBook.header.blanksCount', { count: blankCount });
    status.push({
      key: 'blanks',
      node:
        blankCount > 0 && firstWithBlanks ? (
          <button
            type="button"
            onClick={() => onPickItem(firstWithBlanks)}
            className="inline cursor-pointer rounded-md bg-(--palette-warn-wash) px-1.5 py-0.5 font-semibold text-(--palette-warn) hover:underline"
          >
            {label}
          </button>
        ) : (
          <span>{label}</span>
        ),
    });
  }

  const part = outline?.generatedAt
    ? Object.fromEntries(
        stamp.formatToParts(new Date(outline.generatedAt)).map(p => [p.type, p.value]),
      )
    : null;
  const last = part ? `${part.day}/${part.month}/${part.year} ${part.hour}:${part.minute}` : null;

  return (
    // A container query, not the viewport: the app's side panel changes the room the page has.
    <div className="@container rounded-2xl border border-(--palette-line) bg-(--palette-surface)">
      <div className="flex items-center gap-3 px-3 py-2 @max-[780px]:flex-wrap">
        <div className="shrink-0" title={hint} aria-describedby={HINT_ID}>
          <SegmentedChoice<ReportFormat>
            compact
            ariaLabel={t('reportFormat.label')}
            className="w-[12rem]"
            value={value}
            onChange={handleFormat}
            disabled={!canEdit}
            options={[
              { value: 'Full', label: t('reportFormat.full') },
              { value: 'Short', label: t('reportFormat.short') },
            ]}
          />
          {/* What full and short each do: a tooltip on the group, and read out for assistive tech. */}
          <span id={HINT_ID} className="sr-only">
            {hint}
          </span>
        </div>
        <p className="max-w-full grow shrink-0 truncate border-l border-(--palette-line) pl-3 text-xs text-(--palette-ink-2)">
          {status.map((seg, i) => (
            <Fragment key={seg.key}>
              {i > 0 && <span aria-hidden> · </span>}
              {seg.node}
            </Fragment>
          ))}
        </p>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate text-xs text-(--palette-ink-2)">
            {last
              ? t('reportBook.header.lastPreview', { time: last })
              : t('reportBook.header.noPreview')}
          </span>
          <span className="relative shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              title={stale && pdfUrl ? staleHint : undefined}
              disabled={!pdfUrl}
              onClick={() => setPdfOpen(true)}
            >
              <Icon name="book-open" style="solid" className="mr-1.5 size-3.5" />
              {t('reportBook.header.openPdf')}
            </Button>
            {stale && pdfUrl && (
              // the PDF is older than the book now: a dot, and the sentence on hover
              <span
                role="img"
                aria-label={staleHint}
                title={staleHint}
                className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-(--palette-surface) bg-(--palette-warn)"
              />
            )}
          </span>
          {showGenerate && (
            <Button
              type="button"
              size="sm"
              className="shrink-0"
              isLoading={generating}
              disabled={generating || !canGenerate}
              aria-busy={generating}
              onClick={() => generate(appraisalId)}
            >
              {!generating && (
                <Icon name="rotate-right" style="solid" className="mr-1.5 size-3.5" />
              )}
              {generating ? t('reportBook.header.generating') : t('reportBook.header.regenerate')}
            </Button>
          )}
        </div>
      </div>
      <BookPdfDialog
        isOpen={pdfOpen}
        onClose={() => setPdfOpen(false)}
        pdfUrl={pdfUrl}
        page={openAtPage}
      />
    </div>
  );
};

export default BookHeader;
