/**
 * React Query hooks for the Workflow `/meetings` API.
 *
 * Mirrors the pattern in `features/appraisal/api/decisionSummary.ts`:
 * - axios via `@shared/api/axiosInstance`
 * - typed query keys exported as a `meetingKeys` factory
 * - mutations invalidate `['meetings']`, the affected `['meeting', id]`,
 *   and the `['meetingQueue']` cache as appropriate.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import axios from '@shared/api/axiosInstance';
import { invalidateQueriesFor } from '@/features/appraisal/store/liftoffStore';
import type {
  AddMeetingItemsRequest,
  AppraisalType,
  AddMeetingMemberRequest,
  BulkCreateMeetingsRequest,
  BulkCreateMeetingsResponse,
  CancelMeetingRequest,
  CreateAcknowledgementQueueItemRequest,
  CreateMeetingRequest,
  CreateMeetingResponse,
  GenerateMeetingDocumentRequest,
  GetMeetingQueueParams,
  GetMeetingsParams,
  LinkMeetingDocumentRequest,
  MeetingDetailDto,
  MeetingDocumentDto,
  MeetingListItemDto,
  MeetingQueueItemDto,
  PaginatedResult,
  RecallItemRequest,
  RouteBackItemRequest,
  SendInvitationResponse,
  UpdateMeetingAgendaRequest,
  UpdateMeetingMemberPositionRequest,
  UpdateMeetingRequest,
} from './types';

/** The task-list caches (prefixes), as useCompleteActivity invalidates them. */
const TASK_LIST_KEYS = [
  ['my-tasks'],
  ['kanban-column'],
  ['task-group-counts'],
  ['task-counts'],
  ['pool-tasks'],
] as const;

// ==================== Query Keys ====================

export const meetingDocumentKeys = {
  all: ['meetingDocuments'] as const,
  byMeeting: (meetingId: string) => ['meetingDocuments', meetingId] as const,
};

export const meetingKeys = {
  all: ['meetings'] as const,
  list: (params: GetMeetingsParams) =>
    [
      'meetings',
      {
        pageNumber: params.pageNumber ?? 0,
        pageSize: params.pageSize ?? 20,
        ...(params.status && { status: params.status }),
        ...(params.isHistory !== undefined && { isHistory: params.isHistory }),
        ...(params.search && { search: params.search }),
        ...(params.meetingNo && { meetingNo: params.meetingNo }),
        ...(params.customerName && { customerName: params.customerName }),
        ...(params.fromDate && { fromDate: params.fromDate }),
        ...(params.toDate && { toDate: params.toDate }),
        ...(params.sortBy && { sortBy: params.sortBy }),
        ...(params.sortDir && { sortDir: params.sortDir }),
      },
    ] as const,
  detailAll: ['meeting'] as const,
  detail: (id: string) => ['meeting', id] as const,
  queue: (params: GetMeetingQueueParams) =>
    [
      'meetingQueue',
      {
        pageNumber: params.pageNumber ?? 0,
        pageSize: params.pageSize ?? 20,
        status: params.status ?? 'Queued',
      },
    ] as const,
  queueAll: ['meetingQueue'] as const,
};

// ==================== Queries ====================

/** GET /meetings */
export const useGetMeetings = (params: GetMeetingsParams = {}) => {
  return useQuery({
    queryKey: meetingKeys.list(params),
    queryFn: async (): Promise<PaginatedResult<MeetingListItemDto>> => {
      const { data } = await axios.get('/meetings', {
        params: {
          PageNumber: params.pageNumber ?? 0,
          PageSize: params.pageSize ?? 20,
          ...(params.status && { Status: params.status }),
          ...(params.isHistory !== undefined && { IsHistory: params.isHistory }),
          ...(params.search && { Search: params.search }),
          ...(params.meetingNo && { MeetingNo: params.meetingNo }),
          ...(params.customerName && { CustomerName: params.customerName }),
          ...(params.fromDate && { FromDate: params.fromDate }),
          ...(params.toDate && { ToDate: params.toDate }),
          ...(params.sortBy && { SortBy: params.sortBy }),
          ...(params.sortDir && { SortDir: params.sortDir }),
        },
      });
      return data;
    },
  });
};

/**
 * GET /meetings/{id}
 *
 * `shouldPoll` powers the detail page's live session mode. It is evaluated against the latest
 * response rather than being a fixed flag, because the effective `InProgress` status is derived
 * server-side (InvitationSent + StartAt passed) and so isn't known until data arrives — and it
 * can flip mid-session when the meeting ends.
 */
export const useGetMeetingDetail = (
  id: string | undefined,
  options?: {
    shouldPoll?: (meeting: MeetingDetailDto) => boolean;
    intervalMs?: number;
  },
) => {
  const { shouldPoll, intervalMs = 15_000 } = options ?? {};

  return useQuery({
    queryKey: meetingKeys.detail(id ?? ''),
    queryFn: async (): Promise<MeetingDetailDto> => {
      const { data } = await axios.get(`/meetings/${id}`);
      return data;
    },
    enabled: !!id,
    refetchInterval: query => {
      if (!shouldPoll) return false;
      const meeting = query.state.data;
      return meeting && shouldPoll(meeting) ? intervalMs : false;
    },
  });
};

