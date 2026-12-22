import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { Button, Input, Modal, Select, useToast } from '../../components/ui';
import { useWorkspace } from '../../hooks/useWorkspace';
import { useWorkspaceMembersQuery } from '../workspaces/useWorkspaces';
import { useCreateTaskMutation, useUpdateTaskMutation } from './useTasks';
import {
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  taskFormSchema,
} from './taskSchemas';

function toDateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function TaskFormModal({
  open,
  onClose,
  projectId,
  task = null,
  defaultStatus = 'todo',
}) {
  const isEditing = Boolean(task);
  const toast = useToast();
  const { activeWorkspaceId } = useWorkspace();
  const [serverError, setServerError] = useState('');

  const membersQuery = useWorkspaceMembersQuery(activeWorkspaceId, {
    limit: 100,
  });
  const members = membersQuery.data?.members || [];

  const createMutation = useCreateTaskMutation(activeWorkspaceId, projectId);
  const updateMutation = useUpdateTaskMutation(
    activeWorkspaceId,
    task?.projectId?._id || task?.projectId || projectId
  );
  const isPending = createMutation.isPending || updateMutation.isPending;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(taskFormSchema),
    defaultValues: {
      title: '',
      description: '',
      status: defaultStatus,
      priority: 'medium',
      assignedTo: '',
      startDate: '',
      dueDate: '',
      labelsText: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (task) {
      reset({
        title: task.title || '',
        description: task.description || '',
        status: task.status || 'todo',
        priority: task.priority || 'medium',
        assignedTo: task.assignedTo?._id || task.assignedTo || '',
        startDate: toDateInput(task.startDate),
        dueDate: toDateInput(task.dueDate),
        labelsText: Array.isArray(task.labels) ? task.labels.join(', ') : '',
      });
    } else {
      reset({
        title: '',
        description: '',
        status: defaultStatus,
        priority: 'medium',
        assignedTo: '',
        startDate: '',
        dueDate: '',
        labelsText: '',
      });
    }
  }, [open, task, defaultStatus, reset]);

  const onSubmit = async (values) => {
    setServerError('');
    const labels = values.labelsText
      ? values.labelsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20)
      : [];

    const payload = {
      title: values.title,
      description: values.description || '',
      status: values.status,
      priority: values.priority,
      assignedTo: values.assignedTo || null,
      startDate: values.startDate || null,
      dueDate: values.dueDate || null,
      labels,
    };

    try {
      if (isEditing) {
        await updateMutation.mutateAsync({ taskId: task._id, payload });
        toast.success('Task updated');
      } else {
        await createMutation.mutateAsync(payload);
        toast.success('Task created');
      }
      onClose();
    } catch (err) {
      setServerError(err?.message || 'Unable to save task');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Task' : 'Create Task'}
      description={
        isEditing
          ? 'Update task details, assignee, and schedule.'
          : 'Add a new task to this project.'
      }
    >
      {serverError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-left text-xs text-rose-500"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="Task title"
          placeholder="e.g. Implement JWT verification"
          error={errors.title?.message}
          {...register('title')}
        />

        <div className="space-y-1.5 text-left">
          <label
            htmlFor="task-description"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Description
          </label>
          <textarea
            id="task-description"
            rows={3}
            placeholder="Acceptance criteria, context, or technical notes..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
            {...register('description')}
          />
          {errors.description?.message && (
            <p className="text-xs text-rose-500" role="alert">
              {errors.description.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Status"
            options={TASK_STATUS_OPTIONS}
            error={errors.status?.message}
            {...register('status')}
          />
          <Select
            label="Priority"
            options={TASK_PRIORITY_OPTIONS}
            error={errors.priority?.message}
            {...register('priority')}
          />
        </div>

        <Select
          label="Assignee"
          options={[
            { value: '', label: 'Unassigned' },
            ...members.map((m) => ({
              value: m.user?._id,
              label: `${m.user?.name} (${m.role})`,
            })),
          ]}
          {...register('assignedTo')}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Start date"
            type="date"
            error={errors.startDate?.message}
            {...register('startDate')}
          />
          <Input
            label="Due date"
            type="date"
            error={errors.dueDate?.message}
            {...register('dueDate')}
          />
        </div>

        <Input
          label="Labels (comma-separated)"
          placeholder="e.g. backend, security"
          {...register('labelsText')}
        />

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            loading={isPending}
            disabled={isPending}
          >
            {isEditing ? 'Save Changes' : 'Create Task'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
