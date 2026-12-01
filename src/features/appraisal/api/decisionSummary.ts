import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from '@shared/api/axiosInstance';
import { z } from 'zod';
import { schemas } from '@shared/schemas/v1';

// ==================== Types ====================

export type GetDecisionSummaryResponse = z.infer<typeof schemas.GetDecisionSummaryResponse>;
export type SaveDecisionSummaryRequest = z.infer<typeof schemas.SaveDecisionSummaryRequest>;
export type SaveDecisionSummaryResponse = z.infer<typeof schemas.SaveDecisionSummaryResponse>;
export type ApproachMatrixGroup = z.infer<typeof schemas.ApproachMatrixGroup>;
export type ApproachItem = z.infer<typeof schemas.ApproachItem>;
export type GovernmentPriceRow = z.infer<typeof schemas.GovernmentPriceRow>;

/**
 * Condo government appraisal price row, priced per Sq.M. (land rows are priced
 * per Sq.Wa — the two are separate lists with separate totals, never merged).
 *
 * Hand-typed here alongside `governmentPriceSurveyedArea` below until
 * `@shared/schemas/v1.ts` is regenerated to include it.
 */
export interface CondoGovernmentPriceRow {
  titleNumber: string | null;
  roomNumber: string | null;
  isMissingFromSurvey: boolean | null;
  usableArea: number | null;
  governmentPricePerSqm: number | null;
  governmentPrice: number | null;
}

/**
 * Block appraisal types.
 *
 * `isBlock`, `blockApproachMatrix`, and `blockModelPrices` are new fields on
 * `GetDecisionSummaryResponse` added for the block-appraisal valuation refactor.
 * Hand-typed here until v1.ts is regenerated from the updated OpenAPI spec.
 */
export interface BlockApproachMatrixRow {
  projectModelId: string;
  modelName: string | null;
  marketValue: number | null;
  costValue: number | null;
  incomeValue: number | null;
  residualValue: number | null;
  /** "Market" | "Cost" | "Income" | "Residual" | null */
  selectedApproach: string | null;
  modelTotalAppraisalPrice: number;
}

export interface BlockModelPriceRow {
  projectModelId: string;
  modelName: string | null;
  unitCount: number;
  totalAppraisalPrice: number;
  forceSellingPrice: number;
  buildingInsurance: number;
}

export interface ConstructionSummaryRow {
  label: string;
  constructionProgressPct: number;
  totalAppraisalValue: number;
  totalLandValue: number;
  totalBuildingValue: number;
  buildingValueConstructing: number;
}

export interface ConstructionBuildingRow {
  appraisalPropertyId: string;
  houseNumber: string | null;
  titleNumber: string | null;
  modelName: string | null;
  totalValue: number; // CI value at 100%
  previousValue: number;
  currentValue: number;
  previousProgressPct: number;
  currentProgressPct: number;
}

export interface ConstructionCompletedBuildingRow {
  appraisalPropertyId: string;
  houseNumber: string | null;
  titleNumber: string | null;
  modelName: string | null;
  appraisalValue: number;
}

export interface ConstructionSummary {
  village: string | null;
  rows: ConstructionSummaryRow[];
  buildings: ConstructionBuildingRow[];
  completedBuildings: ConstructionCompletedBuildingRow[];
}

/**
 * Augments the auto-generated `GetDecisionSummaryResponse` with block-appraisal
 * and construction-summary fields that v1.ts has not yet picked up.
 */
export type DecisionSummaryData = GetDecisionSummaryResponse & {
  isBlock: boolean;
  blockApproachMatrix: BlockApproachMatrixRow[] | null;
  blockModelPrices: BlockModelPriceRow[] | null;
  constructionSummary: ConstructionSummary | null;
  appraisalDate: string | null;
  /**
   * Percent (e.g. 70, not 0.7) used to derive `forceSellingPrice` — RESOLVED (override if set,
   * else the system-wide default). Always present, never null. Display only — do NOT bind a
   * form field to this; bind to `forceSellingRateOverride` instead.
   */
  forceSellingRate: number;
  /**
   * The raw per-appraisal override, or null when the appraisal has no override and is
   * inheriting `forceSellingRate` from the system-wide default. This is the field the
   * decision-summary form edits; POSTing null clears the override.
   */
  forceSellingRateOverride: number | null;
  /** Machinery insurance, computed live (typed ?? FMV); null when the appraisal has no machinery to insure. */
  machineryInsurance?: number | null;
  /** The stored (review) figure, as `buildingInsuranceReview` is for buildings. Not shown yet. */
  machineryInsuranceReview?: number | null;
  /** Non-missing land area the AVG Baht/Sq.Wa is computed over (govTotalArea includes missing). */
  governmentPriceSurveyedArea: number;
  /** Condo government appraisal prices (Sq.M.) — separate from the land list above. */
  condoGovernmentPrices: CondoGovernmentPriceRow[];
  condoGovernmentPriceTotalArea: number;
  /** Server-computed area-weighted average (totalPrice / totalArea) — do not recompute client-side. */
  condoGovernmentPriceAvgPerSqm: number;
};

