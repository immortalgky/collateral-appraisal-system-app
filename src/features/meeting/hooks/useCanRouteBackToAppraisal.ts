import { useAuthStore } from '@features/auth/store';
import { hasRoleOrPermission } from '@/shared/utils/accessControl';

/** Who may send a tier-3 case back to the appraisal team (the queue / a New meeting's agenda). */
const ROUTE_BACK_ROLES = ['IntAdmin', 'Admin'] as const;

export const useCanRouteBackToAppraisal = (): boolean =>
  useAuthStore(s => hasRoleOrPermission(s.user, ROUTE_BACK_ROLES));
