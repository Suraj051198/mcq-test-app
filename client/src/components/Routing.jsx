import { Navigate, useLocation } from 'react-router';
import { homePath, useAuth } from '../context/AuthContext';

/** Logged-in users only; optionally a specific role. (UI convenience: the API enforces the same rules.) */
export function RequireAuth({ role, children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (role && user.role !== role) return <Navigate to={homePath(user)} replace />;
  return children;
}

/** Login / signup: already logged in -> go home. */
export function GuestOnly({ children }) {
  const { user } = useAuth();
  return user ? <Navigate to={homePath(user)} replace /> : children;
}

export function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={user ? homePath(user) : '/login'} replace />;
}
