import { apiClient } from './axios';

export async function getWorkspaceAnalyticsApi(workspaceId) {
  const res = await apiClient.get(`/workspaces/${workspaceId}/analytics`);
  return res.data.data.analytics;
}
