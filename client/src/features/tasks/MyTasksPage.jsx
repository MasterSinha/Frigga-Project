import { useState } from 'react';
import {
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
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
import { useAuth } from '../../hooks/useAuth';
import { useWorkspace } from '../../hooks/useWorkspace';
import { useDebounce } from '../../hooks/useDebounce';
import { useWorkspaceTasksQuery } from './useTasks';
import { TASK_PRIORITY_OPTIONS, TASK_STATUS_OPTIONS } from './taskSchemas';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import { formatShortDate } from '../projects/projectSchemas';

const STATUS_BADGE = {
  backlog: 'neutral',
  todo: 'info',
  in_progress: 'accent',
  review: 'warning',
  done: 'success',
};

const PRIORITY_BADGE = {
  urgent: 'danger',
  high: 'warning',
  medium: 'neutral',
  low: 'neutral',
};

export function MyTasksPage() {
  const { user } = useAuth();
  const { activeWorkspace, activeWorkspaceId } = useWorkspace();

  const [scope, setScope] = useState('mine');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const tasksQuery = useWorkspaceTasksQuery(activeWorkspaceId, {
    page,
    limit: 15,
    sortBy: 'dueDate',
    sortOrder: 'asc',
    ...(scope === 'mine' && user?._id ? { assignedTo: user._id } : {}),
    ...(scope === 'overdue' ? { overdue: 'true' } : {}),
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(status ? { status } : {}),
    ...(priority ? { priority } : {}),
  });

  const tasks = tasksQuery.data?.tasks || [];
  const meta = tasksQuery.data?.meta || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Tasks
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Track assigned work and deadlines across{' '}
            <span className="font-medium text-[var(--text-primary)]">
              {activeWorkspace?.name}
            </span>
            .
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          {[
            { id: 'mine', label: 'Assigned to me' },
            { id: 'all', label: 'All workspace' },
            { id: 'overdue', label: 'Overdue' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setScope(tab.id);
                setPage(1);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                scope === tab.id
                  ? 'bg-[var(--accent-soft)] text-indigo-500'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search tasks..."
          aria-label="Search workspace tasks"
          leftIcon={<Search className="h-3.5 w-3.5" />}
        />

        <Select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={[{ value: '', label: 'All statuses' }, ...TASK_STATUS_OPTIONS]}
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
            ...TASK_PRIORITY_OPTIONS,
          ]}
        />
      </div>

      {tasksQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : tasksQuery.isError ? (
        <ErrorState
          title="Unable to load tasks"
          message={tasksQuery.error?.message || 'Failed to load tasks.'}
          onRetry={tasksQuery.refetch}
        />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks found"
          description="No tasks match your current filters in this workspace."
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
            {tasks.map((task) => (
              <button
                key={task._id}
                type="button"
                onClick={() => setSelectedTaskId(task._id)}
                className="flex w-full flex-col gap-2 px-5 py-3.5 text-left sm:flex-row sm:items-center sm:justify-between hover:bg-[var(--bg-subtle)]/50 transition-colors cursor-pointer"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {task.title}
                    </span>
                    <Badge variant={STATUS_BADGE[task.status] || 'neutral'}>
                      {task.status.replace('_', ' ')}
                    </Badge>
                    <Badge variant={PRIORITY_BADGE[task.priority] || 'neutral'}>
                      {task.priority}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    Project: {task.projectId?.name || 'Unknown'}
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <Avatar name={task.assignedTo?.name} size="xs" />
                    <span className="text-xs text-[var(--text-secondary)]">
                      {task.assignedTo?.name || 'Unassigned'}
                    </span>
                  </div>
                  {task.dueDate && (
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatShortDate(task.dueDate)}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>

          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-[var(--text-muted)]">
                Page {meta.page} of {meta.totalPages} ({meta.total} tasks)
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

      <TaskDetailDrawer
        taskId={selectedTaskId}
        onClose={() => setSelectedTaskId(null)}
      />
    </div>
  );
}
