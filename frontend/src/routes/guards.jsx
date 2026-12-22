import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { AccountLoadError, Splash } from "./screens.jsx";

export function ProtectedRoute({ children }) {
  const { token, account, loading, loadError, refreshAccount } = useAuth();
  const location = useLocation();

  if (loading) return <Splash />;

  if (!token) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/signin" state={{ from }} replace />;
  }

  if (!account) {
    return <AccountLoadError message={loadError} onRetry={refreshAccount} />;
  }

  return children;
}

export function GuestRoute({ children }) {
  const { token, account, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Splash />;

  if (token && account) {
    return <Navigate to={location.state?.from || "/dashboard"} replace />;
  }

  return children;
}

export function MyProfileRedirect() {
  const { account } = useAuth();

  if (!account?.username) return <Navigate to="/" replace />;

  return (
    <Navigate to={`/user/${encodeURIComponent(account.username)}`} replace />
  );
}
