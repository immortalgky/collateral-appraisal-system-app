import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axiosInstance from '@shared/api/axiosInstance';
import { workflowKeys } from './queryKeys';
import type {
  WorkflowDefinitionSummary,
  WorkflowDefinitionVersion,
  WorkflowSchema,
  ActivityTypeDefinition,
  PublishImpactReport,
  PublishVersionResponse,
  MigrateInstancesRequest,
  MigrateInstancesResult,
  SaveDraftSchemaResponse,
  ValidateWorkflowResponse,
  ValidationIssue,
} from '../types';
import { toDraftConflict, type DraftConflict } from '../utils/draftConflict';
import {
  bodyErrorMessage,
  toSaveValidationFailure,
  type SaveValidationFailure,
} from '../utils/saveFailure';
import { toInstancesPage } from '../utils/instancesPage';

/** Thrown by save/create when the backend answers 422 (structurally invalid schema). */
export type SaveValidationError = Error & { failure: SaveValidationFailure };

export function isSaveValidationError(err: unknown): err is SaveValidationError {
  return err instanceof Error && 'failure' in err;
}

/** Re-throw a 422 as a SaveValidationError; anything else passes through. */
function rethrowSaveFailure(err: unknown): never {
  const res = (err as { response?: { status: number; data: unknown } })?.response;
  const failure = toSaveValidationFailure(res?.status, res?.data);
  if (failure) {
    const e = new Error('SAVE_VALIDATION_FAILED') as SaveValidationError;
    e.failure = failure;
    throw e;
  }
  throw err;
}

// === Activity Types ===

export function useGetActivityTypes() {
  return useQuery({
    queryKey: workflowKeys.activityTypes(),
    queryFn: async () => {
      const { data } = await axiosInstance.get<{
        activityTypes: ActivityTypeDefinition[];
      }>('/api/workflows/activity-types');
      return data.activityTypes;
    },
    staleTime: 1000 * 60 * 30,
  });
}

// === Definitions ===

export function useGetDefinitions() {
  return useQuery({
    queryKey: workflowKeys.definitions(),
    queryFn: async () => {
      const { data } = await axiosInstance.get<{
        definitions: WorkflowDefinitionSummary[];
      }>('/api/workflows/definitions');
      return data.definitions;
    },
  });
}

export function useCreateDefinition() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      name: string;
      description: string;
      category: string;
      workflowSchema: WorkflowSchema;
    }) => {
      try {
        const { data } = await axiosInstance.post<{
          id: string;
          versionId: string;
          name: string;
          version: number;
          isValid: boolean;
          validationErrors: ValidationIssue[];
        }>('/api/workflows/definitions', payload);
        return data;
      } catch (err: unknown) {
        rethrowSaveFailure(err);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: workflowKeys.definitions() });
    },
  });
}

export function useUpdateDefinition() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      definitionId,
      ...payload
    }: {
      definitionId: string;
      description: string;
      category: string;
      isActive: boolean;
    }) => {
      const { data } = await axiosInstance.put(
        `/api/workflows/definitions/${definitionId}`,
        payload,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: workflowKeys.definitions() });
    },
  });
}

