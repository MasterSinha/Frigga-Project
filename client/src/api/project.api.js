import { apiClient } from './axios';

export async function listProjectsApi(workspaceId, params = {}) {
  const res = await apiClient.get(`/workspaces/${workspaceId}/projects`, {
    params,
  });
  return {
    projects: res.data.data.projects,
    meta: res.data.meta,
  };
}

export async function createProjectApi(workspaceId, payload) {
  const res = await apiClient.post(
    `/workspaces/${workspaceId}/projects`,
    payload
  );
  return res.data.data.project;
}

export async function getProjectApi(workspaceId, projectId) {
  const res = await apiClient.get(
    `/workspaces/${workspaceId}/projects/${projectId}`
  );
  return res.data.data.project;
}

export async function updateProjectApi(workspaceId, projectId, payload) {
  const res = await apiClient.patch(
    `/workspaces/${workspaceId}/projects/${projectId}`,
    payload
  );
  return res.data.data.project;
}

export async function deleteProjectApi(workspaceId, projectId) {
  const res = await apiClient.delete(
    `/workspaces/${workspaceId}/projects/${projectId}`
  );
  return res.data.data;
}
