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
  /**
   * Show a preview that was made earlier (by this user or another, e.g. before a reload) when nothing
   * is shown or running yet. `jobId` is a completed appraisal-book job; one that is gone shows nothing.
   * `completed`: the caller already knows it finished (the outline says so), so the status call, which
   * only the job's owner may make, is skipped and the PDF is loaded straight from the download.
   */
  adopt: (appraisalId: string, jobId: string, options?: { completed?: boolean }) => void;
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
  // The last good PDF stays openable while a new render runs, and after one fails.
  const previousUrl = (appraisalId: string) => get().previews.get(appraisalId)?.pdfUrl ?? null;

  /** A finished job's PDF: its inline URL, probed once so a missing artifact lands in the error state. */
  const finish = async (jobId: string, jobFileName: string | undefined) => {
    // The file name rides in the URL path: Chromium's PDF viewer names the tab and the saved
    // file after the last path segment, ignoring Content-Disposition.
    const fileName = encodeURIComponent(jobFileName || 'appraisal-book.pdf');
    const path = `/reports/jobs/${jobId}/download/${fileName}?inline=true`;
    const pdfUrl = `${API_URL.replace(/\/+$/, '')}${path}`;
    // An iframe can't report a failed load, so probe once (1 byte) to keep the error + Retry UI.
    // The probe takes the relative path: axiosInstance prepends its own baseURL.
    await axiosInstance.get(path, { headers: { Range: 'bytes=0-0' }, responseType: 'blob' });
    return pdfUrl;
  };

  const poll = (appraisalId: string, jobId: string) => {
    const timer = setTimeout(async () => {
      try {
        const job = await getReportJob(jobId);
        if (job.status === 'Completed') {
          pollTimers.delete(appraisalId);
          const pdfUrl = await finish(jobId, job.fileName);
          setStatus(appraisalId, { status: 'ready', pdfUrl });
        } else if (job.status === 'Failed') {
          pollTimers.delete(appraisalId);
          setStatus(appraisalId, { status: 'error', pdfUrl: previousUrl(appraisalId) });
        } else {
          poll(appraisalId, jobId); // still Pending/Running — keep polling
        }
      } catch {
        pollTimers.delete(appraisalId);
        setStatus(appraisalId, { status: 'error', pdfUrl: previousUrl(appraisalId) });
      }
    }, POLL_INTERVAL_MS);
    pollTimers.set(appraisalId, timer);
  };

  return {
    previews: new Map(),

    adopt: (appraisalId, jobId, options) => {
      const idle = () => {
        const status = get().previews.get(appraisalId)?.status;
        return !status || status === 'idle';
      };
      if (!appraisalId || !idle()) return;
      void (async () => {
        try {
          let fileName: string | undefined;
          if (!options?.completed) {
            const job = await getReportJob(jobId);
            if (job.status !== 'Completed') return;
            fileName = job.fileName;
          }
          const pdfUrl = await finish(jobId, fileName);
          // a render the user started meanwhile wins
          if (idle()) setStatus(appraisalId, { status: 'ready', pdfUrl });
        } catch {
          // the artifact is gone or not readable: leave the empty state, the user can generate one
        }
      })();
    },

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

      setStatus(appraisalId, { status: 'generating', pdfUrl: previousUrl(appraisalId) });

      void (async () => {
        try {
          const { jobId } = await enqueueReportJob(REPORT_TYPE_KEY, appraisalId);
          poll(appraisalId, jobId);
        } catch {
          setStatus(appraisalId, { status: 'error', pdfUrl: previousUrl(appraisalId) });
        }
      })();
    },
  };
});
