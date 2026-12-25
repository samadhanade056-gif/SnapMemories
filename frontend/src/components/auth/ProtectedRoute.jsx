import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth, getRoleHomePath } from '@/context/AuthContext';
import { Spinner } from '@/components/ui/Spinner';

/**
 * Guards routes requiring authentication and optional role membership.
 * Redirects unauthenticated visitors to /login (preserving intended location).
 * Redirects unauthorized roles to their own role dashboard.
 */
export function ProtectedRoute({ allowedRoles, children }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <Spinner fullScreen size="lg" label="Verifying your session…" />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return children || <Outlet />;
}

/**
 * Prevents signed-in users from seeing Login/Register pages again.
 */
export function PublicOnlyRoute({ children }) {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <Spinner fullScreen size="lg" label="Loading SnapMemories…" />;
  }

  if (isAuthenticated) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return children || <Outlet />;
}

export default ProtectedRoute;
