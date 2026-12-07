import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import axios from '@shared/api/axiosInstance';
import { errorText } from '@/shared/utils/errorUtils';
import { type ReportBook, reportBookKeys, useGetReportBook } from './reportBook';

// Backend: the appraisal book's format. Full prints every section; Short prints sections 2-4 as the
// checkbox page (a type without a short layout still prints the full book). Hand-written, as the
// contract is not part of the generated `@shared/schemas/v1` bundle.
export type ReportFormat = 'Full' | 'Short';

/** The appraisal's book format, from the report-book GET (absent = Full). */
export const useReportFormat = (appraisalId: string | undefined): ReportFormat =>
  useGetReportBook(appraisalId).data?.reportFormat ?? 'Full';

/**
 * Choose the book format.
 * PUT /appraisals/{appraisalId}/report-format  { reportFormat }  ->  200/204
 * 4xx once the appraisal is approved.
 *
 * Patches the shared report-book query (the intro texts sit in it too) so the control doesn't flicker
 * back to the old value while a refetch runs.
 */
export const useSaveReportFormat = () => {
  const queryClient = useQueryClient();
  const { t } = useTranslation('appraisal');

  return useMutation({
    mutationFn: async ({
      appraisalId,
      reportFormat,
    }: {
      appraisalId: string;
      reportFormat: ReportFormat;
    }): Promise<void> => {
      await axios.put(`/appraisals/${appraisalId}/report-format`, { reportFormat });
    },
    onSuccess: async (_, { appraisalId, reportFormat }) => {
      const queryKey = reportBookKeys.book(appraisalId);
      // A GET already in flight would land after the patch and put the old format back.
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData<ReportBook>(queryKey, old => old && { ...old, reportFormat });
      // The outline (what prints, the page numbers) follows the format.
      void queryClient.invalidateQueries({ queryKey: reportBookKeys.outline(appraisalId) });
    },
    onError: error => {
      toast.error(errorText(error, t('reportFormat.saveFailed')));
    },
  });
};
