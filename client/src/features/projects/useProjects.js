import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../api/queryKeys';
import {
  createProjectApi,
  deleteProjectApi,
  getProjectApi,
  listProjectsApi,
  updateProjectApi,
} from '../../api/project.api';

export function useProjectsQuery(workspaceId, params = {}) {
  return useQuery({
    queryKey: queryKeys.projects.list(workspaceId, params),
    queryFn: () => listProjectsApi(workspaceId, params),
    enabled: Boolean(workspaceId),
  });
}

export function useProjectDetailQuery(workspaceId, projectId) {
  return useQuery({
    queryKey: queryKeys.projects.detail(workspaceId, projectId),
    queryFn: () => getProjectApi(workspaceId, projectId),
    enabled: Boolean(workspaceId && projectId),
  });
}

export function useCreateProjectMutation(workspaceId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => createProjectApi(workspaceId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.projects.all(workspaceId),
      });
    },
  });
}

export function useUpdateProjectMutation(workspaceId, projectId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => updateProjectApi(workspaceId, projectId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.projects.all(workspaceId),
      });
      if (projectId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.projects.detail(workspaceId, projectId),
        });
      }
    },
  });
}

export function useDeleteProjectMutation(workspaceId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (projectId) => deleteProjectApi(workspaceId, projectId),
    onSuccess: (_data, projectId) => {
      queryClient.removeQueries({
        queryKey: queryKeys.projects.detail(workspaceId, projectId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.projects.all(workspaceId),
      });
    },
  });
}
