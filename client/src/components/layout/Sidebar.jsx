import {
  LayoutDashboard,
  CheckSquare,
  FolderKanban,
  Users,
  BarChart3,
  History,
  Settings,
  ChevronLeft,
  ChevronRight,
  Layers,
  X,
  Plus,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { Button, Select } from '../ui';

export const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'my-tasks', label: 'My Tasks', icon: CheckSquare },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'team', label: 'Team', icon: Users },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'activity', label: 'Activity', icon: History, requiresAdminOrOwner: true },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activeNav = 'overview',
  onSelectNav,
  workspaces = [],
  activeWorkspaceId,
  onSelectWorkspace,
  onCreateWorkspace,
  canViewAuditLogs = false,
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
}) {
  const content = (
    <div className="flex h-full flex-col bg-[var(--bg-surface)] border-r border-[var(--border-subtle)]">
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-[0_1px_3px_rgba(79,70,229,0.35),inset_0_1px_0_rgba(255,255,255,0.2)]">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </div>
          {!collapsed && (
            <div className="min-w-0 text-left">
              <span className="block text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                OrbitFlow
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Platform
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Workspace switcher */}
      {!collapsed && (
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3 space-y-2">
          {workspaces.length > 0 && (
            <Select
              aria-label="Select workspace"
              value={activeWorkspaceId || ''}
              onChange={(e) => onSelectWorkspace?.(e.target.value)}
              options={workspaces.map((ws) => ({
                value: ws._id || ws.id,
                label: `${ws.name} (${ws.role})`,
              }))}
            />
          )}
          {onCreateWorkspace && (
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              onClick={onCreateWorkspace}
            >
              <Plus className="h-3.5 w-3.5" />
              New Workspace
            </Button>
          )}
        </div>
      )}

      {/* Primary navigation */}
      <nav aria-label="Main navigation" className="flex-1 space-y-1 p-3">
        {NAV_ITEMS.filter(
          (item) => !item.requiresAdminOrOwner || canViewAuditLogs
        ).map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectNav?.(item.id);
                onCloseMobile?.();
              }}
              aria-current={isActive ? 'page' : undefined}
              title={collapsed ? item.label : undefined}
              className={cn(
                'relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-all duration-150 cursor-pointer',
                isActive
                  ? 'bg-[var(--accent-soft)] text-indigo-600 dark:text-indigo-300 font-semibold shadow-[inset_0_0_0_1px_rgba(79,70,229,0.12)] dark:shadow-[inset_0_0_0_1px_rgba(99,102,241,0.2)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
                collapsed && 'justify-center px-2'
              )}
            >
              {isActive && !collapsed && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-indigo-600 dark:bg-indigo-400"
                />
              )}
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Footer */}
      {!collapsed && (
        <div className="border-t border-[var(--border-subtle)] p-3 text-left">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">
            OrbitFlow Platform v1.0
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-all duration-200',
          collapsed ? 'w-16' : 'w-64'
        )}
      >
        {content}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-black/50 backdrop-blur-xs"
          onClick={onCloseMobile}
        >
          <aside
            className="h-full w-64 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
