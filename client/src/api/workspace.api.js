import { apiClient } from './axios';

export async function listWorkspacesApi() {
  const res = await apiClient.get('/workspaces');
  return res.data.data.workspaces;
}

export async function createWorkspaceApi(payload) {
  const res = await apiClient.post('/workspaces', payload);
  return res.data.data;
}

export async function getWorkspaceApi(workspaceId) {
  const res = await apiClient.get(`/workspaces/${workspaceId}`);
  return res.data.data.workspace;
}

export async function updateWorkspaceApi(workspaceId, payload) {
  const res = await apiClient.patch(`/workspaces/${workspaceId}`, payload);
  return res.data.data.workspace;
}

export async function deleteWorkspaceApi(workspaceId) {
  const res = await apiClient.delete(`/workspaces/${workspaceId}`);
  return res.data.data;
}

export async function listWorkspaceMembersApi(workspaceId, params = {}) {
  const res = await apiClient.get(`/workspaces/${workspaceId}/members`, {
    params,
  });
  return {
    members: res.data.data.members,
    meta: res.data.meta,
  };
}

export async function addWorkspaceMemberApi(workspaceId, payload) {
  const res = await apiClient.post(`/workspaces/${workspaceId}/members`, payload);
  return res.data.data.member;
}

export async function updateWorkspaceMemberRoleApi(
  workspaceId,
  memberId,
  role
) {
  const res = await apiClient.patch(
    `/workspaces/${workspaceId}/members/${memberId}`,
    { role }
  );
  return res.data.data.member;
}

export async function removeWorkspaceMemberApi(workspaceId, memberId) {
  const res = await apiClient.delete(
    `/workspaces/${workspaceId}/members/${memberId}`
  );
  return res.data.data;
}
