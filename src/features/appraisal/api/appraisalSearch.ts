import {
  useQueries,
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from '@tanstack/react-query';
import axios from '@shared/api/axiosInstance';
import { pinnedTerm } from '@shared/api/search';
import { shouldRetry } from '@shared/api/shouldRetry';
import { downloadBlob } from '@shared/api/blobTransfer';
import { saveBlob } from '@/shared/utils/saveBlob';
import type { SearchMatch } from '@/shared/types/search';

// ── Types ──────────────────────────────────────────────────

export interface AppraisalSearchParams {
  /**
   * Scoped search: the free-text box writes ONE of these instead of `search` when the user pins a
   * column. Declared so a typo in the scope list is a type error rather than a query parameter the
   * API quietly ignores — which would return an unfiltered list.
   */
  appraisalNumber?: string;
  customerName?: string;
  requestNumber?: string;
  search?: string;
  status?: string;
  priority?: string;
  appraisalType?: string;
  slaStatus?: string;
  assignmentType?: string;
  assigneeUserId?: string;
  assigneeCompanyId?: string;
  /** Request requestor (RM) user code(s), comma-joined. */
  requestor?: string;
  channel?: string;
  bankingSegment?: string;
  purpose?: string;
  /** Matches appraisals having at least one property of this type */
  propertyType?: string;
  isPma?: boolean;
  province?: string;
  district?: string;
  createdFrom?: string;
  createdTo?: string;
  slaDueDateFrom?: string;
  slaDueDateTo?: string;
  assignedDateFrom?: string;
  assignedDateTo?: string;
  appointmentDateFrom?: string;
  appointmentDateTo?: string;
  /** The appraisal (valuation) date range; the end day is included. */
  appraisalDateFrom?: string;
  appraisalDateTo?: string;
  /** All-fields search only: order rows by the field that matched and fill `matchGroup*`. */
  groupByMatch?: boolean;
  sortBy?: string;
  sortDir?: string;
  pageNumber: number;
  pageSize: number;
}

export interface AppraisalDto {
  id: string;
  appraisalNumber: string | null;
  requestId: string;
  requestNumber: string | null;
  status: string;
  appraisalType: string;
  priority: string;
  isPma: boolean;
  isSuspended: boolean;
  purpose: string | null;
  previouslyQuotedNumber?: string | null;
  channel: string | null;
  bankingSegment: string | null;
  facilityLimit: number | null;
  requestedBy: string | null;
  requestedAt: string | null;
  slaDays: number | null;
  slaDueDate: string | null;
  slaStatus: string | null;
  propertyCount: number;
  /** Distinct property type codes on this appraisal, comma-joined (e.g. "B, L, LB") */
  propertyTypes: string | null;
  createdAt: string | null;
  appraisalValue: number | null;
  assigneeUserId: string | null; // username like "P5229", not GUID
  /**
   * Display name for `assigneeUserId`, resolved by the API. Optional: absent until the backend
   * sends it, in which case the list shows the user code alone.
   */
  assigneeName?: string | null;
  /** The request's requestor (RM): user code and the name the request recorded. */
  requestorCode?: string | null;
  requestorName?: string | null;
  assigneeCompanyId: string | null;
  assignmentType: string | null;
  assignmentStatus: string | null;
  assignedDate: string | null;
  companyName: string | null;
  companyNameLocal?: string | null;
  customerName: string | null;
  /**
   * How many customers the request carries. `customerName` is only one of them — the view takes a
   * TOP 1 — while the customer search matches ANY of them, so a row can legitimately answer a
   * search for a name it does not display. The list shows "+N" so that reads as extra customers
   * rather than as a wrong result.
   */
  customerCount: number;
  province: string | null;
  district: string | null;
  subDistrict: string | null;
  appointmentDateTime: string | null;
  /** The valuation date, falling back to the appointment, then the completion (ISO datetime). */
  appraisalDate?: string | null;
  inspectionNumber: number | null;
  /** Groups appraisals raised together; null for a standalone one. */
  groupTag: string | null;
  /** SLA hours expressed in 8-hour working days, computed by the view. */
  slaBusinessDays: number | null;
  /** First-submission timestamp — the SLA end-point. */
  submittedAt: string | null;
  /**
   * Present in the API response but NOT surfaced as columns: nothing writes either of them.
   * Checked against the database — 0 of 105,491 assignments carry an internal appraiser name, and
   * 0 of the 153 External assignments carry an external appraiser id or name. A column for either
   * would be permanently empty.
   */
  internalAppraiserId: string | null;
  internalAppraiserName: string | null;
  externalAppraiserId: string | null;
  externalAppraiserName: string | null;
  elapsedHours: number | null;
  remainingHours: number | null;
  /**
   * Why the row answers the all-fields `search`: every field that matched, best rank first. The
   * search reaches columns the list never shows (a previous appraisal number, a title deed), so
   * without it a row can be in the result for no visible reason. Null without `search`.
   */
  matchedOn?: SearchMatch[] | null;
  /** `groupByMatch` only (null otherwise): the highest-priority matched field, or 'address'. */
  matchGroup?: string | null;
  /** Rows in that group across the whole result. */
  matchGroupCount?: number | null;
  /** The group began on an earlier page. */
  matchGroupContinued?: boolean | null;
  /** The previous appraisal's number (CAS or legacy AS400 book). Null when there is none. */
  prevAppraisalNumber?: string | null;
}

export interface AppraisalSearchResponse {
  result: {
    items: AppraisalDto[];
    count: number;
    pageNumber: number;
    pageSize: number;
  };
}

/** The fields the list can group by — each is also a filter key of the list query. */
export type AppraisalGroupBy = 'status' | 'slaStatus' | 'priority' | 'province' | 'assignmentType';

/** One group of GET /appraisals/groups. `key` is the raw stored value, '' for "none". */
export interface AppraisalGroupRow {
  key: string;
  count: number;
  breached: number;
  atRisk: number;
}

export interface AppraisalGroupsResponse {
  groups: AppraisalGroupRow[];
  total: number;
}

export interface SmartViewDto {
  key: string;
  name: string;
  description: string;
  filters: Record<string, string>;
}

export interface SavedSearchDto {
  id: string;
  name: string;
  entityType: string;
  filtersJson: string;
  sortBy: string | null;
  sortDir: string | null;
  createdAt: string;
  updatedAt: string;
}

// ── Query Keys ─────────────────────────────────────────────

export const appraisalSearchKeys = {
  all: ['appraisal-search'] as const,
  list: (params: AppraisalSearchParams) => ['appraisal-search', 'list', params] as const,
  views: ['appraisal-search', 'views'] as const,
  savedSearches: (entityType?: string) => ['saved-searches', entityType] as const,
};

// ── Hooks ──────────────────────────────────────────────────

export function useAppraisalSearch(params: AppraisalSearchParams, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: appraisalSearchKeys.list(params),
    // `signal` comes from React Query and is forwarded to axios so a superseded request is
    // actually aborted. The filter dropdowns are not debounced — only the search box is — so
    // setting three filters in a row used to leave three requests running to completion with
    // two of the results discarded on arrival.
    queryFn: async ({ signal }) => {
      const cleanParams = Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null),
      );
      const { data } = await axios.get<AppraisalSearchResponse>('/appraisals', {
        params: cleanParams,
        signal,
      });
      return data;
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    enabled: options?.enabled,
  });
}

