import { useQueries } from '@tanstack/react-query';
import axios from '@shared/api/axiosInstance';
import {
  propertyGroupKeys,
  useGetPropertyGroups,
  type GetPropertyGroupByIdResponse,
} from '../api/propertyGroup';

/**
 * The property type of every property of an appraisal. The groups list carries no types, so each
 * group's detail is read (the property pages' own query key, so the cache is shared with them).
 * `ready` is false until every group has loaded, and stays false if one failed: callers fall back
 * to showing everything rather than hiding a figure on a guess.
 */
export function useAppraisalPropertyTypes(appraisalId: string | undefined) {
  const groups = useGetPropertyGroups(appraisalId);
  const groupIds = groups.data?.groups.map(g => g.id) ?? [];
  const details = useQueries({
    queries: groupIds.map(groupId => ({
      queryKey: propertyGroupKeys.detail(appraisalId ?? '', groupId),
      queryFn: async (): Promise<GetPropertyGroupByIdResponse> => {
        const { data } = await axios.get(`/appraisals/${appraisalId}/property-groups/${groupId}`);
        return data;
      },
      enabled: !!appraisalId,
    })),
  });

  const ready = groups.isSuccess && details.every(q => q.isSuccess);
  const types = details.flatMap(q => q.data?.properties.map(p => p.propertyType) ?? []);
  return { ready, types };
}
