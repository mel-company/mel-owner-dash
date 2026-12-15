import { useAuth } from '@/contexts/AuthContext';
import { hasFullAccess } from '@/lib/permissions';

/**
 * Owners and admins change partners, merchants, alerts and policies. A team
 * member given the partners page sees every tab but only looks (the backend
 * refuses their changes anyway).
 */
export const useCanManagePartners = () => hasFullAccess(useAuth().user?.role);
