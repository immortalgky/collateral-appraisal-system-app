import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { useTranslation } from 'react-i18next';
import Icon from '@shared/components/Icon';

/**
 * The generated book PDF, in a dialog that takes nearly the whole screen. The browser's own PDF
 * viewer is the page, so its download and print stay. Esc and the close button close it, and focus
 * returns to the button that opened it.
 */
const BookPdfDialog = ({
  isOpen,
  onClose,
  pdfUrl,
  page,
}: {
  isOpen: boolean;
  onClose: () => void;
  pdfUrl: string | null;
  /** The book page to open at (the open part's first page), when known. */
  page?: number | null;
}) => {
  const { t } = useTranslation('appraisal');
  const src = pdfUrl && page ? `${pdfUrl}#page=${page}` : (pdfUrl ?? undefined);
  return (
    <Dialog open={isOpen && !!pdfUrl} onClose={onClose} className="relative z-50">
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-black/50 transition-opacity duration-200 data-closed:opacity-0"
      />
      <div className="fixed inset-0 p-3 sm:p-5">
        <DialogPanel
          transition
          className="flex h-full w-full flex-col overflow-hidden rounded-2xl bg-(--palette-surface) shadow-xl transition duration-200 data-closed:scale-95 data-closed:opacity-0"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-(--palette-line) px-5 py-3">
            <DialogTitle as="h2" className="text-base font-semibold text-(--palette-ink)">
              {t('reportBook.pdf.title')}
            </DialogTitle>
            <div className="flex items-center gap-2">
              {pdfUrl && (
                // the same URL the frame loads (the session cookie rides along, as it does for the frame)
                <a
                  href={src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-[2.1429rem] items-center justify-center rounded-ctl border border-(--palette-input-edge) px-3 text-xs font-medium text-(--palette-ink) transition-colors hover:border-(--palette-input-edge-hover) hover:bg-(--palette-surface-3)"
                >
                  <Icon name="up-right-from-square" style="solid" className="mr-1.5 size-3.5" />
                  {t('reportBook.pdf.openNewTab')}
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label={t('reportBook.pdf.close')}
                title={t('reportBook.pdf.close')}
                className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-(--palette-ink-2) hover:bg-(--palette-surface-3)"
              >
                <Icon name="xmark" style="regular" className="text-[1.1429rem]" />
              </button>
            </div>
          </div>
          {pdfUrl && (
            <iframe
              title={t('reportPreview.title')}
              src={src}
              className="min-h-0 w-full flex-1 border-0 bg-(--palette-surface-3)"
            />
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
};

export default BookPdfDialog;
