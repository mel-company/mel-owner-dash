import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { firstPath, type PageKey } from '@/lib/permissions';
import { LoadingState } from '@/components/dashboard';

interface ProtectedRouteProps {
  children: React.ReactNode;
  /** The page's permission; left out, any signed-in member may open it. */
  page?: PageKey;
}

const ProtectedRoute = ({ children, page }: ProtectedRouteProps) => {
  const { user, can, permissionsReady } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (page && !permissionsReady) return <LoadingState />;

  if (page && !can(page)) {
    const fallback = firstPath(can);
    // Never bounce to the page that refused us.
    return fallback === window.location.pathname ? null : <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
