import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../api/queryKeys';
import { listAuditLogsApi } from '../../api/audit.api';

export function useAuditLogsQuery(workspaceId, params = {}, enabled = true) {
  return useQuery({
    queryKey: queryKeys.auditLogs.list(workspaceId, params),
    queryFn: () => listAuditLogsApi(workspaceId, params),
    enabled: Boolean(workspaceId && enabled),
  });
}
