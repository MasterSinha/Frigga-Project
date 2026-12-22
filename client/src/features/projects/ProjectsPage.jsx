import { useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Plus,
  Search,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
} from '../../components/ui';
import { useWorkspace } from '../../hooks/useWorkspace';
import { usePermissions } from '../../hooks/usePermissions';
import { useDebounce } from '../../hooks/useDebounce';
import { useProjectsQuery } from './useProjects';
import { ProjectFormModal } from './ProjectFormModal';
import {
  PROJECT_PRIORITY_BADGE,
  PROJECT_PRIORITY_OPTIONS,
  PROJECT_STATUS_BADGE,
  PROJECT_STATUS_OPTIONS,
  formatShortDate,
} from './projectSchemas';

export function ProjectsPage({ onSelectProject }) {
  const { activeWorkspace, activeWorkspaceId } = useWorkspace();
  const { canCreateProject } = usePermissions();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [sortOption, setSortOption] = useState('createdAt:desc');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  const debouncedSearch = useDebounce(search, 300);
  const [sortBy, sortOrder] = sortOption.split(':');

  const queryParams = {
    page,
    limit: 9,
    sortBy,
    sortOrder,
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(status ? { status } : {}),
    ...(priority ? { priority } : {}),
  };

  const projectsQuery = useProjectsQuery(activeWorkspaceId, queryParams);
  const projects = projectsQuery.data?.projects || [];
  const meta = projectsQuery.data?.meta || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Projects
          </h2>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Manage initiatives, milestones, and progress in{' '}
            <span className="font-medium text-[var(--text-primary)]">
              {activeWorkspace?.name}
            </span>
            .
          </p>
        </div>

        {canCreateProject && (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        )}
      </div>

      {/* Search, Filters & Sorting */}
      <div className="surface-card rounded-2xl p-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search projects..."
          aria-label="Search projects"
          leftIcon={<Search className="h-3.5 w-3.5" />}
        />

        <Select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All statuses' },
            ...PROJECT_STATUS_OPTIONS,
          ]}
        />

        <Select
          aria-label="Filter by priority"
          value={priority}
          onChange={(e) => {
            setPriority(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All priorities' },
            ...PROJECT_PRIORITY_OPTIONS,
          ]}
        />

        <Select
          aria-label="Sort projects"
          value={sortOption}
          onChange={(e) => {
            setSortOption(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'createdAt:desc', label: 'Newest first' },
            { value: 'dueDate:asc', label: 'Due date (earliest)' },
            { value: 'priority:desc', label: 'Priority (highest)' },
            { value: 'name:asc', label: 'Name (A–Z)' },
          ]}
        />
      </div>

      {/* Content */}
      {projectsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : projectsQuery.isError ? (
        <ErrorState
          title="Unable to load projects"
          message={projectsQuery.error?.message || 'Failed to fetch projects.'}
          onRetry={projectsQuery.refetch}
        />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects found"
          description={
            search || status || priority
              ? 'No projects match your current filters.'
              : 'Create your first project to start organizing tasks.'
          }
          action={
            canCreateProject && !search && !status && !priority ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                Create Project
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => {
              const progress = project.stats?.completionPercentage ?? 0;
              const totalTasks = project.stats?.totalTasks ?? 0;
              const completedTasks = project.stats?.completedTasks ?? 0;

              return (
                <button
                  key={project._id}
                  type="button"
                  onClick={() => onSelectProject?.(project._id)}
                  className="surface-card-interactive group flex flex-col justify-between rounded-2xl p-5 text-left cursor-pointer"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)] group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
                        {project.name}
                      </h3>
                      <Badge
                        variant={PROJECT_PRIORITY_BADGE[project.priority] || 'neutral'}
                      >
                        {project.priority}
                      </Badge>
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--text-secondary)] line-clamp-2 min-h-[2.25rem]">
                      {project.description || 'No description provided.'}
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={PROJECT_STATUS_BADGE[project.status] || 'neutral'}
                      >
                        {project.status.replace('_', ' ')}
                      </Badge>
                      {project.dueDate && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                          <Calendar className="h-3 w-3" />
                          Due {formatShortDate(project.dueDate)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 space-y-3 border-t border-[var(--border-subtle)] pt-3.5">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span>
                          {completedTasks}/{totalTasks} tasks completed
                        </span>
                        <span className="font-semibold tabular-nums text-[var(--text-secondary)]">
                          {progress}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-indigo-600 transition-all duration-300"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar name={project.ownerId?.name} size="xs" />
                        <span className="text-xs font-medium text-[var(--text-secondary)] truncate">
                          {project.ownerId?.name || 'Unassigned'}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-indigo-600 opacity-0 transition-opacity group-hover:opacity-100 dark:text-indigo-400">
                        Open →
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Pagination */}
          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
              <p className="text-xs text-[var(--text-muted)]">
                Page {meta.page} of {meta.totalPages} ({meta.total} projects)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <ProjectFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
}
