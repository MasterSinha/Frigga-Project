import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../api/queryKeys';
import { getWorkspaceAnalyticsApi } from '../../api/analytics.api';

export function useWorkspaceAnalyticsQuery(workspaceId) {
  return useQuery({
    queryKey: queryKeys.analytics.workspace(workspaceId),
    queryFn: () => getWorkspaceAnalyticsApi(workspaceId),
    enabled: Boolean(workspaceId),
  });
}
