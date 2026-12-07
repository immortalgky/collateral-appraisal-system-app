import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import axios from '@shared/api/axiosInstance';
import { listReportJobs, reportKeys } from '@features/reportGeneration/api/reports';
import { errorText } from '@/shared/utils/errorUtils';

// Backend: the appraisal book's outline (Reporting module) and its custom sections (Appraisal
// module). Hand-written types, as the contract is not part of the generated `@shared/schemas/v1`
// bundle. Contract: .claude/tasks/report-builder-phase2.md (API repo), "mock v5".

export type SectionOrientation = 'Portrait' | 'Landscape';

/** One stored custom section, as the report-book GET returns it (print order). */
export interface ReportSection {
  id: string;
  title: string;
  /** The TipTap doc. The API stores it as nvarchar; read it through `parseSectionDoc`. */
  contentJson: string | object;
  /** Printed AFTER this part. */
  anchorPartKey: string;
  /** Non-null = this section replaces that system part. */
  replacesPartKey: string | null;
  startNewPage: boolean;
  orientation: SectionOrientation;
  sortOrder: number;
}

export type OutlineStatus = 'printed' | 'skipped' | 'replaced' | 'hidden';

export interface OutlineItem {
  /** The system part key; custom items: whatever the API sends (the UI keys custom rows on sectionId). */
  key: string;
  kind: 'system' | 'custom';
  sectionId?: string;
  title: string;
  number?: string | number | null;
  /** Plain label such as "5" or "5–7" (the UI adds the "น." prefix); null before a preview. */
  pageLabel?: string | null;
  startPage?: number | null;
  pageCount?: number | null;
  status: OutlineStatus;
  replacedBySectionId?: string | null;
  /** True when the section does not start a page, so its page is that of the part before it. */
  pageApproximate?: boolean;
  replaceable: boolean;
  insertable: boolean;
  /** Labels of the fields the part prints as "-" because the system has no value (absent = not tracked). */
  blanks?: string[];
}

/**
 * Where one group of the appendix prints, in print order: an appendix type (`appendixId` =
 * AppraisalAppendixDto.id) or a Photos-tab topic (`topicId` = photo-topics `topics[].id`).
 * `kind`, `topicId` and `title` are absent from older sidecars (then every entry is an appendix).
 * Page fields are null before a preview or when stale.
 */
export interface OutlineAppendixGroup {
  kind?: 'appendix' | 'photoTopic';
  appendixId: string | null;
  topicId?: string | null;
  /** The printed heading. */
  title?: string | null;
  startPage: number | null;
  pageCount: number | null;
  pageLabel: string | null;
  endPageLabel: string | null;
}

export interface ReportOutline {
  generatedAt?: string | null;
  format: 'Full' | 'Short';
  totalPages?: number | null;
  /** Sections changed since the last preview: the structure is current, the pages are null. */
  pagesStale?: boolean;
  /** The completed job whose PDF the pages come from, when the API says (else the user's own latest job is used). */
  previewJobId?: string | null;
  items: OutlineItem[];
  /** The appendix groups in print order; absent from older sidecars. */
  appendixGroups?: OutlineAppendixGroup[];
}

export interface ReportValue {
  key: string;
  label: string;
  value: string;
}

/** The body of a create/update; the same shape the section preview takes (plus the anchor). */
export interface SectionBody {
  title: string;
  contentJson: string;
  startNewPage: boolean;
  orientation: SectionOrientation;
}

export interface NewSectionBody extends SectionBody {
  anchorPartKey: string;
  replacesPartKey: string | null;
}

export interface SectionOrderEntry {
  id: string;
  anchorPartKey: string;
  sortOrder: number;
}

/** The report-book GET: the book's format and its custom sections (the one query both read). */
export interface ReportBook {
  reportFormat?: 'Full' | 'Short';
  /** Custom sections in print order (absent = none). */
  sections?: ReportSection[];
  /** System parts the appraiser chose not to print (absent from older responses). */
  hiddenPartKeys?: string[];
}

export const reportBookKeys = {
  /** The book itself: format and sections. Other report-book queries share its prefix: match it exactly. */
  book: (appraisalId: string | undefined) => ['appraisal', appraisalId, 'report-book'] as const,
  /** What the system prints for one part, as the starting text of "write my own". */
  partSeed: (appraisalId: string | undefined, key: string) =>
    ['appraisal', appraisalId, 'report-book', 'part-seed', key] as const,
  outline: (appraisalId: string | undefined) =>
    ['appraisal', appraisalId, 'report-book', 'outline'] as const,
  values: (appraisalId: string | undefined) =>
    ['appraisal', appraisalId, 'report-book', 'values'] as const,
  /** Every part's html of one appraisal (a prefix, for invalidation). */
  partHtmlAll: (appraisalId: string | undefined) =>
    ['appraisal', appraisalId, 'report-book', 'part-html'] as const,
  /** One part's html; the format is in the key because Short prints some parts differently. */
  partHtml: (appraisalId: string | undefined, key: string, format: string) =>
    ['appraisal', appraisalId, 'report-book', 'part-html', key, format] as const,
};

