import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2, Layers } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export function AuthLoadingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
        <Layers className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
        <span>Verifying session...</span>
      </div>
    </div>
  );
}

export function ProtectedRoute({ children }) {
  const { isInitializing, isAuthenticated } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children || <Outlet />;
}
