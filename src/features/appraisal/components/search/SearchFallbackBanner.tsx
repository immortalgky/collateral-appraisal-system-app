import { useTranslation } from 'react-i18next';

interface SearchFallbackBannerProps {
  /** Label of the field the user searched in, which found nothing. */
  fromLabel: string;
  /** The field whose rows the table shows now. */
  shown: string;
  /** Every other field with results, in fallback order. */
  options: { field: string; label: string; count?: number }[];
  onShow: (field: string) => void;
  onBack: () => void;
}

/**
 * "Not found in X · showing results from [Customer 12] [Appraisal no. 3] · Back to X" (#598).
 * The pending-items banner line of DESIGN §7 in a neutral tone, chips per §11. It never changes the
 * selected search field: the chips and "Back" only pick what the table shows for this term.
 */
function SearchFallbackBanner({
  fromLabel,
  shown,
  options,
  onShow,
  onBack,
}: SearchFallbackBannerProps) {
  const { t } = useTranslation('appraisal');
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs text-(--palette-ink) dark:border-blue-500/30 dark:bg-blue-500/10">
      <span className="font-semibold">{t('list.fallback.notFound', { field: fromLabel })}</span>
      <span className="text-(--palette-gray-500)">{t('list.fallback.showing')}</span>
      <div
        role="group"
        aria-label={t('list.fallback.showing')}
        className="flex flex-wrap items-center gap-1.5"
      >
        {options.map(o => {
          const on = o.field === shown;
          return (
            <button
              key={o.field}
              type="button"
              aria-pressed={on}
              onClick={() => onShow(o.field)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${
                on
                  ? 'border-primary bg-(--palette-primary-wash) font-semibold text-(--palette-primary-text)'
                  : 'border-(--palette-line) bg-(--palette-surface) text-(--palette-gray-600) hover:border-(--palette-line-strong)'
              }`}
            >
              {o.label}
              {o.count !== undefined && (
                <span className="text-xs tabular-nums">{o.count.toLocaleString()}</span>
              )}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={onBack}
        className="font-medium text-(--palette-primary-text) hover:underline"
      >
        {t('list.fallback.back', { field: fromLabel })}
      </button>
    </div>
  );
}

export default SearchFallbackBanner;