/**
 * GET /appraisals/{appraisalId}/report-book/outline
 * Print order with numbers and page labels; pages come from the last generated preview (null when none).
 */
export const useGetReportOutline = (appraisalId: string | undefined) =>
  useQuery({
    queryKey: reportBookKeys.outline(appraisalId),
    queryFn: async (): Promise<ReportOutline> => {
      const { data } = await axios.get(`/appraisals/${appraisalId}/report-book/outline`);
      return data;
    },
    enabled: !!appraisalId,
  });

/**
 * The completed job behind the book's last preview, so the page can show that PDF on open.
 * The outline's `previewJobId` when it has one; otherwise the caller's newest finished appraisal-book
 * job for this appraisal (GET /reports/jobs is owner-scoped, so a preview made by someone else is not found).
 * Nothing is asked when no preview exists. `fromOutline`: the outline named it, so it is known to be finished.
 */
export const useLatestBookPreviewJobId = (
  appraisalId: string | undefined,
  outline: ReportOutline | undefined,
): { jobId: string; fromOutline: boolean } | undefined => {
  const needJobs = !!appraisalId && !!outline?.generatedAt && !outline.previewJobId;
  const { data } = useQuery({
    queryKey: reportKeys.jobs(),
    queryFn: listReportJobs,
    enabled: needJobs,
    staleTime: 30_000,
  });
  if (outline?.previewJobId) return { jobId: outline.previewJobId, fromOutline: true };
  const jobId = data
    ?.filter(
      j =>
        j.reportTypeKey === 'appraisal-book' &&
        j.entityId === appraisalId &&
        j.status === 'Completed',
    )
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))[0]?.jobId;
  return jobId ? { jobId, fromOutline: false } : undefined;
};

/**
 * GET /appraisals/{appraisalId}/report-book/values
 * The system values the section editor can insert (as plain text).
 */
export const useGetReportValues = (appraisalId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: reportBookKeys.values(appraisalId),
    queryFn: async (): Promise<ReportValue[]> => {
      const { data } = await axios.get(`/appraisals/${appraisalId}/report-book/values`);
      return data;
    },
    enabled: !!appraisalId && enabled,
  });

/**
 * GET /appraisals/{appraisalId}/report-book
 * The book's format and custom sections.
 */
export const useGetReportBook = (appraisalId: string | undefined) =>
  useQuery({
    queryKey: reportBookKeys.book(appraisalId),
    queryFn: async (): Promise<ReportBook> => {
      const { data } = await axios.get(`/appraisals/${appraisalId}/report-book`);
      return data;
    },
    enabled: !!appraisalId,
  });

/**
 * GET /appraisals/{appraisalId}/report-book/parts/{key}/html?seed=true  ->  text/html
 * The system's own text for one part, for "write my own" to start from (no images, no blanks marked).
 * Resolves to `null` on a 404: the part is not printed, so there is nothing to start from.
 */
export const fetchPartSeed = async (appraisalId: string, key: string): Promise<string | null> => {
  try {
    const { data } = await axios.get(
      `/appraisals/${appraisalId}/report-book/parts/${encodeURIComponent(key)}/html`,
      { params: { seed: true }, responseType: 'text', transformResponse: r => r },
    );
    return data;
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) return null;
    throw error;
  }
};

export const useGetPartSeed = (appraisalId: string | undefined, key: string, enabled = true) =>
  useQuery({
    queryKey: reportBookKeys.partSeed(appraisalId, key),
    queryFn: () => fetchPartSeed(appraisalId as string, key),
    enabled: !!appraisalId && enabled,
    staleTime: 0,
    retry: false,
  });

/**
 * GET /appraisals/{appraisalId}/report-book/parts/{key}/html  ->  text/html
 * A standalone HTML document of one system part, rendered from the current data with the book's CSS
 * (a blank prints as "-" and carries the class `bk-blank`). Shown in a sandboxed iframe, never as a URL.
 */
export const useGetPartHtml = (
  appraisalId: string | undefined,
  key: string,
  format: string,
  enabled = true,
) =>
  useQuery({
    queryKey: reportBookKeys.partHtml(appraisalId, key, format),
    queryFn: async (): Promise<string> => {
      const { data } = await axios.get(
        `/appraisals/${appraisalId}/report-book/parts/${encodeURIComponent(key)}/html`,
        { responseType: 'text', transformResponse: r => r },
      );
      return data;
    },
    enabled: !!appraisalId && enabled,
    staleTime: 30_000,
  });

/** Every write refetches both the outline (numbers, pages) and the book (the sections). */
const useInvalidateBook = () => {
  const queryClient = useQueryClient();
  return (appraisalId: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: reportBookKeys.outline(appraisalId) }),
      queryClient.invalidateQueries({ queryKey: reportBookKeys.partHtmlAll(appraisalId) }),
      queryClient.invalidateQueries({ queryKey: reportBookKeys.book(appraisalId), exact: true }),
    ]);
};

