import {
  Menu,
  Moon,
  Search,
  Sun,
  User,
  Settings,
  LogOut,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { Avatar, Button, Dropdown, DropdownItem, Input } from '../ui';
import { NotificationBell } from '../../features/notifications/NotificationBell';

export function Topbar({
  title = 'Overview',
  searchValue = '',
  onSearchChange,
  onOpenMobileNav,
  user,
  onNavigate,
  onNavigateToEntity,
  onLogout,
}) {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-4 backdrop-blur-xl lg:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>
        <h1 className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)] truncate">
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        {/* Global search entry point */}
        <div className="hidden sm:block w-56 md:w-72">
          <Input
            type="search"
            value={searchValue}
            onChange={(e) => onSearchChange?.(e.target.value)}
            placeholder="Search projects, tasks..."
            aria-label="Search workspace"
            leftIcon={<Search className="h-3.5 w-3.5" />}
            className="h-8 text-xs bg-[var(--bg-subtle)]/70 border-transparent hover:border-[var(--border-subtle)] focus:bg-[var(--bg-surface)] shadow-none"
          />
        </div>

        {/* Notifications center */}
        <NotificationBell onNavigateToEntity={onNavigateToEntity} />

        {/* Theme toggle */}
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={
            theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
          }
          className="h-8 w-8"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </Button>

        {/* User profile menu */}
        <Dropdown
          trigger={
            <button
              type="button"
              aria-label="User profile menu"
              className="flex items-center gap-2 rounded-lg p-1 hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            >
              <Avatar name={user?.name} size="sm" />
              <span className="hidden md:block text-xs font-medium text-[var(--text-primary)]">
                {user?.name}
              </span>
            </button>
          }
        >
          <div className="border-b border-[var(--border-subtle)] px-2.5 py-2 text-left">
            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
              {user?.name}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] truncate">
              {user?.email}
            </p>
          </div>
          <DropdownItem onClick={() => onNavigate?.('settings')}>
            <User className="h-3.5 w-3.5" />
            Profile
          </DropdownItem>
          <DropdownItem onClick={() => onNavigate?.('settings')}>
            <Settings className="h-3.5 w-3.5" />
            Settings
          </DropdownItem>
          <DropdownItem danger onClick={() => onLogout?.()}>
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </DropdownItem>
        </Dropdown>
      </div>
    </header>
  );
}
