import { create } from 'zustand';
import { enqueueReportJob, getReportJob } from '@features/reportGeneration/api/reports';
import axiosInstance from '@shared/api/axiosInstance';
import { API_URL } from '@/config';

const REPORT_TYPE_KEY = 'appraisal-book';
const POLL_INTERVAL_MS = 2500;

export type ReportPreviewStatus = 'idle' | 'generating' | 'ready' | 'error';

export interface ReportPreviewEntry {
  status: ReportPreviewStatus;
  /** API URL the iframe loads the rendered PDF from (Content-Disposition: inline) when status === 'ready'. */
  pdfUrl: string | null;
}

// Per-appraisal poll timers, module-level so they survive component unmounts — the render keeps
// being polled across navigation, which is the whole point. Used to cancel a stale poll when a
// regenerate is triggered for the same appraisal.
const pollTimers = new Map<string, ReturnType<typeof setTimeout>>();

interface ReportPreviewStore {
  /** appraisalId → preview entry */
  previews: Map<string, ReportPreviewEntry>;
  /**
   * Fire-and-forget generation of the appraisal-book preview via the ASYNC report job
   * (enqueue → poll → point the iframe at the download URL). The Hangfire job renders in the background with no HTTP timeout;
   * the poll loop lives here in the store module (not in any component), so the render is tracked
   * to completion and the result lands here even if the user navigates away and back.
   * (This uses the standard job path, so the completion bell notification still fires — accepted.)
   */
  generate: (appraisalId: string) => void;
}

function setEntry(
  previews: Map<string, ReportPreviewEntry>,
  appraisalId: string,
  entry: ReportPreviewEntry,
): Map<string, ReportPreviewEntry> {
  const next = new Map(previews);
  next.set(appraisalId, entry);
  return next;
}

export const useReportPreviewStore = create<ReportPreviewStore>((set, get) => {
  const setStatus = (appraisalId: string, entry: ReportPreviewEntry) =>
    set(state => ({ previews: setEntry(state.previews, appraisalId, entry) }));

  const poll = (appraisalId: string, jobId: string) => {
    const timer = setTimeout(async () => {
      try {
        const job = await getReportJob(jobId);
        if (job.status === 'Completed') {
          pollTimers.delete(appraisalId);
          // The file name rides in the URL path: Chromium's PDF viewer names the tab and the saved
          // file after the last path segment, ignoring Content-Disposition.
          const fileName = encodeURIComponent(job.fileName || 'appraisal-book.pdf');
          const path = `/reports/jobs/${jobId}/download/${fileName}?inline=true`;
          const pdfUrl = `${API_URL.replace(/\/+$/, '')}${path}`;
          // An iframe can't report a failed load, so probe once (1 byte) to keep the error + Retry UI.
          // The probe takes the relative path: axiosInstance prepends its own baseURL.
          await axiosInstance.get(path, { headers: { Range: 'bytes=0-0' }, responseType: 'blob' });
          setStatus(appraisalId, { status: 'ready', pdfUrl });
        } else if (job.status === 'Failed') {
          pollTimers.delete(appraisalId);
          setStatus(appraisalId, { status: 'error', pdfUrl: null });
        } else {
          poll(appraisalId, jobId); // still Pending/Running — keep polling
        }
      } catch {
        pollTimers.delete(appraisalId);
        setStatus(appraisalId, { status: 'error', pdfUrl: null });
      }
    }, POLL_INTERVAL_MS);
    pollTimers.set(appraisalId, timer);
  };

  return {
    previews: new Map(),

    generate: appraisalId => {
      if (!appraisalId) return;
      // Don't launch a second render while one is already in flight for this appraisal.
      if (get().previews.get(appraisalId)?.status === 'generating') return;

      // Cancel any stale poll before regenerating.
      const existingTimer = pollTimers.get(appraisalId);
      if (existingTimer) {
        clearTimeout(existingTimer);
        pollTimers.delete(appraisalId);
      }

      setStatus(appraisalId, { status: 'generating', pdfUrl: null });

      void (async () => {
        try {
          const { jobId } = await enqueueReportJob(REPORT_TYPE_KEY, appraisalId);
          poll(appraisalId, jobId);
        } catch {
          setStatus(appraisalId, { status: 'error', pdfUrl: null });
        }
      })();
    },
  };
});
