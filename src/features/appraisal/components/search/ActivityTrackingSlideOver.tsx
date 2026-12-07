import { useHref } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SlideOverPanel from '@/shared/components/SlideOverPanel';
import Icon from '@/shared/components/Icon';
import { useGetAppraisalById } from '@/features/appraisal/api/appraisal';
import { useAuthStore } from '@/features/auth/store';
import ActivityTrackingContent from '@/features/appraisal/components/summary/ActivityTrackingContent';
import TrackingViewTabs from '@/features/appraisal/components/summary/TrackingViewTabs';
import {
  useTrackingController,
  type TrackingView,
} from '@/features/appraisal/components/summary/useTrackingController';
import { lineagePath } from '@/features/appraisal/utils/lineagePath';

interface ActivityTrackingSlideOverProps {
  appraisalId: string | null;
  /** The tab it opens on: the lineage when the previous appraisal number was clicked. */
  initialView?: TrackingView;
  onClose: () => void;
}

/**
 * Activity Tracking in a slide-over. The Activity / Lineage tabs sit in the header, and on the lineage tab a link
 * opens the same lineage on its own page in a new browser tab. External company users get neither: the lineage
 * endpoint refuses them.
 */
const ActivityTrackingSlideOver = ({
  appraisalId,
  initialView = 'activity',
  onClose,
}: ActivityTrackingSlideOverProps) => {
  const { t } = useTranslation('appraisal');
  const isExternal = useAuthStore(s => !!s.user?.companyId);
  const tracking = useTrackingController(appraisalId, initialView);
  // The same query the content runs for this appraisal, so the subtitle costs no request of its own.
  const { data: shown } = useGetAppraisalById(tracking.shownId ?? undefined);
  // `useHref` adds the router's basename, so the link also works under a sub-path deployment.
  const fullPageHref = useHref(lineagePath(tracking.shownId ?? ''));

  return (
    <SlideOverPanel
      isOpen={appraisalId !== null}
      onClose={onClose}
      title={t('list.activityTracking')}
      width="full"
      subtitle={shown?.appraisalNumber}
      titleAddon={
        appraisalId && !isExternal ? (
          <TrackingViewTabs view={tracking.view} onChange={tracking.setView} />
        ) : undefined
      }
      headerActions={
        appraisalId && !isExternal && tracking.view === 'lineage' ? (
          <a
            href={fullPageHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-(--palette-ink-2) hover:bg-(--palette-surface-2)"
          >
            <Icon name="arrow-up-right-from-square" style="solid" className="text-xs" />
            {t('activityTracking.lineage.openFullPage')}
          </a>
        ) : undefined
      }
    >
      {appraisalId && <ActivityTrackingContent appraisalId={appraisalId} tracking={tracking} />}
    </SlideOverPanel>
  );
};

export default ActivityTrackingSlideOver;