/** Toasts why a section call failed. `fallback`, when given, replaces the generic message for an error with no known code. */
export const useSectionErrorToast = () => {
  const { t } = useTranslation('appraisal');
  return (error: unknown, fallback?: string) => {
    // The server's codes for "that cannot be done to this part" say it in the user's language.
    const code = (error as { apiError?: { errorCode?: string | null } } | null)?.apiError
      ?.errorCode;
    const known: Record<string, string> = {
      PART_HAS_REPLACEMENT: t('reportBook.errors.partHasReplacement'),
      PART_HIDDEN: t('reportBook.errors.partHidden'),
      APPRAISAL_CLOSED: t('reportBook.errors.appraisalClosed'),
      DUPLICATE_REPLACEMENT: t('reportBook.errors.duplicateReplacement'),
      TOO_MANY_SECTIONS: t('reportBook.errors.tooManySections'),
    };
    const message =
      (code && known[code]) || fallback || errorText(error, t('reportBook.saveFailed'));
    // One toast per distinct error: the same failure again replaces it (and restarts its timer)
    // instead of stacking another one on top.
    toast.error(message, { id: `report-book-error:${message}` });
  };
};

const useSectionError = () => {
  const toastError = useSectionErrorToast();
  return (error: unknown) => toastError(error);
};

/** POST /appraisals/{appraisalId}/report-book/sections  ->  { id } */
export const useCreateReportSection = () => {
  const invalidate = useInvalidateBook();
  const onError = useSectionError();
  return useMutation({
    mutationFn: async ({
      appraisalId,
      ...body
    }: NewSectionBody & { appraisalId: string }): Promise<{ id: string }> => {
      const { data } = await axios.post(`/appraisals/${appraisalId}/report-book/sections`, body);
      return data;
    },
    // Awaited, so the caller can select the new row the moment the mutation resolves.
    onSuccess: (_, { appraisalId }) => invalidate(appraisalId),
    onError,
  });
};

/** PUT /appraisals/{appraisalId}/report-book/sections/{sectionId} */
export const useUpdateReportSection = () => {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateBook();
  const onError = useSectionError();
  return useMutation({
    mutationFn: async ({
      appraisalId,
      sectionId,
      ...body
    }: SectionBody & {
      appraisalId: string;
      sectionId: string;
      /** The API checks these against the stored section on every PUT: send them back as they are. */
      anchorPartKey: string;
      replacesPartKey: string | null;
    }): Promise<void> => {
      await axios.put(`/appraisals/${appraisalId}/report-book/sections/${sectionId}`, body);
    },
    onSuccess: async (_, { appraisalId, sectionId, ...body }) => {
      // Patch first: the pane's "saved" baseline must not flash back to the old text while the refetch runs.
      const key = reportBookKeys.book(appraisalId);
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      queryClient.setQueryData<ReportBook>(
        key,
        old =>
          old && {
            ...old,
            sections: old.sections?.map(s => (s.id === sectionId ? { ...s, ...body } : s)),
          },
      );
      await invalidate(appraisalId);
    },
    onError,
  });
};

/**
 * Hide a system part (it is not printed, and the numbers after it move up) or show it again.
 * PUT / DELETE /appraisals/{appraisalId}/report-book/parts/{key}/hidden  ->  204
 */
export const useSetPartHidden = () => {
  const invalidate = useInvalidateBook();
  const onError = useSectionError();
  return useMutation({
    mutationFn: async ({
      appraisalId,
      key,
      hidden,
    }: {
      appraisalId: string;
      key: string;
      hidden: boolean;
    }): Promise<void> => {
      const url = `/appraisals/${appraisalId}/report-book/parts/${encodeURIComponent(key)}/hidden`;
      if (hidden) await axios.put(url);
      else await axios.delete(url);
    },
    // the outline (numbers, pages), the book and the part's own html all follow
    onSuccess: (_, { appraisalId }) => invalidate(appraisalId),
    onError,
  });
};

/** DELETE /appraisals/{appraisalId}/report-book/sections/{sectionId}  (a replacement: restores the system part) */
export const useDeleteReportSection = () => {
  const invalidate = useInvalidateBook();
  const onError = useSectionError();
  return useMutation({
    mutationFn: async ({
      appraisalId,
      sectionId,
    }: {
      appraisalId: string;
      sectionId: string;
    }): Promise<void> => {
      await axios.delete(`/appraisals/${appraisalId}/report-book/sections/${sectionId}`);
    },
    onSuccess: (_, { appraisalId }) => invalidate(appraisalId),
    onError,
  });
};

/** PUT /appraisals/{appraisalId}/report-book/sections/order  body [{ id, anchorPartKey, sortOrder }] */
// No toast of its own: its only caller (inserting after a row) reports through `useSectionErrorToast`.
export const useReorderReportSections = () => {
  const invalidate = useInvalidateBook();
  return useMutation({
    mutationFn: async ({
      appraisalId,
      entries,
    }: {
      appraisalId: string;
      entries: SectionOrderEntry[];
    }): Promise<void> => {
      await axios.put(`/appraisals/${appraisalId}/report-book/sections/order`, entries);
    },
    onSuccess: (_, { appraisalId }) => invalidate(appraisalId),
  });
};
