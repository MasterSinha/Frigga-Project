import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import {
  Badge,
  EmptyState,
  ErrorState,
  Skeleton,
} from '../../components/ui';
import { useWorkspace } from '../../hooks/useWorkspace';
import { useWorkspaceAnalyticsQuery } from './useAnalytics';

const STATUS_COLORS = ['#64748b', '#6366f1', '#f59e0b', '#10b981', '#71717a'];

function formatLabel(value) {
  return String(value || '')
    .replace('_', ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function AnalyticsPage() {
  const { activeWorkspace, activeWorkspaceId } = useWorkspace();
  const analyticsQuery = useWorkspaceAnalyticsQuery(activeWorkspaceId);

  if (analyticsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  if (analyticsQuery.isError) {
    return (
      <ErrorState
        title="Unable to load workspace analytics"
        message={analyticsQuery.error?.message || 'Failed to load analytics.'}
        onRetry={analyticsQuery.refetch}
      />
    );
  }

  const data = analyticsQuery.data;
  if (!data) return null;

  const summary = data.summary || {
    totalProjects: 0,
    activeProjects: 0,
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    overdueTasks: 0,
    completionRate: 0,
  };

  const statusData = (data.tasksByStatus || []).map((item) => ({
    name: formatLabel(item.status),
    count: item.count,
  }));

  const priorityData = (data.tasksByPriority || []).map((item) => ({
    name: formatLabel(item.priority),
    count: item.count,
  }));

  const projectStatusData = (data.projectStatusDistribution || [])
    .filter((item) => item.count > 0)
    .map((item) => ({
      name: formatLabel(item.status),
      value: item.count,
    }));

  const teamData = (data.teamProductivity || []).map((m) => ({
    name: m.name,
    Assigned: m.assignedTasks,
    Completed: m.completedTasks,
  }));

  const isEmptyWorkspace =
    summary.totalProjects === 0 && summary.totalTasks === 0;

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Workspace Analytics
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Aggregated project, task, and team productivity metrics for{' '}
            <span className="font-medium text-[var(--text-primary)]">
              {activeWorkspace?.name}
            </span>
            .
          </p>
        </div>

        <Badge variant="neutral">
          Unassigned tasks: {data.unassignedTasks ?? 0}
        </Badge>
      </div>

      {/* Summary Cards */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-7">
        {[
          { label: 'Total Projects', value: summary.totalProjects },
          { label: 'Active Projects', value: summary.activeProjects },
          { label: 'Total Tasks', value: summary.totalTasks },
          { label: 'Completed Tasks', value: summary.completedTasks },
          { label: 'Pending Tasks', value: summary.pendingTasks },
          { label: 'Overdue Tasks', value: summary.overdueTasks },
          { label: 'Completion Rate', value: `${summary.completionRate}%` },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
          >
            <p className="text-[11px] font-medium text-[var(--text-muted)]">
              {card.label}
            </p>
            <p className="mt-2 text-xl font-semibold text-[var(--text-primary)]">
              {card.value}
            </p>
          </div>
        ))}
      </section>

      {isEmptyWorkspace ? (
        <EmptyState
          icon={BarChart3}
          title="No analytics data yet"
          description="Create projects and tasks in this workspace to view status distributions, completion rates, and team productivity."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Tasks by Status */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h3 className="mb-4 text-sm font-semibold text-[var(--text-primary)]">
              Tasks by Status
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusData}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Tasks by Priority */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h3 className="mb-4 text-sm font-semibold text-[var(--text-primary)]">
              Tasks by Priority
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Project Status Distribution */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h3 className="mb-4 text-sm font-semibold text-[var(--text-primary)]">
              Project Status Distribution
            </h3>
            {projectStatusData.length === 0 ? (
              <EmptyState title="No projects yet" className="py-10" />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={projectStatusData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {projectStatusData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={STATUS_COLORS[idx % STATUS_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Team Productivity */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h3 className="mb-4 text-sm font-semibold text-[var(--text-primary)]">
              Team Productivity (Assigned vs Completed)
            </h3>
            {teamData.length === 0 ? (
              <EmptyState title="No team members yet" className="py-10" />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={teamData}>
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Assigned" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Completed" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Project Completion Progress */}
          <section className="lg:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h3 className="mb-4 text-sm font-semibold text-[var(--text-primary)]">
              Project Completion Rates
            </h3>
            {(data.projectCompletion || []).length === 0 ? (
              <EmptyState title="No projects yet" className="py-8" />
            ) : (
              <div className="space-y-3">
                {data.projectCompletion.map((proj) => (
                  <div
                    key={proj.projectId}
                    className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {proj.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {proj.completedTasks}/{proj.totalTasks} tasks completed
                      </p>
                    </div>
                    <div className="flex items-center gap-3 sm:w-64">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="h-full rounded-full bg-indigo-500 transition-all"
                          style={{ width: `${proj.completionRate}%` }}
                        />
                      </div>
                      <span className="w-12 text-right text-xs font-medium text-[var(--text-secondary)]">
                        {proj.completionRate}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