export function useDeleteDefinition() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (definitionId: string) => {
      await axiosInstance.delete(`/api/workflows/definitions/${definitionId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: workflowKeys.definitions() });
    },
  });
}

// === Versions ===

export function useGetVersions(definitionId: string) {
  return useQuery({
    queryKey: workflowKeys.versions(definitionId),
    queryFn: async () => {
      const { data } = await axiosInstance.get<{
        versions: WorkflowDefinitionVersion[];
      }>(`/api/workflows/definitions/${definitionId}/versions`);
      return data.versions;
    },
    enabled: !!definitionId,
  });
}

export function useGetVersion(definitionId: string, versionId: string) {
  return useQuery({
    queryKey: workflowKeys.version(definitionId, versionId),
    queryFn: async () => {
      const { data } = await axiosInstance.get<WorkflowDefinitionVersion>(
        `/api/workflows/definitions/${definitionId}/versions/${versionId}`,
      );
      return data;
    },
    enabled: !!definitionId && !!versionId,
  });
}

export function useGetLatestVersion(definitionId: string) {
  return useQuery({
    queryKey: workflowKeys.latestVersion(definitionId),
    queryFn: async () => {
      const { data } = await axiosInstance.get<WorkflowDefinitionVersion>(
        `/api/workflows/definitions/${definitionId}/latest-version`,
      );
      return data;
    },
    enabled: !!definitionId && definitionId !== 'new',
  });
}

export function useCreateDraft() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ definitionId }: { definitionId: string }) => {
      const { data } = await axiosInstance.post<{
        isSuccess: boolean;
        versionId: string;
        version: number;
        errorMessage: string | null;
      }>(`/api/workflows/definitions/${definitionId}/versions`, {});
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: workflowKeys.versions(variables.definitionId),
      });
      queryClient.invalidateQueries({
        queryKey: workflowKeys.latestVersion(variables.definitionId),
      });
    },
  });
}

/** Thrown by useSaveDraftSchema when someone else saved the draft since it was loaded. */
export type DraftConflictError = Error & { conflict: DraftConflict };

export function isDraftConflictError(err: unknown): err is DraftConflictError {
  return err instanceof Error && 'conflict' in err;
}

export function useSaveDraftSchema() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      definitionId,
      versionId,
      workflowSchema,
      expectedUpdatedOn,
    }: {
      definitionId: string;
      versionId: string;
      workflowSchema: WorkflowSchema;
      /** `updatedOn` of the version as loaded; the backend rejects a stale one with 409. */
      expectedUpdatedOn: string | null;
    }) => {
      try {
        const { data } = await axiosInstance.put<SaveDraftSchemaResponse>(
          `/api/workflows/definitions/${definitionId}/versions/${versionId}/schema`,
          // the string exactly as GET returned it (server compares at ms precision); omitted = no check
          { workflowSchema, expectedUpdatedOn: expectedUpdatedOn ?? undefined },
        );
        return data;
      } catch (err: unknown) {
        const res = (err as { response?: { status: number; data: unknown } })?.response;
        const conflict = toDraftConflict(res?.data);
        if (conflict) {
          const e = new Error('DRAFT_CONFLICT') as DraftConflictError;
          e.conflict = conflict;
          throw e;
        }
        rethrowSaveFailure(err);
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: workflowKeys.version(variables.definitionId, variables.versionId),
      });
      queryClient.invalidateQueries({
        queryKey: workflowKeys.latestVersion(variables.definitionId),
      });
    },
  });
}

export type PublishError = Error & {
  impactReport?: PublishImpactReport;
  /** The server's own words for the 409 (`error` / `detail`), when it sent any. */
  serverMessage?: string | null;
  validationErrors?: ValidationIssue[];
};

export function useValidateWorkflow() {
  return useMutation({
    mutationFn: async (workflowSchema: WorkflowSchema) => {
      const { data } = await axiosInstance.post<ValidateWorkflowResponse>(
        '/api/workflows/definitions/validate',
        { workflowSchema },
      );
      return data;
    },
  });
}

export function usePublishVersion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      definitionId,
      versionId,
      confirmedBreakingChangeHash = null,
    }: {
      definitionId: string;
      versionId: string;
      confirmedBreakingChangeHash?: string | null;
    }) => {
      try {
        const { data } = await axiosInstance.post<PublishVersionResponse>(
          `/api/workflows/definitions/${definitionId}/versions/${versionId}/publish`,
          { confirmedBreakingChangeHash },
        );
        return data;
      } catch (err: unknown) {
        const axiosErr = err as {
          response?: {
            status: number;
            data: { impactReport?: PublishImpactReport; validationErrors?: ValidationIssue[] };
          };
        };
        // 409: breaking changes changed since preview — the backend returns a refreshed report
        if (axiosErr?.response?.status === 409 && axiosErr.response.data.impactReport) {
          const conflict = new Error('BREAKING_CHANGE_CONFLICT') as PublishError;
          conflict.impactReport = axiosErr.response.data.impactReport;
          conflict.serverMessage = bodyErrorMessage(err);
          throw conflict;
        }
        // 422: schema failed validation — same issue shape as the lint
        if (axiosErr?.response?.status === 422) {
          const invalid = new Error('VALIDATION_FAILED') as PublishError;
          invalid.validationErrors = axiosErr.response.data.validationErrors ?? [];
          throw invalid;
        }
        throw err;
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: workflowKeys.versions(variables.definitionId),
      });
      queryClient.invalidateQueries({
        queryKey: workflowKeys.latestVersion(variables.definitionId),
      });
      queryClient.invalidateQueries({
        queryKey: workflowKeys.definitions(),
      });
    },
  });
}

export function usePreviewPublish() {
  return useMutation({
    mutationFn: async ({
      definitionId,
      versionId,
    }: {
      definitionId: string;
      versionId: string;
    }) => {
      const { data } = await axiosInstance.post<PublishImpactReport>(
        `/api/workflows/definitions/${definitionId}/versions/${versionId}/publish/preview`,
      );
      return data;
    },
  });
}

/** In-flight instances on ONE version (the endpoint answers 400 without `versionId`); `take` 1..1000. */
export function useListRunningInstances(
  definitionId: string,
  versionId: string | undefined,
  options?: {
    take?: number;
    /** Classify every row against this version (`impact` on each item). */
    targetVersionId?: string;
    enabled?: boolean;
    staleTime?: number;
    refetchOnWindowFocus?: boolean;
  },
) {
  const take = options?.take ?? 200;
  return useQuery({
    queryKey: workflowKeys.runningInstancesPage(
      definitionId,
      versionId,
      take,
      options?.targetVersionId,
    ),
    staleTime: options?.staleTime,
    refetchOnWindowFocus: options?.refetchOnWindowFocus,
    queryFn: async () => {
      const { data } = await axiosInstance.get<unknown>(
        `/api/workflows/definitions/${definitionId}/instances?versionId=${versionId}&take=${take}${
          options?.targetVersionId ? `&targetVersionId=${options.targetVersionId}` : ''
        }`,
      );
      return toInstancesPage(data, take);
    },
    enabled: !!definitionId && !!versionId && (options?.enabled ?? true),
  });
}

export function useMigrateInstances(definitionId: string, targetVersionId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: MigrateInstancesRequest) => {
      const { data } = await axiosInstance.post<MigrateInstancesResult>(
        `/api/workflows/definitions/${definitionId}/versions/${targetVersionId}/migrate`,
        payload,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: workflowKeys.runningInstances(definitionId),
      });
    },
  });
}

export function useDeleteDraftVersion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      definitionId,
      versionId,
    }: {
      definitionId: string;
      versionId: string;
    }) => {
      await axiosInstance.delete(
        `/api/workflows/definitions/${definitionId}/versions/${versionId}`,
      );
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: workflowKeys.versions(variables.definitionId),
      });
      queryClient.invalidateQueries({
        queryKey: workflowKeys.latestVersion(variables.definitionId),
      });
    },
  });
}
