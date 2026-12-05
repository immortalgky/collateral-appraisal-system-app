import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import toast, { Toaster } from 'react-hot-toast';
import { act, render, screen, waitFor } from '@/test/test-utils';
import { useUpdateReportSection } from './reportBook';

const http = vi.hoisted(() => ({ post: vi.fn(), put: vi.fn() }));
vi.mock('@shared/api/axiosInstance', () => ({ default: { post: http.post, put: http.put } }));

/** What the interceptor leaves on a rejected request: the server's own text in `apiError`. */
const rejected = (detail: string) =>
  Object.assign(new Error('Request failed with status code 400'), { apiError: { detail } });

const BODY = {
  appraisalId: 'A1',
  sectionId: 'S1',
  anchorPartKey: 'location',
  replacesPartKey: null,
  title: 'T',
  contentJson: '{}',
  startNewPage: true,
  orientation: 'Portrait' as const,
};

let save: () => void;
const Saver = () => {
  const update = useUpdateReportSection();
  save = () => update.mutate(BODY);
  return null;
};

beforeEach(() => {
  toast.remove();
  http.put.mockReset();
  http.post.mockReset();
});

describe('a failing section write', () => {
  it('shows one toast for the same error however many times it fails', async () => {
    http.put.mockRejectedValue(rejected('Invalid report section content: colwidth is invalid.'));
    render(
      <>
        <Toaster />
        <Saver />
      </>,
    );
    for (let i = 0; i < 8; i++) {
      act(() => save());
      await waitFor(() => expect(http.put).toHaveBeenCalledTimes(i + 1));
    }
    await waitFor(() =>
      expect(
        screen.getAllByText('Invalid report section content: colwidth is invalid.'),
      ).toHaveLength(1),
    );
  });

  it('still shows a different error as its own toast', async () => {
    render(
      <>
        <Toaster />
        <Saver />
      </>,
    );
    http.put.mockRejectedValueOnce(rejected('First problem.'));
    act(() => save());
    await screen.findByText('First problem.');
    http.put.mockRejectedValueOnce(rejected('Second problem.'));
    act(() => save());
    await screen.findByText('Second problem.');
    expect(screen.getByText('First problem.')).toBeInTheDocument();
  });
});
