import { apiClient } from './axios';

export async function listAuditLogsApi(workspaceId, params = {}) {
  const res = await apiClient.get(`/workspaces/${workspaceId}/audit-logs`, {
    params,
  });
  return {
    logs: res.data.data.logs,
    meta: res.data.meta,
  };
}
