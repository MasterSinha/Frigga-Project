import { useState } from 'react';
import {
  FolderKanban,
  Activity,
  CheckCircle2,
  AlertCircle,
  Plus,
  ArrowUpRight,
  Clock,
} from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
} from '../components/ui';
import { useWorkspace } from '../hooks/useWorkspace';
import { usePermissions } from '../hooks/usePermissions';
import { useProjectsQuery } from '../features/projects/useProjects';
import { useWorkspaceTasksQuery } from '../features/tasks/useTasks';
import { useAuditLogsQuery } from '../features/audit/useAuditLogs';
import { ProjectFormModal } from '../features/projects/ProjectFormModal';
import {
  PROJECT_PRIORITY_BADGE,
  PROJECT_STATUS_BADGE,
  formatShortDate,
} from '../features/projects/projectSchemas';

export function DashboardPage({
  workspaceName,
  userName,
  searchQuery = '',
  onNavigate,
  onSelectProject,
}) {
  const { activeWorkspaceId } = useWorkspace();
  const { canCreateProject, canViewAuditLogs } = usePermissions();
  const [createOpen, setCreateOpen] = useState(false);

  const auditLogsQuery = useAuditLogsQuery(
    activeWorkspaceId,
    { page: 1, limit: 5 },
    canViewAuditLogs
  );

  const recentProjectsQuery = useProjectsQuery(activeWorkspaceId, {
    page: 1,
    limit: 5,
    sortBy: 'updatedAt',
    sortOrder: 'desc',
    ...(searchQuery.trim() ? { search: searchQuery.trim() } : {}),
  });

  const activeProjectsQuery = useProjectsQuery(activeWorkspaceId, {
    page: 1,
    limit: 1,
    status: 'active',
  });

  const completedTasksQuery = useWorkspaceTasksQuery(activeWorkspaceId, {
    page: 1,
    limit: 1,
    status: 'done',
  });

  const overdueTasksQuery = useWorkspaceTasksQuery(activeWorkspaceId, {
    page: 1,
    limit: 1,
    overdue: 'true',
  });

  const totalProjects = recentProjectsQuery.data?.meta?.total ?? 0;
  const activeProjectsCount = activeProjectsQuery.data?.meta?.total ?? 0;
  const completedTasksCount = completedTasksQuery.data?.meta?.total ?? 0;
  const overdueTasksCount = overdueTasksQuery.data?.meta?.total ?? 0;
  const recentProjects = recentProjectsQuery.data?.projects || [];

  return (
    <div className="space-y-6 text-left">
      {/* Welcome section */}
      <section className="surface-card relative overflow-hidden flex flex-col gap-4 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-indigo-500/6 blur-2xl dark:bg-indigo-500/10"
        />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              Welcome back, {userName?.split(' ')[0] || 'there'}
            </h2>
            <Badge variant="accent">{workspaceName}</Badge>
          </div>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Track project momentum, upcoming deadlines, and recent team activity across your workspace.
          </p>
        </div>
        <div className="relative flex items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onNavigate?.('projects')}
          >
            View Projects
          </Button>
          {canCreateProject && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New Project
            </Button>
          )}
        </div>
      </section>

      {/* Summary cards */}
      <section
        aria-label="Workspace summary metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="surface-card-interactive rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Total Projects
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <FolderKanban className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              {recentProjectsQuery.isLoading ? '—' : totalProjects}
            </span>
            <Badge variant="accent">Live</Badge>
          </div>
        </div>

        <div className="surface-card-interactive rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Active Projects
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              {activeProjectsQuery.isLoading ? '—' : activeProjectsCount}
            </span>
            <Badge variant="info">In progress</Badge>
          </div>
        </div>

        {/* Live Task Summary Cards */}
        <div className="surface-card-interactive rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Completed Tasks
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              {completedTasksQuery.isLoading ? '—' : completedTasksCount}
            </span>
            <Badge variant="success">Done</Badge>
          </div>
        </div>

        <div className="surface-card-interactive rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Overdue Tasks
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              {overdueTasksQuery.isLoading ? '—' : overdueTasksCount}
            </span>
            <Badge variant={overdueTasksCount > 0 ? 'danger' : 'neutral'}>
              {overdueTasksCount > 0 ? 'Needs attention' : 'On track'}
            </Badge>
          </div>
        </div>
      </section>

      {/* Recent Projects & Task Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Recent Projects (Live API) */}
        <section className="lg:col-span-2 surface-card rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Recent Projects
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Latest initiatives and completion progress
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate?.('projects')}
            >
              All projects
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          {recentProjectsQuery.isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : recentProjectsQuery.isError ? (
            <div className="p-5">
              <ErrorState
                message={recentProjectsQuery.error?.message}
                onRetry={recentProjectsQuery.refetch}
              />
            </div>
          ) : recentProjects.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={FolderKanban}
                title="No projects yet"
                description="Create your first project in this workspace."
              />
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {recentProjects.map((project) => {
                const progress = project.stats?.completionPercentage ?? 0;
                return (
                  <button
                    key={project._id}
                    type="button"
                    onClick={() => onSelectProject?.(project._id)}
                    className="flex w-full flex-col gap-3 px-5 py-3.5 text-left sm:flex-row sm:items-center sm:justify-between hover:bg-[var(--bg-subtle)]/50 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {project.name}
                        </span>
                        <Badge
                          variant={PROJECT_STATUS_BADGE[project.status] || 'neutral'}
                        >
                          {project.status.replace('_', ' ')}
                        </Badge>
                        <Badge
                          variant={PROJECT_PRIORITY_BADGE[project.priority] || 'neutral'}
                        >
                          {project.priority}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
                        <span>Owner: {project.ownerId?.name || 'Unknown'}</span>
                        {project.dueDate && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              Due {formatShortDate(project.dueDate)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 sm:w-40 shrink-0">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="h-full rounded-full bg-indigo-500 transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <span className="w-9 text-right text-xs font-medium text-[var(--text-secondary)]">
                        {progress}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Task Activity (Live Audit Logs for Owner/Admin) */}
        <section className="surface-card rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Recent Activity
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Workspace audit events
              </p>
            </div>
            {canViewAuditLogs && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigate?.('activity')}
              >
                View all
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          {!canViewAuditLogs ? (
            <div className="p-5">
              <EmptyState
                icon={Activity}
                title="Admin & Owner only"
                description="Workspace audit activity is visible to workspace owners and admins."
              />
            </div>
          ) : auditLogsQuery.isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (auditLogsQuery.data?.logs || []).length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={Activity}
                title="No recent activity"
                description="Workspace events will appear here as your team collaborates."
              />
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {auditLogsQuery.data.logs.map((entry) => (
                <div key={entry._id} className="px-5 py-3 text-xs">
                  <p className="text-[var(--text-secondary)]">
                    <span className="font-medium text-[var(--text-primary)]">
                      {entry.actorId?.name || 'System'}
                    </span>{' '}
                    · <code>{entry.action}</code>
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {formatShortDate(entry.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <ProjectFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
}
