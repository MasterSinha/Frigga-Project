import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../api/queryKeys';
import {
  addWorkspaceMemberApi,
  createWorkspaceApi,
  deleteWorkspaceApi,
  getWorkspaceApi,
  listWorkspaceMembersApi,
  listWorkspacesApi,
  removeWorkspaceMemberApi,
  updateWorkspaceApi,
  updateWorkspaceMemberRoleApi,
} from '../../api/workspace.api';

export function useWorkspacesQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.workspaces.all,
    queryFn: listWorkspacesApi,
    enabled,
  });
}

export function useWorkspaceDetailQuery(workspaceId) {
  return useQuery({
    queryKey: queryKeys.workspaces.detail(workspaceId),
    queryFn: () => getWorkspaceApi(workspaceId),
    enabled: Boolean(workspaceId),
  });
}

export function useWorkspaceMembersQuery(workspaceId, params = {}) {
  return useQuery({
    queryKey: queryKeys.workspaces.members(workspaceId, params),
    queryFn: () => listWorkspaceMembersApi(workspaceId, params),
    enabled: Boolean(workspaceId),
  });
}

export function useCreateWorkspaceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createWorkspaceApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all });
    },
  });
}

export function useUpdateWorkspaceMutation(workspaceId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => updateWorkspaceApi(workspaceId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.workspaces.detail(workspaceId),
      });
    },
  });
}

export function useDeleteWorkspaceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (workspaceId) => deleteWorkspaceApi(workspaceId),
    onSuccess: (_data, workspaceId) => {
      queryClient.removeQueries({
        queryKey: queryKeys.workspaces.detail(workspaceId),
      });
      queryClient.removeQueries({
        queryKey: ['workspaces', 'members', workspaceId],
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all });
    },
  });
}

export function useAddWorkspaceMemberMutation(workspaceId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => addWorkspaceMemberApi(workspaceId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['workspaces', 'members', workspaceId],
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.workspaces.detail(workspaceId),
      });
    },
  });
}

export function useUpdateMemberRoleMutation(workspaceId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ memberId, role }) =>
      updateWorkspaceMemberRoleApi(workspaceId, memberId, role),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['workspaces', 'members', workspaceId],
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.workspaces.detail(workspaceId),
      });
    },
  });
}

export function useRemoveMemberMutation(workspaceId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId) => removeWorkspaceMemberApi(workspaceId, memberId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['workspaces', 'members', workspaceId],
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.workspaces.detail(workspaceId),
      });
    },
  });
}