/**
 * How many rows the term would return in each of `fields`, for the search box's "search in" rows.
 *
 * One request per field, each asking for a single row and reading `count` off the envelope. The
 * term goes in as that field's own parameter — 'all' as `search` — exactly as the page sends it,
 * so a count here is the total the table would show after picking that field. Filters ride along
 * for the same reason.
 */
export function useAppraisalSearchCounts(
  term: string,
  fields: readonly string[],
  filters: Record<string, string>,
  enabled: boolean,
  /** Read a stale count that is refetching as `undefined` (still deciding). The fallback needs this; the suggest panel can show the old number. */
  freshOnly = false,
) {
  const results = useQueries({
    queries: fields.map(field => {
      // What this field actually sends: a pinned field gets the bare term, so `***` is empty there.
      const sent = field === 'all' ? term : pinnedTerm(term);
      const params: AppraisalSearchParams = {
        ...(field === 'all' ? { search: sent } : { [field]: sent }),
        ...filters,
        pageNumber: 0,
        pageSize: 1,
      };
      return {
        queryKey: [...appraisalSearchKeys.all, 'count', params] as const,
        queryFn: async ({ signal }: { signal: AbortSignal }) => {
          const { data } = await axios.get<AppraisalSearchResponse>('/appraisals', {
            params,
            signal,
          });
          return data.result.count;
        },
        enabled: enabled && sent.length > 0,
        staleTime: 30_000,
        // A failed count reads as null: the global rule (no retry of a 4xx or a cancel), capped at
        // one retry so a blip does not hold the fallback behind the default backoff.
        retry: (n: number, e: unknown) => shouldRetry(n, e, 1),
      };
    }),
  });
  // null on error, so a failed count stops spinning instead of reading as "still loading".
  return Object.fromEntries(
    fields.map((f, i) => [
      f,
      // Fetching comes before the error check: a failed query with old data keeps status 'error'
      // while it refetches, and that is still deciding, not a skip.
      freshOnly &&
      results[i].fetchStatus === 'fetching' &&
      (results[i].isStale || results[i].isError)
        ? undefined
        : results[i].isError
          ? null
          : results[i].data,
    ]),
  ) as Record<string, number | null | undefined>;
}