/** GET /meetings/queue */
export const useGetMeetingQueue = (params: GetMeetingQueueParams = {}) => {
  return useQuery({
    queryKey: meetingKeys.queue(params),
    queryFn: async (): Promise<PaginatedResult<MeetingQueueItemDto>> => {
      const { data } = await axios.get('/meetings/queue', {
        params: {
          PageNumber: params.pageNumber ?? 0,
          PageSize: params.pageSize ?? 20,
          Status: params.status ?? 'Queued',
        },
      });
      return data;
    },
  });
};

// ==================== Mutations ====================

/** POST /meetings */
export const useCreateMeeting = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: CreateMeetingRequest): Promise<CreateMeetingResponse> => {
      const { data } = await axios.post('/meetings', body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });
};

/** PUT /meetings/{id} */
export const useUpdateMeeting = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateMeetingRequest }) => {
      await axios.put(`/meetings/${id}`, body);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });
};

/** POST /meetings/{id}/items */
export const useAddMeetingItems = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: AddMeetingItemsRequest }) => {
      await axios.post(`/meetings/${id}/items`, body);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.queueAll });
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });
};

/** DELETE /meetings/{id}/items/{appraisalId} */
export const useRemoveMeetingItem = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, appraisalId }: { id: string; appraisalId: string }) => {
      await axios.delete(`/meetings/${id}/items/${appraisalId}`);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.queueAll });
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });
};

/** POST /meetings/{id}/cancel */
export const useCancelMeeting = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: CancelMeetingRequest }) => {
      await axios.post(`/meetings/${id}/cancel`, body);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.queueAll });
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });
};

/** POST /meetings/bulk */
export const useBulkCreateMeetings = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: BulkCreateMeetingsRequest): Promise<BulkCreateMeetingsResponse> => {
      const { data } = await axios.post('/meetings/bulk', body);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
      queryClient.invalidateQueries({ queryKey: meetingKeys.queueAll });
    },
  });
};

/** POST /meetings/{id}/cut-off */
export const useCutOffMeeting = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      await axios.post(`/meetings/${id}/cut-off`);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.queueAll });
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });
};

/** POST /meetings/{id}/end */
export const useEndMeeting = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      await axios.post(`/meetings/${id}/end`);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.queueAll });
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });
};

/** POST /meetings/{id}/send-invitation */
export const useSendInvitation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      from,
      to,
      cc,
      bcc,
      subject,
      content,
      attachments,
    }: {
      id: string;
      from: string;
      to?: string;
      cc?: string;
      bcc?: string;
      subject: string;
      content?: string;
      attachments?: string[];
    }): Promise<SendInvitationResponse> => {
      const { data } = await axios.post(`/meetings/${id}/send-invitation`, {
        from,
        to,
        cc,
        bcc,
        subject,
        content,
        attachments,
      });
      return data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });
};

/** POST /meetings/{id}/items/{appraisalId}/release */
export const useReleaseMeetingItem = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ meetingId, appraisalId }: { meetingId: string; appraisalId: string }) => {
      await axios.post(`/meetings/${meetingId}/items/${appraisalId}/release`);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });
};

/**
 * POST /meetings/queue/items/{appraisalId}/routeback — IntAdmin sends a queued (or, while the
 * meeting is still New, an agenda) tier-3 case back to the appraisal team.
 */
export const useRouteBackToAppraisal = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      appraisalId,
      body,
    }: {
      appraisalId: string;
      /** Not sent: names the workflow instance whose caches go stale on success. */
      workflowInstanceId: string | null;
      body: RouteBackItemRequest;
    }) => {
      await axios.post(`/meetings/queue/items/${appraisalId}/routeback`, body);
    },
    onSuccess: (_data, { appraisalId, workflowInstanceId }) => {
      // The case moved back in its workflow: refresh the task lists and what shows where it is
      // (workflow progress, task history, the task itself), as completing an activity does.
      for (const queryKey of TASK_LIST_KEYS) queryClient.invalidateQueries({ queryKey });
      void invalidateQueriesFor(queryClient, [appraisalId, workflowInstanceId]);
      queryClient.invalidateQueries({ queryKey: meetingKeys.queueAll });
      // The case may have been on a meeting's agenda: refresh every meeting view too.
      queryClient.invalidateQueries({ queryKey: meetingKeys.detailAll });
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });
};

/** POST /meetings/{id}/items/{appraisalId}/routeback */
export const useRouteBackMeetingItem = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      meetingId,
      appraisalId,
      body,
    }: {
      meetingId: string;
      appraisalId: string;
      body: RouteBackItemRequest;
    }) => {
      await axios.post(`/meetings/${meetingId}/items/${appraisalId}/routeback`, body);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });
};