/**
 * Workflow-scoped approval list types.
 *
 * The canonical shape lives in the backend's
 * `GetApprovalListEndpoint` projection. The auto-generated zod schemas in
 * `@shared/schemas/v1.ts` lag behind the new workflow-scoped endpoint, so we
 * hand-type the response here until the generator catches up.
 */
export interface ApprovalMember {
  username: string;
  /** Readable name; absent on a backend that predates it, then the username is shown. */
  displayName?: string | null;
  role: string;
  status: 'Voted' | 'Pending';
  vote: string | null;
  comments: string | null;
  votedAt: string | null;
  isCurrentUser: boolean;
}

export interface ApprovalCondition {
  conditionType: 'RoleRequired' | 'MinVotes';
  roleRequired: string | null;
  minVotesRequired: number | null;
  met: boolean;
}

export interface ApprovalMeetingRef {
  meetingId: string;
  title: string;
  scheduledAt: string | null;
  endedAt: string | null;
}

export interface GetApprovalListResponse {
  activityId: string;
  committeeName: string | null;
  committeeCode: string | null;
  tier: number | null;
  totalMembers: number;
  votesReceived: number;
  quorumMet: boolean;
  majorityMet: boolean;
  /** Authoritative, voting-mode-aware round status. Use this rather than re-deriving from
   *  quorumMet/majorityMet (which is not WaitForAll-aware). */
  status: 'Approved' | 'Returned' | 'Pending';
  members: ApprovalMember[];
  conditions: ApprovalCondition[];
  meetingRef: ApprovalMeetingRef | null;
}

// ==================== Query Keys ====================

export const decisionSummaryKeys = {
  detail: (appraisalId: string) => ['appraisal', appraisalId, 'decision-summary'] as const,
  approvalList: (workflowInstanceId: string, activityId: string) =>
    ['workflow', workflowInstanceId, 'activity', activityId, 'approval-list'] as const,
  approvalHistory: (appraisalId: string, activityId: string) =>
    ['appraisal', appraisalId, 'approval-history', activityId] as const,
  approvalTierCriterion: (workflowInstanceId: string) =>
    ['workflow', workflowInstanceId, 'approval-tier-criterion'] as const,
};

// ==================== Queries ====================

/**
 * Fetch decision summary data
 * GET /appraisals/{appraisalId}/decision-summary
 */
export const useGetDecisionSummary = (appraisalId: string | undefined) => {
  return useQuery({
    queryKey: decisionSummaryKeys.detail(appraisalId!),
    queryFn: async (): Promise<DecisionSummaryData> => {
      const { data } = await axios.get(`/appraisals/${appraisalId}/decision-summary`);
      return data;
    },
    enabled: !!appraisalId,
    staleTime: 0,
  });
};

// ==================== Mutations ====================

/**
 * Save decision summary
 * POST /appraisals/{appraisalId}/decision-summary
 */
export const useSaveDecisionSummary = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      appraisalId,
      body,
    }: {
      appraisalId: string;
      body: SaveDecisionSummaryRequest;
    }): Promise<SaveDecisionSummaryResponse> => {
      const { data } = await axios.post(`/appraisals/${appraisalId}/decision-summary`, body);
      return data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: decisionSummaryKeys.detail(variables.appraisalId),
      });
    },
  });
};

/**
 * Update the Force Selling Price rate override.
 * PUT /appraisals/{appraisalId}/decision-summary/force-sale-rate
 *
 * Dedicated single-writer endpoint — the whole-form `useSaveDecisionSummary` no longer
 * sends `forceSellingRateOverride`. Persisted on blur (see DecisionSummaryPage) so the
 * stored ForcedSaleValue that feeds reports/AS400 never drifts from what the screen shows.
 * `null` clears the override back to the system-wide default.
 */
