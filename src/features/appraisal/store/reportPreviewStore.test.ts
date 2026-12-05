import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { useReportPreviewStore } from './reportPreviewStore';

const { enqueueReportJob, getReportJob, probe } = vi.hoisted(() => ({
  enqueueReportJob: vi.fn(),
  getReportJob: vi.fn(),
  probe: vi.fn(),
}));
vi.mock('@features/reportGeneration/api/reports', () => ({ enqueueReportJob, getReportJob }));
vi.mock('@shared/api/axiosInstance', () => ({ default: { get: probe } }));
vi.mock('@/config', () => ({ API_URL: 'https://api.invalid/' }));

const generate = async (id: string) => {
  useReportPreviewStore.getState().generate(id);
  await vi.advanceTimersByTimeAsync(3000);
  return useReportPreviewStore.getState().previews.get(id);
};

describe('reportPreviewStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useReportPreviewStore.setState({ previews: new Map() });
    enqueueReportJob.mockResolvedValue({ jobId: 'job-1' });
    getReportJob.mockResolvedValue({ status: 'Completed', fileName: 'สมุด 1.pdf' });
    probe.mockResolvedValue({});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('is ready, with the encoded file name in the URL path, when the probe succeeds', async () => {
    const path = `/reports/jobs/job-1/download/${encodeURIComponent('สมุด 1.pdf')}?inline=true`;

    expect(await generate('A-1')).toEqual({
      status: 'ready',
      pdfUrl: `https://api.invalid${path}`,
    });
    expect(probe).toHaveBeenCalledWith(path, {
      headers: { Range: 'bytes=0-0' },
      responseType: 'blob',
    });
  });

  it('is an error, with no URL, when the probe fails', async () => {
    probe.mockRejectedValue(new Error('403'));

    expect(await generate('A-2')).toEqual({ status: 'error', pdfUrl: null });
  });

  it('is an error, with no URL, when the job Failed', async () => {
    getReportJob.mockResolvedValue({ status: 'Failed' });

    expect(await generate('A-3')).toEqual({ status: 'error', pdfUrl: null });
    expect(probe).not.toHaveBeenCalled();
  });

  it('adopts an earlier preview after a failed regenerate, so the last good PDF opens', async () => {
    getReportJob.mockResolvedValue({ status: 'Failed' });
    expect(await generate('A-4')).toEqual({ status: 'error', pdfUrl: null });

    getReportJob.mockResolvedValue({ status: 'Completed', fileName: 'book.pdf' });
    useReportPreviewStore.getState().adopt('A-4', 'job-0');
    await vi.advanceTimersByTimeAsync(0);

    expect(useReportPreviewStore.getState().previews.get('A-4')?.status).toBe('ready');
  });
});
