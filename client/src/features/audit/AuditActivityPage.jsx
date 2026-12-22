import { useState } from 'react';
import { ChevronLeft, ChevronRight, History, ShieldAlert } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
} from '../../components/ui';
import { useWorkspace } from '../../hooks/useWorkspace';
import { usePermissions } from '../../hooks/usePermissions';
import { useDebounce } from '../../hooks/useDebounce';
import { useAuditLogsQuery } from './useAuditLogs';

const ACTION_LABELS = {
  'workspace.created': 'created the workspace',
  'workspace.updated': 'updated workspace settings',
  'member.added': 'added a workspace member',
  'member.role_changed': 'updated a member role',
  'member.ownership_transferred': 'transferred workspace ownership',
  'member.removed': 'removed a workspace member',
  'project.created': 'created a project',
  'project.updated': 'updated a project',
  'project.deleted': 'deleted a project',
  'task.created': 'created a task',
  'task.updated': 'updated a task',
  'task.status_changed': 'changed task status',
  'task.reordered': 'reordered a task on Kanban',
  'task.deleted': 'deleted a task',
  'comment.created': 'added a comment',
  'comment.updated': 'edited a comment',
  'comment.deleted': 'deleted a comment',
};

function formatTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function AuditActivityPage() {
  const { activeWorkspace, activeWorkspaceId } = useWorkspace();
  const { canViewAuditLogs } = usePermissions();

  const [entityType, setEntityType] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  const debouncedAction = useDebounce(actionFilter, 300);

  const auditQuery = useAuditLogsQuery(
    activeWorkspaceId,
    {
      page,
      limit: 20,
      sortOrder,
      ...(entityType ? { entityType } : {}),
      ...(debouncedAction ? { action: debouncedAction } : {}),
    },
    canViewAuditLogs
  );

  if (!canViewAuditLogs) {
    return (
      <ErrorState
        title="Access Restricted"
        message="Only workspace owners and admins can view audit logs."
      />
    );
  }

  const logs = auditQuery.data?.logs || [];
  const meta = auditQuery.data?.meta || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-6 text-left">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Audit Activity Feed
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Immutable chronological audit trail for{' '}
          <span className="font-medium text-[var(--text-primary)]">
            {activeWorkspace?.name}
          </span>
          .
        </p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Select
          aria-label="Filter by entity type"
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All entity types' },
            { value: 'workspace', label: 'Workspace' },
            { value: 'member', label: 'Member' },
            { value: 'project', label: 'Project' },
            { value: 'task', label: 'Task' },
            { value: 'comment', label: 'Comment' },
          ]}
        />

        <Input
          type="search"
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          placeholder="Filter by action (e.g. task.reordered)"
          aria-label="Filter by action"
        />

        <Select
          aria-label="Sort order"
          value={sortOrder}
          onChange={(e) => {
            setSortOrder(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'desc', label: 'Newest first' },
            { value: 'asc', label: 'Oldest first' },
          ]}
        />
      </div>

      {auditQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : auditQuery.isError ? (
        <ErrorState
          title="Unable to load audit logs"
          message={auditQuery.error?.message || 'Failed to fetch audit logs.'}
          onRetry={auditQuery.refetch}
        />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={History}
          title="No audit events found"
          description="No workspace activity matches your current filters."
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
            {logs.map((entry) => {
              const readable = ACTION_LABELS[entry.action] || entry.action;
              const entityLabel =
                entry.metadata?.name ||
                entry.metadata?.title ||
                entry.entityId;

              return (
                <div
                  key={entry._id}
                  className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Avatar name={entry.actorId?.name} size="sm" />
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs text-[var(--text-secondary)]">
                        <span className="font-medium text-[var(--text-primary)]">
                          {entry.actorId?.name || 'System'}
                        </span>{' '}
                        {readable}
                        {entityLabel ? (
                          <span className="font-medium text-[var(--text-primary)]">
                            {' '}
                            ({String(entityLabel)})
                          </span>
                        ) : null}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <Badge variant="neutral">{entry.entityType}</Badge>
                        <code>{entry.action}</code>
                      </div>
                    </div>
                  </div>

                  <span className="shrink-0 text-xs text-[var(--text-muted)]">
                    {formatTime(entry.createdAt)}
                  </span>
                </div>
              );
            })}
          </div>

          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-[var(--text-muted)]">
                Page {meta.page} of {meta.totalPages} ({meta.total} events)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Audit records are read-only and cannot be modified or deleted.</span>
      </div>
    </div>
  );
}
