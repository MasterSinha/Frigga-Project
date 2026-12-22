import { useWorkspace } from './useWorkspace';

export function usePermissions() {
  const { currentRole } = useWorkspace();

  const isOwner = currentRole === 'owner';
  const isAdmin = currentRole === 'admin';
  const isMember = currentRole === 'member';
  const isViewer = currentRole === 'viewer';

  return {
    role: currentRole,
    isOwner,
    isAdmin,
    isMember,
    isViewer,
    canManageWorkspace: isOwner || isAdmin,
    canDeleteWorkspace: isOwner,
    canManageMembers: isOwner || isAdmin,
    canTransferOwnership: isOwner,
    canCreateProject: isOwner || isAdmin || isMember,
    canDeleteProject: isOwner || isAdmin,
    canCreateTask: isOwner || isAdmin || isMember,
    canViewAuditLogs: isOwner || isAdmin,
  };
}
