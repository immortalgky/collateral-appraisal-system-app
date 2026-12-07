import { useTranslation } from 'react-i18next';
import type { TrackingView } from './useTrackingController';

const VIEWS: TrackingView[] = ['activity', 'lineage'];

/** The Activity / Lineage switch: tabs in the slide-over header, or above the content on a page. */
function TrackingViewTabs({
  view,
  onChange,
}: {
  view: TrackingView;
  onChange: (view: TrackingView) => void;
}) {
  const { t } = useTranslation('appraisal');
  return (
    <div
      role="tablist"
      aria-label={t('activityTracking.lineage.view.label')}
      className="inline-flex rounded-full bg-(--palette-surface-3) p-1"
    >
      {VIEWS.map(v => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={view === v}
          onClick={() => onChange(v)}
          className={
            view === v
              ? 'h-8 cursor-pointer rounded-full bg-primary-700 px-4 text-sm font-medium text-white'
              : 'h-8 cursor-pointer rounded-full px-4 text-sm font-medium text-(--palette-ink) hover:bg-(--palette-surface-2)'
          }
        >
          {t(`activityTracking.lineage.view.${v}`)}
        </button>
      ))}
    </div>
  );
}

export default TrackingViewTabs;
