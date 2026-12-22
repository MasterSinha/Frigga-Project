import { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  Drawer,
  ErrorState,
  Select,
  Skeleton,
  useToast,
} from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useWorkspace } from '../../hooks/useWorkspace';
import { usePermissions } from '../../hooks/usePermissions';
import {
  useDeleteTaskMutation,
  useTaskDetailQuery,
  useUpdateTaskMutation,
} from './useTasks';
import { TaskFormModal } from './TaskFormModal';
import { CommentThread } from './CommentThread';
import { TASK_STATUS_OPTIONS } from './taskSchemas';
import { formatShortDate } from '../projects/projectSchemas';

const PRIORITY_BADGE = {
  urgent: 'danger',
  high: 'warning',
  medium: 'neutral',
  low: 'neutral',
};

export function TaskDetailDrawer({
  taskId,
  projectOwnerId = null,
  onClose,
}) {
  const toast = useToast();
  const { user } = useAuth();
  const { activeWorkspaceId } = useWorkspace();
  const { isOwner, isAdmin, isMember } = usePermissions();

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const detailQuery = useTaskDetailQuery(activeWorkspaceId, taskId);
  const task = detailQuery.data;
  const projectId = task?.projectId?._id || task?.projectId || null;

  const updateMutation = useUpdateTaskMutation(activeWorkspaceId, projectId);
  const deleteMutation = useDeleteTaskMutation(activeWorkspaceId, projectId);

  const resolvedProjectOwnerId =
    task?.projectId?.ownerId || projectOwnerId || null;
  const isCreator = task?.createdBy?._id === user?._id;
  const isAssignee = task?.assignedTo?._id === user?._id;
  const isProjectOwner = resolvedProjectOwnerId === user?._id;

  const canEditTask =
    isOwner ||
    isAdmin ||
    (isMember && (isCreator || isAssignee || isProjectOwner));
  const canDeleteTask =
    isOwner || isAdmin || (isMember && (isCreator || isProjectOwner));

  const handleStatusChange = async (nextStatus) => {
    if (!task || nextStatus === task.status) return;
    try {
      await updateMutation.mutateAsync({
        taskId: task._id,
        payload: { status: nextStatus },
      });
      toast.success('Task status updated');
    } catch (err) {
      toast.error(err?.message || 'Failed to update status');
    }
  };

  const handleConfirmDelete = async () => {
    if (!task) return;
    try {
      await deleteMutation.mutateAsync(task._id);
      toast.success(`Task "${task.title}" deleted`);
      setDeleteOpen(false);
      onClose?.();
    } catch (err) {
      toast.error(err?.message || 'Failed to delete task');
    }
  };

  return (
    <>
      <Drawer
        open={Boolean(taskId)}
        onClose={onClose}
        title={task?.title || 'Task Details'}
        subtitle={task?.projectId?.name ? `Project: ${task.projectId.name}` : undefined}
      >
        {detailQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : detailQuery.isError ? (
          <ErrorState
            message={detailQuery.error?.message || 'Failed to load task'}
            onRetry={detailQuery.refetch}
          />
        ) : task ? (
          <div className="space-y-6 text-left">
            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant={PRIORITY_BADGE[task.priority] || 'neutral'}>
                  {task.priority} priority
                </Badge>
                {task.completedAt && (
                  <Badge variant="success">
                    <CheckCircle2 className="h-3 w-3" />
                    Completed {formatShortDate(task.completedAt)}
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-2">
                {canEditTask && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setEditOpen(true)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                )}
                {canDeleteTask && (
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

            {/* Quick Status Transition */}
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <Select
                label="Workflow Status"
                value={task.status}
                disabled={!canEditTask || updateMutation.isPending}
                onChange={(e) => handleStatusChange(e.target.value)}
                options={TASK_STATUS_OPTIONS}
              />
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Description
              </h3>
              <p className="whitespace-pre-wrap text-sm text-[var(--text-secondary)]">
                {task.description || 'No description provided.'}
              </p>
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 sm:grid-cols-2">
              <div className="flex items-center gap-2.5">
                <Avatar name={task.assignedTo?.name} size="sm" />
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">Assignee</p>
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    {task.assignedTo?.name || 'Unassigned'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <Avatar name={task.createdBy?.name} size="sm" />
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">Created by</p>
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    {task.createdBy?.name || 'Unknown'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[var(--text-muted)]" />
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">Start Date</p>
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    {formatShortDate(task.startDate)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--text-muted)]" />
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">Due Date</p>
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    {formatShortDate(task.dueDate)}
                  </p>
                </div>
              </div>
            </div>

            {/* Labels */}
            {Array.isArray(task.labels) && task.labels.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Labels
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {task.labels.map((label) => (
                    <Badge key={label} variant="info">
                      <Tag className="h-3 w-3" />
                      {label}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Task Comments & @Mentions */}
            <CommentThread key={task._id} taskId={task._id} />
          </div>
        ) : null}
      </Drawer>

      {task && (
        <>
          <TaskFormModal
            open={editOpen}
            onClose={() => setEditOpen(false)}
            projectId={projectId}
            task={task}
          />
          <ConfirmDialog
            open={deleteOpen}
            onClose={() => setDeleteOpen(false)}
            onConfirm={handleConfirmDelete}
            title="Delete Task"
            description={`Are you sure you want to delete "${task.title}"?`}
            confirmLabel="Delete Task"
            loading={deleteMutation.isPending}
          />
        </>
      )}
    </>
  );
}
