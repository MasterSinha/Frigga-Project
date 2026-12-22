import { lazy, Suspense, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ErrorState, Skeleton } from './components/ui';
import { DashboardPage } from './pages/DashboardPage';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { GuestRoute } from './routes/GuestRoute';
import { useAuth } from './hooks/useAuth';
import { useWorkspace } from './hooks/useWorkspace';
import { usePermissions } from './hooks/usePermissions';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { CreateWorkspaceModal } from './features/workspaces/CreateWorkspaceModal';
import { WorkspaceEmptyState } from './features/workspaces/WorkspaceEmptyState';

// Route-level code splitting for secondary and heavy feature modules
const LoginPage = lazy(() =>
  import('./features/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./features/auth/RegisterPage').then((m) => ({
    default: m.RegisterPage,
  }))
);
const ProjectsPage = lazy(() =>
  import('./features/projects/ProjectsPage').then((m) => ({
    default: m.ProjectsPage,
  }))
);
const ProjectDetailsPage = lazy(() =>
  import('./features/projects/ProjectDetailsPage').then((m) => ({
    default: m.ProjectDetailsPage,
  }))
);
const MyTasksPage = lazy(() =>
  import('./features/tasks/MyTasksPage').then((m) => ({
    default: m.MyTasksPage,
  }))
);
const TaskDetailDrawer = lazy(() =>
  import('./features/tasks/TaskDetailDrawer').then((m) => ({
    default: m.TaskDetailDrawer,
  }))
);
const WorkspaceMembersPage = lazy(() =>
  import('./features/workspaces/WorkspaceMembersPage').then((m) => ({
    default: m.WorkspaceMembersPage,
  }))
);
const AnalyticsPage = lazy(() =>
  import('./features/analytics/AnalyticsPage').then((m) => ({
    default: m.AnalyticsPage,
  }))
);
const AuditActivityPage = lazy(() =>
  import('./features/audit/AuditActivityPage').then((m) => ({
    default: m.AuditActivityPage,
  }))
);
const SettingsPage = lazy(() =>
  import('./features/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  }))
);

function PageFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-24 w-full" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  );
}

function AuthenticatedShell() {
  const { user, logout } = useAuth();
  const { canViewAuditLogs } = usePermissions();
  const {
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    isLoading,
    isError,
    error,
    refetchWorkspaces,
    selectWorkspace,
  } = useWorkspace();

  const [activeNav, setActiveNav] = useState('overview');
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [notifiedTaskId, setNotifiedTaskId] = useState(null);
  const [searchValue, setSearchValue] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const handleSelectWorkspace = (workspaceId) => {
    setSelectedProjectId(null);
    setNotifiedTaskId(null);
    selectWorkspace(workspaceId);
  };

  const handleNavigateToEntity = (notification) => {
    if (notification.entityType === 'project' && notification.entityId) {
      setSelectedProjectId(notification.entityId);
      setActiveNav('projects');
    } else if (notification.entityType === 'task' && notification.entityId) {
      setNotifiedTaskId(notification.entityId);
    } else {
      setActiveNav('overview');
    }
  };

  const handleSelectNav = (navId) => {
    setActiveNav(navId);
    if (navId !== 'projects') {
      setSelectedProjectId(null);
    }
  };

  const handleOpenProject = (projectId) => {
    setSelectedProjectId(projectId);
    setActiveNav('projects');
  };

  const renderMainContent = () => {
    if (isLoading) {
      return <PageFallback />;
    }

    if (isError) {
      return (
        <ErrorState
          title="Unable to load workspaces"
          message={error?.message || 'Could not retrieve your workspaces.'}
          onRetry={refetchWorkspaces}
        />
      );
    }

    if (!activeWorkspace) {
      return <WorkspaceEmptyState onCreateClick={() => setCreateOpen(true)} />;
    }

    if (activeNav === 'overview') {
      return (
        <DashboardPage
          workspaceName={activeWorkspace.name}
          userName={user?.name}
          searchQuery={searchValue}
          onNavigate={handleSelectNav}
          onSelectProject={handleOpenProject}
        />
      );
    }

    return (
      <Suspense fallback={<PageFallback />}>
        {activeNav === 'projects' ? (
          selectedProjectId ? (
            <ProjectDetailsPage
              projectId={selectedProjectId}
              onBack={() => setSelectedProjectId(null)}
            />
          ) : (
            <ProjectsPage onSelectProject={handleOpenProject} />
          )
        ) : activeNav === 'team' ? (
          <WorkspaceMembersPage />
        ) : activeNav === 'analytics' ? (
          <AnalyticsPage />
        ) : activeNav === 'activity' ? (
          <AuditActivityPage />
        ) : activeNav === 'settings' ? (
          <SettingsPage />
        ) : (
          <MyTasksPage />
        )}
      </Suspense>
    );
  };

  return (
    <>
      <AppShell
        activeNav={activeNav}
        onSelectNav={handleSelectNav}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        onSelectWorkspace={handleSelectWorkspace}
        onCreateWorkspace={() => setCreateOpen(true)}
        canViewAuditLogs={canViewAuditLogs}
        user={user}
        onNavigateToEntity={handleNavigateToEntity}
        onLogout={logout}
        searchValue={searchValue}
        onSearchChange={setSearchValue}
      >
        {renderMainContent()}
      </AppShell>

      <CreateWorkspaceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />

      {notifiedTaskId && (
        <Suspense fallback={null}>
          <TaskDetailDrawer
            taskId={notifiedTaskId}
            onClose={() => setNotifiedTaskId(null)}
          />
        </Suspense>
      )}
    </>
  );
}

export function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route
            path="/"
            element={
              <WorkspaceProvider>
                <AuthenticatedShell />
              </WorkspaceProvider>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export default App;