export const useUpdateForceSaleRate = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      appraisalId,
      forceSellingRateOverride,
    }: {
      appraisalId: string;
      forceSellingRateOverride: number | null;
    }): Promise<void> => {
      await axios.put(`/appraisals/${appraisalId}/decision-summary/force-sale-rate`, {
        forceSellingRateOverride,
      });
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: decisionSummaryKeys.detail(variables.appraisalId),
      });
    },
  });
};

/**
 * A failure worth retrying: no HTTP response (network drop) or a 5xx. A 4xx — not a committee
 * member, no round yet — is an answer, not an outage, and won't change by asking again.
 */
export const isTransientError = (error: unknown): boolean => {
  if (error == null) return false;
  const status = (error as { response?: { status?: number } }).response?.status;
  return status == null || status >= 500;
};

/**
 * Get workflow-scoped approval list with polling.
 * GET /api/workflows/instances/{workflowInstanceId}/activities/{activityId}/approval-list
 *
 * Polls every 10s while the round is still pending (backend-authoritative status),
 * so peer votes surface without a manual refresh.
 *
 * `paused` stops all fetching (polling and refetch triggers) but keeps the query key, so the data
 * already loaded stays on screen: used once the viewer's own vote went through and the page only
 * waits behind the success card.
 */
export const useGetApprovalList = (
  workflowInstanceId: string | undefined,
  activityId: string | undefined,
  paused = false,
) => {
  return useQuery({
    queryKey: decisionSummaryKeys.approvalList(workflowInstanceId!, activityId!),
    queryFn: async (): Promise<GetApprovalListResponse> => {
      const { data } = await axios.get(
        `/api/workflows/instances/${workflowInstanceId}/activities/${activityId}/approval-list`,
      );
      return data;
    },
    enabled: !!workflowInstanceId && !!activityId && !paused,
    refetchInterval: query => {
      if (paused) return false;
      const data = query.state.data;
      if (!data) {
        // Keep trying after a transient failed first load so the tally recovers without a reload.
        return isTransientError(query.state.error) ? 10_000 : false;
      }
      // Stop polling once the round has resolved (Approved or Returned); keep polling while Pending.
      return data.status !== 'Pending' ? false : 10_000;
    },
  });
};

/** What the appraisal value alone would route to: tier 1 sub-committee, 2 committee, 3 meeting. */
export interface ApprovalTierCriterion {
  appraisalValue: number | null;
  criterionTier: 1 | 2 | 3;
  /** Which field the criterion reads: 'appraisalValue', 'facilityLimit' or another. Absent on an
   *  older API: the hint then says just "value". */
  valueField?: string;
}

/**
 * The approval tier the appraisal value maps to, which the verifier may only raise.
 * GET /api/workflows/instances/{workflowInstanceId}/approval-tier-criterion
 * `data` stays undefined while loading and on error: the picker then stays hidden and no tier is
 * sent, so the backend routes by value exactly as before.
 */
export const useGetApprovalTierCriterion = (
  workflowInstanceId: string | undefined,
  enabled: boolean,
) => {
  return useQuery({
    queryKey: decisionSummaryKeys.approvalTierCriterion(workflowInstanceId!),
    queryFn: async (): Promise<ApprovalTierCriterion> => {
      const { data } = await axios.get(
        `/api/workflows/instances/${workflowInstanceId}/approval-tier-criterion`,
      );
      return data;
    },
    enabled: enabled && !!workflowInstanceId,
    // Must be fresh at submit time: a verifier may revisit the page after the value changed.
    staleTime: 0,
    refetchOnMount: 'always',
    // A refetch while the confirm dialog is open could change the tier under the user's hands.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
};

/**
 * Fetch immutable approval vote history for a completed appraisal.
 * GET /api/appraisals/{appraisalId}/approval-history?activityId={activityId}
 *
 * Returns 404 when no votes exist (e.g. workflow cancelled before approval).
 * No polling — history never changes after the workflow ends.
 */
export const useGetApprovalHistory = (
  appraisalId: string | undefined,
  activityId: string | undefined,
) => {
  return useQuery({
    queryKey: decisionSummaryKeys.approvalHistory(appraisalId!, activityId!),
    queryFn: async (): Promise<GetApprovalListResponse> => {
      const { data } = await axios.get(`/api/appraisals/${appraisalId}/approval-history`, {
        params: { activityId },
      });
      return data;
    },
    enabled: !!appraisalId && !!activityId,
    // History is immutable and a 404 (no votes / cancelled appraisal) is an
    // expected outcome that hides the card — don't retry it.
    retry: false,
  });
};
