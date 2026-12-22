import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../../context/ThemeContext';
import { AuthContext, AUTH_STATUS } from '../../../context/AuthContext';
import { ToastProvider } from '../../../components/ui';
import { WorkspaceProvider } from '../../../context/WorkspaceContext';
import { NotificationBell } from '../NotificationBell';
import { AuditActivityPage } from '../../audit/AuditActivityPage';
import { AnalyticsPage } from '../../analytics/AnalyticsPage';
import * as workspaceApi from '../../../api/workspace.api';
import * as notificationApi from '../../../api/notification.api';
import * as auditApi from '../../../api/audit.api';
import * as analyticsApi from '../../../api/analytics.api';

function renderWithWorkspace(ui, workspaces = [{ _id: 'ws-1', name: 'Alpha WS', role: 'owner', memberCount: 2 }]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue = {
    user: { _id: 'u-1', name: 'Alex Rivera', email: 'alex@nexus.dev' },
    status: AUTH_STATUS.AUTHENTICATED,
    isInitializing: false,
    isAuthenticated: true,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    clearSession: vi.fn(),
  };

  vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue(workspaces);
  vi.spyOn(workspaceApi, 'getWorkspaceApi').mockImplementation(async (id) =>
    workspaces.find((w) => w._id === id)
  );

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ThemeProvider>
            <ToastProvider>
              <AuthContext.Provider value={authValue}>
                <WorkspaceProvider>{ui}</WorkspaceProvider>
              </AuthContext.Provider>
            </ToastProvider>
          </ThemeProvider>
        </MemoryRouter>
      </QueryClientProvider>
    ),
  };
}

