import { apiClient } from './axios';

export async function listNotificationsApi(params = {}) {
  const res = await apiClient.get('/notifications', { params });
  return {
    notifications: res.data.data.notifications,
    unreadCount: res.data.data.unreadCount ?? 0,
    meta: res.data.meta,
  };
}

export async function markNotificationReadApi(notificationId) {
  const res = await apiClient.patch(`/notifications/${notificationId}/read`);
  return res.data.data.notification;
}

export async function markAllNotificationsReadApi(workspaceId = null) {
  const res = await apiClient.patch(
    '/notifications/read-all',
    workspaceId ? { workspaceId } : {}
  );
  return res.data.data;
}
