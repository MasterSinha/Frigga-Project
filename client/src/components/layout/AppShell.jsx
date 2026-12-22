import { useState } from 'react';
import { Sidebar, NAV_ITEMS } from './Sidebar';
import { Topbar } from './Topbar';

export function AppShell({
  children,
  activeNav,
  onSelectNav,
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  onCreateWorkspace,
  canViewAuditLogs = false,
  user,
  onLogout,
  onNavigateToEntity,
  searchValue,
  onSearchChange,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((item) => item.id === activeNav);

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        activeNav={activeNav}
        onSelectNav={onSelectNav}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        onSelectWorkspace={onSelectWorkspace}
        onCreateWorkspace={onCreateWorkspace}
        canViewAuditLogs={canViewAuditLogs}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          title={currentNav?.label || 'Overview'}
          searchValue={searchValue}
          onSearchChange={onSearchChange}
          onOpenMobileNav={() => setMobileOpen(true)}
          user={user}
          onNavigate={onSelectNav}
          onNavigateToEntity={onNavigateToEntity}
          onLogout={onLogout}
        />

        <main className="flex-1 p-4 lg:p-6">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
