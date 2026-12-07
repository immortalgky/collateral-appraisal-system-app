import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from '@shared/api/axiosInstance';
import { downloadBlob, uploadForm } from '@shared/api/blobTransfer';
import { parseFileName } from '@/shared/utils/contentDisposition';
import { saveBlob } from '@/shared/utils/saveBlob';
import type {
  BlockBook,
  ExcelApplyResult,
  ExcelPreview,
  UnitHistoryEntry,
  UnitPayload,
} from '../types';
import { EMPTY_VALUES } from '../utils/units';

// ─── Query Key Factory ────────────────────────────────────────────────────────

export const blockUnitMaintenanceKeys = {
  all: ['block-unit-maintenance'] as const,
  book: (appraisalNumber: string) =>
    [...blockUnitMaintenanceKeys.all, 'book', appraisalNumber] as const,
  history: (appraisalId: string, projectUnitId: string) =>
    [...blockUnitMaintenanceKeys.all, 'history', appraisalId, projectUnitId] as const,
};

const base = (appraisalId: string) => `/block-unit-maintenance/appraisals/${appraisalId}`;

// ─── GET /appraisals/by-number/{appraisalNumber} ──────────────────────────────

const fetchBook = async (appraisalNumber: string): Promise<BlockBook> => {
  const { data } = await axios.get<BlockBook>(
    `/block-unit-maintenance/appraisals/by-number/${encodeURIComponent(appraisalNumber)}`,
  );
  // Tolerate a missing override object / key: null means "use the book" either way.
  return {
    ...data,
    units: data.units.map(u => ({
      ...u,
      book: { ...EMPTY_VALUES, ...u.book },
      override: { ...EMPTY_VALUES, ...u.override },
    })),
  };
};

export const useGetBook = (appraisalNumber: string | undefined) =>
  useQuery({
    queryKey: blockUnitMaintenanceKeys.book(appraisalNumber ?? ''),
    queryFn: () => fetchBook(appraisalNumber!),
    enabled: !!appraisalNumber,
    // The lookup seeds this entry: do not refetch it the moment the detail page mounts.
    // Writes still invalidate it.
    staleTime: 30_000,
  });

/** Search page: look the number up, and seed the cache so the detail page opens without a second call. */
export const useLookupBook = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fetchBook,
    onSuccess: (book, appraisalNumber) =>
      queryClient.setQueryData(blockUnitMaintenanceKeys.book(appraisalNumber), book),
  });
};

// ─── Writes ───────────────────────────────────────────────────────────────────

/** Sold counts and effective values both change, so every cached book is stale after a write. */
const useRefreshBooks = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: blockUnitMaintenanceKeys.all });
};

/** PUT /appraisals/{id}/units: full replace of each listed unit's override + sale. */
export const useSaveUnits = () => {
  const refresh = useRefreshBooks();
  return useMutation({
    mutationFn: async ({ appraisalId, units }: { appraisalId: string; units: UnitPayload[] }) => {
      await axios.put(`${base(appraisalId)}/units`, { units });
    },
    // onSettled: a write the server committed but the client saw fail must not leave stale rows.
    onSettled: refresh,
  });
};

/** DELETE /appraisals/{id}/units/{unitId}/override */
export const useClearOverride = () => {
  const refresh = useRefreshBooks();
  return useMutation({
    mutationFn: async ({
      appraisalId,
      projectUnitId,
    }: {
      appraisalId: string;
      projectUnitId: string;
    }) => {
      await axios.delete(`${base(appraisalId)}/units/${projectUnitId}/override`);
    },
    onSettled: refresh,
  });
};

// ─── Excel ────────────────────────────────────────────────────────────────────

/** GET /appraisals/{id}/excel: the template, with current effective values. */
export const useDownloadTemplate = () =>
  useMutation({
    mutationFn: async ({
      appraisalId,
      appraisalNumber,
    }: {
      appraisalId: string;
      appraisalNumber: string;
    }) => {
      const response = await downloadBlob(`${base(appraisalId)}/excel`);
      const disposition = response.headers['content-disposition'] as string | undefined;
      saveBlob(response.data, parseFileName(disposition) ?? `block-units-${appraisalNumber}.xlsx`);
    },
  });

const postFile = async <T>(url: string, file: File): Promise<T> => {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await uploadForm<T>(url, formData, { label: file.name });
  return data;
};

/** POST /appraisals/{id}/excel/preview: dry run, writes nothing. */
export const usePreviewExcel = () =>
  useMutation({
    mutationFn: ({ appraisalId, file }: { appraisalId: string; file: File }) =>
      postFile<ExcelPreview>(`${base(appraisalId)}/excel/preview`, file),
  });

/** POST /appraisals/{id}/excel: the server parses the file again and applies it. */
export const useApplyExcel = () => {
  const refresh = useRefreshBooks();
  return useMutation({
    mutationFn: ({ appraisalId, file }: { appraisalId: string; file: File }) =>
      postFile<ExcelApplyResult>(`${base(appraisalId)}/excel`, file),
    onSettled: refresh,
  });
};

// ─── History ──────────────────────────────────────────────────────────────────

/** GET /appraisals/{id}/units/{unitId}/history */
export const useGetUnitHistory = (appraisalId: string, projectUnitId: string) =>
  useQuery({
    queryKey: blockUnitMaintenanceKeys.history(appraisalId, projectUnitId),
    queryFn: async (): Promise<UnitHistoryEntry[]> => {
      const { data } = await axios.get<UnitHistoryEntry[]>(
        `${base(appraisalId)}/units/${projectUnitId}/history`,
      );
      return data;
    },
    // A history that was open before a save must not be shown stale.
    staleTime: 0,
  });
