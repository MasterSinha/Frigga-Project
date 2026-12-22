import { apiClient } from './axios';

export async function listProjectTasksApi(workspaceId, projectId, params = {}) {
  const res = await apiClient.get(
    `/workspaces/${workspaceId}/projects/${projectId}/tasks`,
    { params }
  );
  return {
    tasks: res.data.data.tasks,
    columns: res.data.data.columns || null,
    meta: res.data.meta,
  };
}

export async function listWorkspaceTasksApi(workspaceId, params = {}) {
  const res = await apiClient.get(`/workspaces/${workspaceId}/tasks`, {
    params,
  });
  return {
    tasks: res.data.data.tasks,
    columns: res.data.data.columns || null,
    meta: res.data.meta,
  };
}

export async function createTaskApi(workspaceId, projectId, payload) {
  const res = await apiClient.post(
    `/workspaces/${workspaceId}/projects/${projectId}/tasks`,
    payload
  );
  return res.data.data.task;
}

export async function getTaskApi(workspaceId, taskId) {
  const res = await apiClient.get(`/workspaces/${workspaceId}/tasks/${taskId}`);
  return res.data.data.task;
}

export async function updateTaskApi(workspaceId, taskId, payload) {
  const res = await apiClient.patch(
    `/workspaces/${workspaceId}/tasks/${taskId}`,
    payload
  );
  return res.data.data.task;
}

export async function reorderTaskApi(workspaceId, projectId, payload) {
  const res = await apiClient.patch(
    `/workspaces/${workspaceId}/projects/${projectId}/tasks/reorder`,
    payload
  );
  return res.data.data.task;
}

export async function deleteTaskApi(workspaceId, taskId) {
  const res = await apiClient.delete(`/workspaces/${workspaceId}/tasks/${taskId}`);
  return res.data.data;
}