/** POST /meetings/{id}/items/{appraisalId}/recall */
export const useRecallMeetingItem = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      meetingId,
      appraisalId,
      body,
    }: {
      meetingId: string;
      appraisalId: string;
      body: RecallItemRequest;
    }) => {
      await axios.post(`/meetings/${meetingId}/items/${appraisalId}/recall`, body);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
      // Recall moves a MeetingQueueItem row (Released -> Assigned) — invalidate the queue too.
      queryClient.invalidateQueries({ queryKey: meetingKeys.queueAll });
    },
  });
};

/** POST /meetings/{id}/members */
export const useAddMeetingMember = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      meetingId,
      body,
    }: {
      meetingId: string;
      body: AddMeetingMemberRequest;
    }) => {
      await axios.post(`/meetings/${meetingId}/members`, body);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.meetingId) });
    },
  });
};

/** DELETE /meetings/{id}/members/{memberId} */
export const useRemoveMeetingMember = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ meetingId, memberId }: { meetingId: string; memberId: string }) => {
      await axios.delete(`/meetings/${meetingId}/members/${memberId}`);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.meetingId) });
    },
  });
};

/** PATCH /meetings/{id}/members/{memberId} */
export const useUpdateMeetingMemberPosition = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      meetingId,
      memberId,
      body,
    }: {
      meetingId: string;
      memberId: string;
      body: UpdateMeetingMemberPositionRequest;
    }) => {
      await axios.patch(`/meetings/${meetingId}/members/${memberId}`, body);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.meetingId) });
    },
  });
};

/** PATCH /meetings/{id}/agenda */
export const useUpdateMeetingAgenda = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      meetingId,
      body,
    }: {
      meetingId: string;
      body: UpdateMeetingAgendaRequest;
    }) => {
      await axios.patch(`/meetings/${meetingId}/agenda`, body);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.meetingId) });
    },
  });
};

/** POST /meetings/acknowledgement-queue */
export const useCreateAcknowledgementQueueItem = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: CreateAcknowledgementQueueItemRequest) => {
      await axios.post('/meetings/acknowledgement-queue', body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.queueAll });
    },
  });
};

// ==================== Meeting Document Hooks ====================

/** GET /meetings/{id}/documents */
export const useGetMeetingDocuments = (meetingId: string | undefined) => {
  return useQuery({
    queryKey: meetingDocumentKeys.byMeeting(meetingId ?? ''),
    queryFn: async (): Promise<MeetingDocumentDto[]> => {
      const { data } = await axios.get(`/meetings/${meetingId}/documents`);
      return data;
    },
    enabled: !!meetingId,
  });
};

/** POST /meetings/{id}/documents/generate */
export const useGenerateMeetingDocument = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      meetingId,
      body,
    }: {
      meetingId: string;
      body: GenerateMeetingDocumentRequest;
    }): Promise<MeetingDocumentDto> => {
      const { data } = await axios.post(`/meetings/${meetingId}/documents/generate`, body);
      return data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: meetingDocumentKeys.byMeeting(variables.meetingId),
      });
    },
  });
};

/** POST /meetings/{id}/documents */
export const useLinkMeetingDocument = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      meetingId,
      body,
    }: {
      meetingId: string;
      body: LinkMeetingDocumentRequest;
    }): Promise<MeetingDocumentDto> => {
      const { data } = await axios.post(`/meetings/${meetingId}/documents`, body);
      return data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: meetingDocumentKeys.byMeeting(variables.meetingId),
      });
    },
  });
};

/** DELETE /meetings/{id}/documents/{documentId} */
export const useRemoveMeetingDocument = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ meetingId, documentId }: { meetingId: string; documentId: string }) => {
      await axios.delete(`/meetings/${meetingId}/documents/${documentId}`);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: meetingDocumentKeys.byMeeting(variables.meetingId),
      });
    },
  });
};

export const MOVE_AGENDA_MUTATION_KEY = ['moveMeetingItemAgenda'] as const;

/** PATCH /meetings/{id}/items/{itemId}/agenda — `agenda: null` restores the system default. */
export const useMoveMeetingItemAgenda = () => {
  const queryClient = useQueryClient();
  const { t } = useTranslation('meeting');

  return useMutation({
    mutationKey: MOVE_AGENDA_MUTATION_KEY,
    mutationFn: async ({
      meetingId,
      itemId,
      agenda,
    }: {
      meetingId: string;
      itemId: string;
      agenda: AppraisalType | null;
    }) => {
      await axios.patch(`/meetings/${meetingId}/items/${itemId}/agenda`, { agenda });
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.all });
      // Toasts live here, not in `mutate()` callbacks: those are dropped if the panel unmounts
      // mid-request (search, filter, permission change), these still run.
      toast.success(t('agendaMove.moved'));
      // Returned so the mutation stays pending (and the UI locked) until the detail refetch lands.
      return queryClient.invalidateQueries({ queryKey: meetingKeys.detail(variables.meetingId) });
    },
    onError: (error: unknown) => {
      const detail = (error as { apiError?: { detail?: string } })?.apiError?.detail;
      toast.error(detail || t('agendaMove.moveFailed'));
    },
  });
};
