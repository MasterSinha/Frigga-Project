import { apiClient } from './axios';

export async function listCommentsApi(workspaceId, taskId, params = {}) {
  const res = await apiClient.get(
    `/workspaces/${workspaceId}/tasks/${taskId}/comments`,
    { params }
  );
  return {
    comments: res.data.data.comments,
    meta: res.data.meta,
  };
}

export async function createCommentApi(workspaceId, taskId, payload) {
  const res = await apiClient.post(
    `/workspaces/${workspaceId}/tasks/${taskId}/comments`,
    payload
  );
  return res.data.data.comment;
}

export async function updateCommentApi(workspaceId, taskId, commentId, payload) {
  const res = await apiClient.patch(
    `/workspaces/${workspaceId}/tasks/${taskId}/comments/${commentId}`,
    payload
  );
  return res.data.data.comment;
}

export async function deleteCommentApi(workspaceId, taskId, commentId) {
  const res = await apiClient.delete(
    `/workspaces/${workspaceId}/tasks/${taskId}/comments/${commentId}`
  );
  return res.data.data;
}
