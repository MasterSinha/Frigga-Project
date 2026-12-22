import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { Button, Input, Modal, Select, useToast } from '../../components/ui';
import { useWorkspace } from '../../hooks/useWorkspace';
import {
  useCreateProjectMutation,
  useUpdateProjectMutation,
} from './useProjects';
import {
  PROJECT_PRIORITY_OPTIONS,
  PROJECT_STATUS_OPTIONS,
  projectFormSchema,
} from './projectSchemas';

function toDateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function ProjectFormModal({ open, onClose, project = null }) {
  const isEditing = Boolean(project);
  const toast = useToast();
  const { activeWorkspaceId } = useWorkspace();
  const [serverError, setServerError] = useState('');

  const createMutation = useCreateProjectMutation(activeWorkspaceId);
  const updateMutation = useUpdateProjectMutation(
    activeWorkspaceId,
    project?._id
  );
  const isPending = createMutation.isPending || updateMutation.isPending;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(projectFormSchema),
    defaultValues: {
      name: '',
      description: '',
      status: 'active',
      priority: 'medium',
      startDate: '',
      dueDate: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (project) {
      reset({
        name: project.name || '',
        description: project.description || '',
        status: project.status || 'active',
        priority: project.priority || 'medium',
        startDate: toDateInput(project.startDate),
        dueDate: toDateInput(project.dueDate),
      });
    } else {
      reset({
        name: '',
        description: '',
        status: 'active',
        priority: 'medium',
        startDate: '',
        dueDate: '',
      });
    }
  }, [open, project, reset]);

  const onSubmit = async (values) => {
    setServerError('');
    const payload = {
      name: values.name,
      description: values.description || '',
      status: values.status,
      priority: values.priority,
      startDate: values.startDate || null,
      dueDate: values.dueDate || null,
    };

    try {
      if (isEditing) {
        await updateMutation.mutateAsync(payload);
        toast.success(`Project "${values.name}" updated`);
      } else {
        await createMutation.mutateAsync(payload);
        toast.success(`Project "${values.name}" created`);
      }
      onClose();
    } catch (err) {
      setServerError(err?.message || 'Unable to save project');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Project' : 'Create Project'}
      description={
        isEditing
          ? 'Update project details, schedule, and priority.'
          : 'Launch a new project inside your current workspace.'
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
          label="Project name"
          placeholder="e.g. Nexus Core API"
          error={errors.name?.message}
          {...register('name')}
        />

        <div className="space-y-1.5 text-left">
          <label
            htmlFor="project-description"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Description
          </label>
          <textarea
            id="project-description"
            rows={3}
            placeholder="Goals, deliverables, and key milestones..."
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
            options={PROJECT_STATUS_OPTIONS}
            error={errors.status?.message}
            {...register('status')}
          />
          <Select
            label="Priority"
            options={PROJECT_PRIORITY_OPTIONS}
            error={errors.priority?.message}
            {...register('priority')}
          />
        </div>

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
            {isEditing ? 'Save Changes' : 'Create Project'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
