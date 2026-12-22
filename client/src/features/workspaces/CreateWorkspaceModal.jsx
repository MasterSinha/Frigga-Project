import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Input, Modal, useToast } from '../../components/ui';
import { useWorkspace } from '../../hooks/useWorkspace';
import { useCreateWorkspaceMutation } from './useWorkspaces';
import { workspaceFormSchema } from './workspaceSchemas';

export function CreateWorkspaceModal({ open, onClose }) {
  const toast = useToast();
  const { selectWorkspace } = useWorkspace();
  const createMutation = useCreateWorkspaceMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(workspaceFormSchema),
    defaultValues: { name: '', description: '' },
  });

  useEffect(() => {
    if (open) {
      reset({ name: '', description: '' });
    }
  }, [open, reset]);

  const onSubmit = async (values) => {
    try {
      const result = await createMutation.mutateAsync(values);
      if (result?.workspace?._id) {
        selectWorkspace(result.workspace._id);
      }
      toast.success(`Workspace "${result.workspace.name}" created`);
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Failed to create workspace');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Workspace"
      description="Organize projects, team members, and permissions in an isolated workspace."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="Workspace name"
          placeholder="e.g. Frigga Cloud Labs"
          error={errors.name?.message}
          {...register('name')}
        />

        <div className="space-y-1.5 text-left">
          <label
            htmlFor="ws-description"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Description (optional)
          </label>
          <textarea
            id="ws-description"
            rows={3}
            placeholder="What is this workspace for?"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
            {...register('description')}
          />
          {errors.description?.message && (
            <p className="text-xs text-rose-500" role="alert">
              {errors.description.message}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={createMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            loading={createMutation.isPending}
            disabled={createMutation.isPending}
          >
            Create Workspace
          </Button>
        </div>
      </form>
    </Modal>
  );
}
