import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  ConfirmDialog,
  Input,
  useToast,
} from '../../components/ui';
import { useWorkspace } from '../../hooks/useWorkspace';
import { usePermissions } from '../../hooks/usePermissions';
import {
  useDeleteWorkspaceMutation,
  useUpdateWorkspaceMutation,
} from './useWorkspaces';
import { workspaceFormSchema } from './workspaceSchemas';

export function WorkspaceSettingsPage() {
  const toast = useToast();
  const { activeWorkspace, activeWorkspaceId } = useWorkspace();
  const { canManageWorkspace, canDeleteWorkspace, role } = usePermissions();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const updateMutation = useUpdateWorkspaceMutation(activeWorkspaceId);
  const deleteMutation = useDeleteWorkspaceMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(workspaceFormSchema),
    defaultValues: {
      name: activeWorkspace?.name || '',
      description: activeWorkspace?.description || '',
    },
  });

  useEffect(() => {
    if (activeWorkspace) {
      reset({
        name: activeWorkspace.name || '',
        description: activeWorkspace.description || '',
      });
    }
  }, [activeWorkspace, reset]);

  if (!activeWorkspace) return null;

  const onSave = async (values) => {
    try {
      await updateMutation.mutateAsync(values);
      toast.success('Workspace settings updated');
    } catch (err) {
      toast.error(err?.message || 'Failed to update workspace');
    }
  };

  const onConfirmDelete = async () => {
    try {
      await deleteMutation.mutateAsync(activeWorkspaceId);
      toast.success(`Workspace "${activeWorkspace.name}" deleted`);
      setDeleteOpen(false);
    } catch (err) {
      toast.error(err?.message || 'Failed to delete workspace');
    }
  };

  return (
    <div className="max-w-2xl space-y-6 text-left">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Workspace Settings
          </h2>
          <Badge variant="accent">{role}</Badge>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Slug: <code className="text-[11px]">{activeWorkspace.slug}</code> ·{' '}
          {activeWorkspace.memberCount ?? 1} member(s)
        </p>
      </div>

      {/* General Settings */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          General Information
        </h3>
        <form
          onSubmit={handleSubmit(onSave)}
          className="mt-4 space-y-4"
          noValidate
        >
          <Input
            label="Workspace name"
            disabled={!canManageWorkspace}
            error={errors.name?.message}
            {...register('name')}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="settings-ws-desc"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Description
            </label>
            <textarea
              id="settings-ws-desc"
              rows={3}
              disabled={!canManageWorkspace}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 disabled:opacity-50"
              {...register('description')}
            />
            {errors.description?.message && (
              <p className="text-xs text-rose-500" role="alert">
                {errors.description.message}
              </p>
            )}
          </div>

          {canManageWorkspace ? (
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                loading={updateMutation.isPending}
                disabled={!isDirty || updateMutation.isPending}
              >
                Save Changes
              </Button>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Only workspace owners and admins can edit workspace settings.
            </p>
          )}
        </form>
      </section>

      {/* Danger Zone (Owner only) */}
      {canDeleteWorkspace && (
        <section className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-rose-500">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <h3 className="text-sm font-semibold">Danger Zone</h3>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Permanently delete{' '}
                <span className="font-medium text-[var(--text-primary)]">
                  {activeWorkspace.name}
                </span>{' '}
                and all its projects, tasks, and memberships.
              </p>
            </div>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Workspace
            </Button>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={onConfirmDelete}
        title="Delete Workspace"
        description={`This will permanently delete "${activeWorkspace.name}" along with all projects and tasks inside it. This action cannot be undone.`}
        confirmLabel="Delete Workspace"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
