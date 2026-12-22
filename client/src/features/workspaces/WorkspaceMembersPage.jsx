import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Search,
  UserPlus,
  Trash2,
  Shield,
  Users,
  Crown,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  Skeleton,
  useToast,
} from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useWorkspace } from '../../hooks/useWorkspace';
import { usePermissions } from '../../hooks/usePermissions';
import { useDebounce } from '../../hooks/useDebounce';
import {
  useAddWorkspaceMemberMutation,
  useRemoveMemberMutation,
  useUpdateMemberRoleMutation,
  useWorkspaceMembersQuery,
} from './useWorkspaces';
import { addMemberFormSchema } from './workspaceSchemas';

const ROLE_BADGE = {
  owner: 'accent',
  admin: 'info',
  member: 'neutral',
  viewer: 'warning',
};

export function WorkspaceMembersPage() {
  const toast = useToast();
  const { user } = useAuth();
  const { activeWorkspace, activeWorkspaceId } = useWorkspace();
  const { isOwner, canManageMembers } = usePermissions();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [addOpen, setAddOpen] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState(null);
  const [transferTarget, setTransferTarget] = useState(null);

  const membersQuery = useWorkspaceMembersQuery(activeWorkspaceId, {
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(roleFilter ? { role: roleFilter } : {}),
  });

  const addMutation = useAddWorkspaceMemberMutation(activeWorkspaceId);
  const updateRoleMutation = useUpdateMemberRoleMutation(activeWorkspaceId);
  const removeMutation = useRemoveMemberMutation(activeWorkspaceId);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(addMemberFormSchema),
    defaultValues: { email: '', role: 'member' },
  });

  const handleAddMember = async (values) => {
    try {
      await addMutation.mutateAsync(values);
      toast.success(`Added ${values.email} to ${activeWorkspace?.name}`);
      reset({ email: '', role: 'member' });
      setAddOpen(false);
    } catch (err) {
      toast.error(err?.message || 'Failed to add member');
    }
  };

  const handleRoleChange = async (member, newRole) => {
    if (newRole === member.role) return;
    if (newRole === 'owner') {
      setTransferTarget(member);
      return;
    }

    try {
      await updateRoleMutation.mutateAsync({
        memberId: member.id,
        role: newRole,
      });
      toast.success(`Updated ${member.user?.name}'s role to ${newRole}`);
    } catch (err) {
      toast.error(err?.message || 'Failed to update member role');
    }
  };

  const handleConfirmTransfer = async () => {
    if (!transferTarget) return;
    try {
      await updateRoleMutation.mutateAsync({
        memberId: transferTarget.id,
        role: 'owner',
      });
      toast.success(
        `Ownership transferred to ${transferTarget.user?.name}`
      );
      setTransferTarget(null);
    } catch (err) {
      toast.error(err?.message || 'Failed to transfer ownership');
    }
  };

  const handleConfirmRemove = async () => {
    if (!memberToRemove) return;
    try {
      await removeMutation.mutateAsync(memberToRemove.id);
      toast.success(`Removed ${memberToRemove.user?.name} from workspace`);
      setMemberToRemove(null);
    } catch (err) {
      toast.error(err?.message || 'Failed to remove member');
    }
  };

  if (!activeWorkspaceId) {
    return null;
  }

  const members = membersQuery.data?.members || [];
  const ownerCount = members.filter((m) => m.role === 'owner').length;

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Team Members
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Manage workspace membership and role-based access control for{' '}
            <span className="font-medium text-[var(--text-primary)]">
              {activeWorkspace?.name}
            </span>
            .
          </p>
        </div>

        {canManageMembers && (
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <UserPlus className="h-4 w-4" />
            Add Member
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex-1 sm:max-w-xs">
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            aria-label="Search members"
            leftIcon={<Search className="h-3.5 w-3.5" />}
          />
        </div>
        <div className="w-full sm:w-44">
          <Select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            options={[
              { value: '', label: 'All roles' },
              { value: 'owner', label: 'Owner' },
              { value: 'admin', label: 'Admin' },
              { value: 'member', label: 'Member' },
              { value: 'viewer', label: 'Viewer' },
            ]}
          />
        </div>
      </div>

      {/* Member list */}
      {membersQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : membersQuery.isError ? (
        <ErrorState
          message={membersQuery.error?.message || 'Unable to load members'}
          onRetry={membersQuery.refetch}
        />
      ) : members.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No members found"
          description="Try adjusting your search or role filter."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
          {members.map((member) => {
            const isSelf = member.user?._id === user?._id;
            const isLastOwner = member.role === 'owner' && ownerCount <= 1;
            const canEditThisMember =
              canManageMembers &&
              !(member.role === 'owner' && !isOwner) &&
              !isLastOwner;
            const canRemoveThisMember =
              (isSelf && !isLastOwner) ||
              (canManageMembers &&
                !isLastOwner &&
                !(member.role === 'owner' && !isOwner));

            const roleOptions = [
              ...(isOwner ? [{ value: 'owner', label: 'Owner' }] : []),
              { value: 'admin', label: 'Admin' },
              { value: 'member', label: 'Member' },
              { value: 'viewer', label: 'Viewer' },
            ];

            return (
              <div
                key={member.id}
                className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={member.user?.name} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {member.user?.name}
                      </span>
                      {isSelf && <Badge variant="neutral">You</Badge>}
                      <Badge variant={ROLE_BADGE[member.role] || 'neutral'}>
                        {member.role === 'owner' && (
                          <Crown className="h-3 w-3" aria-hidden="true" />
                        )}
                        {member.role}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] truncate">
                      {member.user?.email}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canEditThisMember ? (
                    <div className="w-32">
                      <Select
                        aria-label={`Role for ${member.user?.name}`}
                        value={member.role}
                        onChange={(e) =>
                          handleRoleChange(member, e.target.value)
                        }
                        disabled={updateRoleMutation.isPending}
                        options={roleOptions}
                      />
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 text-xs text-[var(--text-muted)]">
                      <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                      {isLastOwner ? 'Protected Owner' : member.role}
                    </span>
                  )}

                  {canRemoveThisMember && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={
                        isSelf
                          ? 'Leave workspace'
                          : `Remove ${member.user?.name}`
                      }
                      onClick={() => setMemberToRemove(member)}
                      className="text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Member Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Workspace Member"
        description="Invite a registered OrbitFlow user by their email address."
      >
        <form
          onSubmit={handleSubmit(handleAddMember)}
          className="space-y-4"
          noValidate
        >
          <Input
            label="User email"
            type="email"
            placeholder="colleague@company.com"
            error={errors.email?.message}
            {...register('email')}
          />

          <Select
            label="Workspace role"
            options={[
              { value: 'admin', label: 'Admin — Manage workspace & projects' },
              { value: 'member', label: 'Member — Create & update tasks' },
              { value: 'viewer', label: 'Viewer — Read-only access' },
            ]}
            error={errors.role?.message}
            {...register('role')}
          />

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setAddOpen(false)}
              disabled={addMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={addMutation.isPending}
              disabled={addMutation.isPending}
            >
              Add Member
            </Button>
          </div>
        </form>
      </Modal>

      {/* Ownership Transfer Confirmation */}
      <ConfirmDialog
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        onConfirm={handleConfirmTransfer}
        title="Transfer Workspace Ownership"
        description={`Are you sure you want to transfer ownership of "${activeWorkspace?.name}" to ${transferTarget?.user?.name}? Your role will change to Admin.`}
        confirmLabel="Transfer Ownership"
        variant="primary"
        loading={updateRoleMutation.isPending}
      />

      {/* Remove Member Confirmation */}
      <ConfirmDialog
        open={Boolean(memberToRemove)}
        onClose={() => setMemberToRemove(null)}
        onConfirm={handleConfirmRemove}
        title={
          memberToRemove?.user?._id === user?._id
            ? 'Leave Workspace'
            : 'Remove Member'
        }
        description={
          memberToRemove?.user?._id === user?._id
            ? `Are you sure you want to leave "${activeWorkspace?.name}"?`
            : `Remove ${memberToRemove?.user?.name} from "${activeWorkspace?.name}"? Their assigned tasks will be unassigned.`
        }
        confirmLabel={
          memberToRemove?.user?._id === user?._id ? 'Leave' : 'Remove'
        }
        loading={removeMutation.isPending}
      />
    </div>
  );
}
