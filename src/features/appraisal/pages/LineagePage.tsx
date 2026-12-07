import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useBreadcrumb from '@/shared/hooks/useBreadcrumb';
import { useGetAppraisalLineage } from '../api/appraisal';
import LineageCanvas from '../components/lineage/LineageCanvas';
import { nodeKey } from '../components/lineage/lineageModel';
import { APPRAISAL_SEARCH_ROUTE } from '@/shared/constants/search';

/**
 * The Appraisal Lineage of one appraisal on a page of its own: `/appraisals/:appraisalId/lineage`. The slide-over
 * opens it in a new browser tab. "Open tracking" on another appraisal opens that appraisal's Activity Tracking
 * (the search page's slide-over, by its `?appraisal=` link) in a new tab.
 */
const LineagePage = () => {
  const { t } = useTranslation('appraisal');
  const { appraisalId } = useParams<{ appraisalId: string }>();
  // The same query the canvas runs, so this is a cache hit; it only names the page for the breadcrumb.
  const { data } = useGetAppraisalLineage(appraisalId);
  const number = data?.nodes.find(n => nodeKey(n) === data.selectedAppraisalId)?.appraisalNumber;
  const title = t('activityTracking.lineage.page.title');
  useBreadcrumb(number ? `${title} ${number}` : title, 'diagram-project');

  if (!appraisalId) return null;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-base font-semibold text-(--palette-ink)">{title}</h1>
      {/* Keyed so another appraisal starts with a fresh view. */}
      <LineageCanvas
        key={appraisalId}
        appraisalId={appraisalId}
        // Activity Tracking is the slide-over of the appraisal search page, which opens on `?appraisal=`;
        // a new tab keeps this lineage where it is.
        onOpenActivity={id =>
          window.open(`${APPRAISAL_SEARCH_ROUTE}?appraisal=${id}`, '_blank', 'noopener,noreferrer')
        }
      />
    </div>
  );
};

export default LineagePage;
