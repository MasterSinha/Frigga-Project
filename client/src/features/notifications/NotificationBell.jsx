import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
  useToast,
} from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useWorkspace } from '../../hooks/useWorkspace';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from './useNotifications';

const TYPE_LABEL = {
  task_assigned: 'Assigned',
  task_status_changed: 'Status',
  comment_added: 'Comment',
  mention: 'Mention',
  workspace_invite: 'Invite',
  project_updated: 'Project',
};

function formatTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function NotificationBell({ onNavigateToEntity }) {
  const toast = useToast();
  const { isAuthenticated } = useAuth();
  const { activeWorkspaceId } = useWorkspace();

  const [open, setOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const containerRef = useRef(null);

  const queryParams = {
    page: 1,
    limit: 15,
    ...(unreadOnly ? { unreadOnly: 'true' } : {}),
    ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
  };

  const notificationsQuery = useNotificationsQuery(queryParams, isAuthenticated);
  const markOneMutation = useMarkNotificationReadMutation();
  const markAllMutation = useMarkAllNotificationsReadMutation();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const notifications = notificationsQuery.data?.notifications || [];
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;

  const handleMarkOne = async (notification) => {
    if (!notification.isRead && !markOneMutation.isPending) {
      try {
        await markOneMutation.mutateAsync(notification._id);
      } catch (err) {
        toast.error(err?.message || 'Could not mark notification as read');
      }
    }
    if (notification.entityType && notification.entityId) {
      setOpen(false);
      onNavigateToEntity?.(notification);
    }
  };

  const handleMarkAll = async () => {
    if (markAllMutation.isPending || unreadCount === 0) return;
    try {
      await markAllMutation.mutateAsync(activeWorkspaceId || null);
      toast.success('All notifications marked as read');
    } catch (err) {
      toast.error(err?.message || 'Could not mark all notifications as read');
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="relative h-8 w-8"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            aria-label={`${unreadCount} unread notifications`}
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white ring-2 ring-[var(--bg-surface)]"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="absolute right-0 z-50 mt-2 w-80 sm:w-96 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-xl text-left"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Notifications
              </h2>
              {unreadCount > 0 && (
                <Badge variant="accent">{unreadCount} unread</Badge>
              )}
            </div>

            <Button
              variant="ghost"
              size="sm"
              disabled={unreadCount === 0 || markAllMutation.isPending}
              onClick={handleMarkAll}
              className="h-7 px-2 text-xs"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </Button>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1 border-b border-[var(--border-subtle)] px-3 py-2">
            <button
              type="button"
              onClick={() => setUnreadOnly(false)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                !unreadOnly
                  ? 'bg-[var(--accent-soft)] text-indigo-500'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setUnreadOnly(true)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                unreadOnly
                  ? 'bg-[var(--accent-soft)] text-indigo-500'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              Unread
            </button>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {notificationsQuery.isLoading ? (
              <div className="space-y-2 p-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : notificationsQuery.isError ? (
              <div className="p-4">
                <ErrorState
                  title="Unable to load notifications"
                  message={notificationsQuery.error?.message}
                  onRetry={notificationsQuery.refetch}
                />
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={Bell}
                  title={unreadOnly ? 'No unread notifications' : 'All caught up'}
                  description="You have no notifications right now."
                  className="py-6"
                />
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n._id}
                  type="button"
                  onClick={() => handleMarkOne(n)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]/60 cursor-pointer ${
                    !n.isRead ? 'bg-indigo-500/5' : ''
                  }`}
                >
                  <Avatar name={n.actorId?.name} size="sm" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {n.title}
                      </p>
                      <Badge variant={n.isRead ? 'neutral' : 'accent'}>
                        {TYPE_LABEL[n.type] || n.type}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                      {n.message}
                    </p>
                    <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      {n.actorId?.name && <span>{n.actorId.name}</span>}
                      <span>•</span>
                      <span>{formatTime(n.createdAt)}</span>
                      {!n.isRead && (
                        <span
                          aria-label="Unread"
                          className="ml-auto h-2 w-2 rounded-full bg-indigo-500"
                        />
                      )}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