/**
 * Counts per group for the list's group rail: the same filters and search as the list itself, minus
 * paging and sorting (they do not change a count). Ordered by count, highest first.
 */
export function useAppraisalGroups(
  groupBy: AppraisalGroupBy | null,
  params: Omit<AppraisalSearchParams, 'pageNumber' | 'pageSize' | 'sortBy' | 'sortDir'>,
) {
  return useQuery({
    queryKey: [...appraisalSearchKeys.all, 'groups', groupBy, params] as const,
    queryFn: async ({ signal }) => {
      const cleanParams = Object.fromEntries(
        Object.entries({ ...params, groupBy }).filter(
          ([, v]) => v !== undefined && v !== '' && v !== null,
        ),
      );
      const { data } = await axios.get<AppraisalGroupsResponse>('/appraisals/groups', {
        params: cleanParams,
        signal,
      });
      return data;
    },
    enabled: groupBy !== null,
    // Keep the old counts while a filter change reloads them, but not across a change of FIELD:
    // status counts under a province title is worse than a skeleton.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[2] === groupBy ? prev : undefined),
    staleTime: 30_000,
  });
}

export function useSmartViews() {
  return useQuery({
    queryKey: appraisalSearchKeys.views,
    queryFn: async () => {
      const { data } = await axios.get<{ views: SmartViewDto[] }>('/appraisals/views');
      return data.views;
    },
    staleTime: 5 * 60_000,
  });
}

export function useSavedSearches(entityType?: string) {
  return useQuery({
    queryKey: appraisalSearchKeys.savedSearches(entityType),
    queryFn: async () => {
      const { data } = await axios.get<{ items: SavedSearchDto[] }>('/saved-searches', {
        params: entityType ? { entityType } : undefined,
      });
      return data.items;
    },
  });
}

export function useCreateSavedSearch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      name: string;
      entityType: string;
      filtersJson: string;
      sortBy?: string;
      sortDir?: string;
    }) => {
      const { data } = await axios.post('/saved-searches', payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['saved-searches'] });
    },
  });
}

export function useDeleteSavedSearch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await axios.delete(`/saved-searches/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['saved-searches'] });
    },
  });
}

/**
 * Server-side row cap on /appraisals/export (MaxExportRows in ExportAppraisalsQueryHandler).
 * A larger result set is silently truncated to the first N rows in the current sort order, so the
 * caller has to warn before downloading a file that only looks complete.
 */
export const MAX_EXPORT_ROWS = 10_000;

export async function exportAppraisals(
  params: Omit<AppraisalSearchParams, 'pageNumber' | 'pageSize'>,
  format: 'xlsx' | 'csv' = 'xlsx',
) {
  const cleanParams = Object.fromEntries(
    Object.entries({ ...params, format })
      .filter(([, v]) => v !== undefined && v !== '' && v !== null)
      .map(([k, v]) => [k, String(v)]),
  );
  // The global axios timeout is 10s, which a full export blows through routinely — the server
  // builds up to MAX_EXPORT_ROWS rows off the view before sending a byte. blobTransfer waits on
  // idle time instead of capping the total, so a slow export finishes and a dead one still ends.
  const { data } = await downloadBlob('/appraisals/export', { params: cleanParams });
  saveBlob(data, `appraisals-${new Date().toISOString().slice(0, 10)}.${format}`);
}
