import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useAuth } from '../hooks/useAuth';
import {
  useWorkspaceDetailQuery,
  useWorkspacesQuery,
} from '../features/workspaces/useWorkspaces';

export const WorkspaceContext = createContext(null);

function getPreferenceKey(userId) {
  return userId ? `nexus-active-workspace:${userId}` : null;
}

export function WorkspaceProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const prefKey = getPreferenceKey(user?._id);

  const [selectedId, setSelectedId] = useState(() => {
    if (!prefKey) return null;
    try {
      return localStorage.getItem(prefKey);
    } catch {
      return null;
    }
  });

  const workspacesQuery = useWorkspacesQuery(isAuthenticated);
  const workspaces = useMemo(
    () => workspacesQuery.data || [],
    [workspacesQuery.data]
  );

  // Resolve active workspace strictly from server-returned list
  const activeWorkspace = useMemo(() => {
    if (workspaces.length === 0) return null;
    if (selectedId) {
      const matched = workspaces.find((ws) => ws._id === selectedId);
      if (matched) return matched;
    }
    return workspaces[0];
  }, [workspaces, selectedId]);

  const activeWorkspaceId = activeWorkspace?._id || null;

  // Sync UI preference when resolved workspace changes or persisted workspace was deleted/revoked
  useEffect(() => {
    if (!prefKey) return;
    try {
      if (activeWorkspaceId) {
        localStorage.setItem(prefKey, activeWorkspaceId);
      } else if (!workspacesQuery.isLoading) {
        localStorage.removeItem(prefKey);
      }
    } catch {
      // ignore storage errors
    }
  }, [prefKey, activeWorkspaceId, workspacesQuery.isLoading]);

  const detailQuery = useWorkspaceDetailQuery(activeWorkspaceId);

  const selectWorkspace = useCallback(
    (workspaceId) => {
      setSelectedId(workspaceId);
      if (prefKey && workspaceId) {
        try {
          localStorage.setItem(prefKey, workspaceId);
        } catch {
          // ignore
        }
      }
    },
    [prefKey]
  );

  const resolvedWorkspace = detailQuery.data || activeWorkspace;
  const currentRole = resolvedWorkspace?.role || null;

  const value = useMemo(
    () => ({
      workspaces,
      activeWorkspace: resolvedWorkspace,
      activeWorkspaceId,
      currentRole,
      isLoading: workspacesQuery.isLoading,
      isError: workspacesQuery.isError,
      error: workspacesQuery.error,
      refetchWorkspaces: workspacesQuery.refetch,
      detailError: detailQuery.error,
      selectWorkspace,
    }),
    [
      workspaces,
      resolvedWorkspace,
      activeWorkspaceId,
      currentRole,
      workspacesQuery.isLoading,
      workspacesQuery.isError,
      workspacesQuery.error,
      workspacesQuery.refetch,
      detailQuery.error,
      selectWorkspace,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}
