import { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  ErrorState,
  Skeleton,
  useToast,
} from '../../components/ui';
import { KanbanBoard } from '../tasks/KanbanBoard';
import { useAuth } from '../../hooks/useAuth';
import { useWorkspace } from '../../hooks/useWorkspace';
import { usePermissions } from '../../hooks/usePermissions';
import {
  useDeleteProjectMutation,
  useProjectDetailQuery,
} from './useProjects';
import { ProjectFormModal } from './ProjectFormModal';
import {
  PROJECT_PRIORITY_BADGE,
  PROJECT_STATUS_BADGE,
  formatShortDate,
} from './projectSchemas';

export function ProjectDetailsPage({ projectId, onBack }) {
  const toast = useToast();
  const { user } = useAuth();
  const { activeWorkspaceId } = useWorkspace();
  const { isOwner, isAdmin, isMember, canDeleteProject } = usePermissions();

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const detailQuery = useProjectDetailQuery(activeWorkspaceId, projectId);
  const deleteMutation = useDeleteProjectMutation(activeWorkspaceId);

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (detailQuery.isError) {
    return (
      <div className="space-y-4 text-left">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Back to Projects
        </Button>
        <ErrorState
          title="Unable to load project"
          message={detailQuery.error?.message || 'Project could not be loaded.'}
          onRetry={detailQuery.refetch}
        />
      </div>
    );
  }

  const project = detailQuery.data;
  if (!project) return null;

  const isProjectOwnerOrCreator =
    project.ownerId?._id === user?._id || project.createdBy?._id === user?._id;
  const canEditProject =
    isOwner || isAdmin || (isMember && isProjectOwnerOrCreator);

  const stats = project.stats || {
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    completionPercentage: 0,
  };

  const handleConfirmDelete = async () => {
    try {
      await deleteMutation.mutateAsync(project._id);
      toast.success(`Project "${project.name}" deleted`);
      setDeleteOpen(false);
      onBack?.();
    } catch (err) {
      toast.error(err?.message || 'Failed to delete project');
    }
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="ghost" size="sm" onClick={onBack} className="self-start">
          <ArrowLeft className="h-4 w-4" />
          Back to Projects
        </Button>

        <div className="flex items-center gap-2">
          {canEditProject && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Project
            </Button>
          )}
          {canDeleteProject && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          )}
        </div>
      </div>

      {/* Project Header Card */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold text-[var(--text-primary)]">
            {project.name}
          </h2>
          <Badge variant={PROJECT_STATUS_BADGE[project.status] || 'neutral'}>
            {project.status.replace('_', ' ')}
          </Badge>
          <Badge variant={PROJECT_PRIORITY_BADGE[project.priority] || 'neutral'}>
            {project.priority}
          </Badge>
        </div>

        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          {project.description || 'No description provided for this project.'}
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-3">
          <div className="flex items-center gap-2.5">
            <Avatar name={project.ownerId?.name} size="sm" />
            <div>
              <p className="text-[11px] text-[var(--text-muted)]">Project Owner</p>
              <p className="text-xs font-medium text-[var(--text-primary)]">
                {project.ownerId?.name || 'Unknown'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[var(--text-muted)]" />
            <div>
              <p className="text-[11px] text-[var(--text-muted)]">Start Date</p>
              <p className="text-xs font-medium text-[var(--text-primary)]">
                {formatShortDate(project.startDate)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--text-muted)]" />
            <div>
              <p className="text-[11px] text-[var(--text-muted)]">Due Date</p>
              <p className="text-xs font-medium text-[var(--text-primary)]">
                {formatShortDate(project.dueDate)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Task Statistics Summary */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Tasks</p>
          <p className="mt-2 text-2xl font-semibold text-[var(--text-primary)]">
            {stats.totalTasks}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Completed</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-500">
            {stats.completedTasks}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Pending</p>
          <p className="mt-2 text-2xl font-semibold text-amber-500">
            {stats.pendingTasks}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[var(--text-muted)]">Completion Rate</p>
            <CheckCircle2 className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[var(--text-primary)]">
            {stats.completionPercentage}%
          </p>
        </div>
      </section>

      {/* Interactive Kanban Board */}
      <KanbanBoard project={project} />

      <ProjectFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        project={project}
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Project"
        description={`Delete "${project.name}" and all tasks inside it? This action cannot be undone.`}
        confirmLabel="Delete Project"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
