import { useQuery } from '@tanstack/react-query';
import axios from '@shared/api/axiosInstance';

export const API_VERSION_QUERY_KEY = ['api-version'] as const;

/**
 * The running API build: GET /version -> { version, releaseId }. releaseId is `<label>+<sha>`.
 * Cosmetic, so it never retries, never redirects to login and is read once per session.
 */
export const useApiVersion = () =>
  useQuery({
    queryKey: API_VERSION_QUERY_KEY,
    queryFn: async () => {
      const { data } = await axios.get<{ version: string; releaseId: string }>('/version', {
        skipAuthRedirect: true,
      });
      return data.releaseId;
    },
    staleTime: Infinity,
    retry: false,
  });
