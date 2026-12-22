import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../api/queryKeys';
import {
  createCommentApi,
  deleteCommentApi,
  listCommentsApi,
  updateCommentApi,
} from '../../api/comment.api';

export function useTaskCommentsQuery(workspaceId, taskId) {
  return useQuery({
    queryKey: queryKeys.comments.list(workspaceId, taskId),
    queryFn: () => listCommentsApi(workspaceId, taskId, { limit: 100 }),
    enabled: Boolean(workspaceId && taskId),
  });
}

export function useCreateCommentMutation(workspaceId, taskId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => createCommentApi(workspaceId, taskId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.comments.list(workspaceId, taskId),
      });
    },
  });
}

export function useUpdateCommentMutation(workspaceId, taskId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ commentId, body }) =>
      updateCommentApi(workspaceId, taskId, commentId, { body }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.comments.list(workspaceId, taskId),
      });
    },
  });
}

export function useDeleteCommentMutation(workspaceId, taskId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (commentId) =>
      deleteCommentApi(workspaceId, taskId, commentId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.comments.list(workspaceId, taskId),
      });
    },
  });
}