describe('Frontend Phase 5 Module 7: Notifications, Audit Feed & Analytics', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  describe('Notification Center', () => {
    it('displays unread count, marks individual and all notifications read, and handles empty/error states', async () => {
      const user = userEvent.setup();
      const n1 = {
        _id: 'n-1',
        type: 'mention',
        title: 'Mentioned in comment',
        message: 'Morgan mentioned you',
        entityType: 'task',
        entityId: 't-1',
        isRead: false,
        createdAt: new Date().toISOString(),
        actorId: { _id: 'u-2', name: 'Morgan Chen' },
      };

      let markedAll = false;
      const listSpy = vi
        .spyOn(notificationApi, 'listNotificationsApi')
        .mockImplementation(async () => ({
          notifications: [markedAll ? { ...n1, isRead: true } : n1],
          unreadCount: markedAll ? 0 : 1,
          meta: { page: 1, limit: 15, total: 1, totalPages: 1 },
        }));

      const markOneSpy = vi
        .spyOn(notificationApi, 'markNotificationReadApi')
        .mockResolvedValue({ ...n1, isRead: true });
      const markAllSpy = vi
        .spyOn(notificationApi, 'markAllNotificationsReadApi')
        .mockImplementation(async () => {
          markedAll = true;
          return { modifiedCount: 1 };
        });

      const onNavigateToEntity = vi.fn();
      renderWithWorkspace(
        <NotificationBell onNavigateToEntity={onNavigateToEntity} />
      );

      expect(
        await screen.findByTestId('notification-unread-badge')
      ).toHaveTextContent('1');

      await user.click(screen.getByLabelText('Notifications'));
      expect(await screen.findByText('Mentioned in comment')).toBeInTheDocument();

      // Click individual notification -> calls markOne & navigates
      await user.click(screen.getByText('Mentioned in comment'));
      await waitFor(() => {
        expect(markOneSpy).toHaveBeenCalledWith('n-1');
        expect(onNavigateToEntity).toHaveBeenCalledWith(n1);
      });

      // Reopen and mark all read
      await user.click(screen.getByLabelText('Notifications'));
      await user.click(screen.getByRole('button', { name: /Mark all read/i }));
      await waitFor(() => {
        expect(markAllSpy).toHaveBeenCalledWith('ws-1');
      });
      expect(listSpy).toHaveBeenCalled();
    });

    it('renders empty and error states in NotificationBell', async () => {
      const user = userEvent.setup();
      let shouldFail = true;
      vi.spyOn(notificationApi, 'listNotificationsApi').mockImplementation(async () => {
        if (shouldFail) {
          throw new Error('Notification service down');
        }
        return {
          notifications: [],
          unreadCount: 0,
          meta: { page: 1, limit: 15, total: 0, totalPages: 1 },
        };
      });

      renderWithWorkspace(<NotificationBell />);
      await user.click(screen.getByLabelText('Notifications'));

      expect(
        await screen.findByText('Unable to load notifications')
      ).toBeInTheDocument();

      shouldFail = false;
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByText('All caught up')).toBeInTheDocument();
    });
  });

  describe('Audit Activity Feed', () => {
    it('renders chronological audit logs with pagination and filters for owner/admin', async () => {
      const user = userEvent.setup();
      const listSpy = vi
        .spyOn(auditApi, 'listAuditLogsApi')
        .mockResolvedValue({
          logs: [
            {
              _id: 'a-1',
              action: 'task.reordered',
              entityType: 'task',
              entityId: 't-1',
              metadata: {},
              createdAt: new Date().toISOString(),
              actorId: { _id: 'u-1', name: 'Alex Rivera' },
            },
          ],
          meta: { page: 1, limit: 20, total: 30, totalPages: 2 },
        });

      renderWithWorkspace(<AuditActivityPage />);

      expect(
        await screen.findByText(/reordered a task on Kanban/i)
      ).toBeInTheDocument();

      await user.selectOptions(
        screen.getByLabelText('Filter by entity type'),
        'task'
      );
      await user.click(screen.getByRole('button', { name: /Next/i }));

      await waitFor(() => {
        expect(listSpy).toHaveBeenCalledWith(
          'ws-1',
          expect.objectContaining({ page: 2, entityType: 'task' })
        );
      });
    });

    it('denies audit log access to members and viewers cleanly', async () => {
      renderWithWorkspace(<AuditActivityPage />, [
        { _id: 'ws-1', name: 'Member WS', role: 'member', memberCount: 2 },
      ]);

      expect(await screen.findByText('Access Restricted')).toBeInTheDocument();
    });
  });

  describe('Analytics Dashboard', () => {
    it('renders summary cards, charts, and handles empty workspace / zero values', async () => {
      vi.spyOn(analyticsApi, 'getWorkspaceAnalyticsApi')
        .mockResolvedValueOnce({
          summary: {
            totalProjects: 0,
            activeProjects: 0,
            totalTasks: 0,
            completedTasks: 0,
            pendingTasks: 0,
            overdueTasks: 0,
            completionRate: 0,
          },
          tasksByStatus: [],
          tasksByPriority: [],
          projectStatusDistribution: [],
          projectCompletion: [],
          teamProductivity: [],
          unassignedTasks: 0,
        })
        .mockResolvedValueOnce({
          summary: {
            totalProjects: 3,
            activeProjects: 2,
            totalTasks: 10,
            completedTasks: 6,
            pendingTasks: 4,
            overdueTasks: 1,
            completionRate: 60,
          },
          tasksByStatus: [
            { status: 'todo', count: 4 },
            { status: 'done', count: 6 },
          ],
          tasksByPriority: [
            { priority: 'high', count: 5 },
            { priority: 'medium', count: 5 },
          ],
          projectStatusDistribution: [{ status: 'active', count: 2 }],
          projectCompletion: [
            {
              projectId: 'p-1',
              name: 'Nexus Core',
              totalTasks: 10,
              completedTasks: 6,
              completionRate: 60,
            },
          ],
          teamProductivity: [
            { userId: 'u-1', name: 'Alex Rivera', assignedTasks: 8, completedTasks: 6 },
          ],
          unassignedTasks: 2,
        });

      const { queryClient } = renderWithWorkspace(<AnalyticsPage />);

      // Empty workspace state
      expect(await screen.findByText('No analytics data yet')).toBeInTheDocument();
      expect(screen.getByText('0%')).toBeInTheDocument();

      // Refetch populated dataset
      await queryClient.invalidateQueries({ queryKey: ['workspaces', 'ws-1', 'analytics'] });

      expect((await screen.findAllByText(/60\s*%/)).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('Unassigned tasks: 2')).toBeInTheDocument();
      expect(screen.getByText('Tasks by Status')).toBeInTheDocument();
      expect(screen.getByText('Tasks by Priority')).toBeInTheDocument();
      expect(screen.getByText('Project Status Distribution')).toBeInTheDocument();
      expect(screen.getByText('Team Productivity (Assigned vs Completed)')).toBeInTheDocument();
      expect(screen.getByText('Nexus Core')).toBeInTheDocument();
    });
  });
});
