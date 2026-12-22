import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../../context/ThemeContext';
import { AuthContext, AUTH_STATUS } from '../../../context/AuthContext';
import { ToastProvider } from '../../ui';
import App from '../../../App';
import * as workspaceApi from '../../../api/workspace.api';
import * as projectApi from '../../../api/project.api';
import * as taskApi from '../../../api/task.api';
import * as notificationApi from '../../../api/notification.api';
import * as auditApi from '../../../api/audit.api';

function renderAuthenticatedApp() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue = {
    user: { _id: 'u1', name: 'Alex Rivera', email: 'alex@nexus.dev' },
    status: AUTH_STATUS.AUTHENTICATED,
    isInitializing: false,
    isAuthenticated: true,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    clearSession: vi.fn(),
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/']}>
        <ThemeProvider>
          <ToastProvider>
            <AuthContext.Provider value={authValue}>
              <App />
            </AuthContext.Provider>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('NEXUS Application Shell & Dashboard Overview', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();

    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue([
      { _id: 'ws-1', name: 'Frigga Cloud Labs', slug: 'frigga-cloud-labs', role: 'owner', memberCount: 3 },
      { _id: 'ws-2', name: 'Nexus Core Platform', slug: 'nexus-core-platform', role: 'admin', memberCount: 2 },
    ]);
    vi.spyOn(workspaceApi, 'getWorkspaceApi').mockImplementation(async (id) => ({
      _id: id,
      name: id === 'ws-2' ? 'Nexus Core Platform' : 'Frigga Cloud Labs',
      slug: id === 'ws-2' ? 'nexus-core-platform' : 'frigga-cloud-labs',
      role: id === 'ws-2' ? 'admin' : 'owner',
      memberCount: id === 'ws-2' ? 2 : 3,
    }));
    vi.spyOn(workspaceApi, 'listWorkspaceMembersApi').mockResolvedValue({
      members: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
    });
    vi.spyOn(projectApi, 'listProjectsApi').mockImplementation(async (_wsId, params) => {
      const all = [
        {
          _id: 'p1',
          name: 'Auth & Refresh Token Engine',
          status: 'active',
          priority: 'urgent',
          ownerId: { _id: 'u1', name: 'Alex Rivera' },
          stats: { totalTasks: 4, completedTasks: 3, pendingTasks: 1, completionPercentage: 75 },
        },
        {
          _id: 'p2',
          name: 'Kanban Drag & Drop Workflow',
          status: 'planning',
          priority: 'medium',
          ownerId: { _id: 'u1', name: 'Alex Rivera' },
          stats: { totalTasks: 2, completedTasks: 1, pendingTasks: 1, completionPercentage: 50 },
        },
      ];
      const filtered = params?.search
        ? all.filter((p) => p.name.toLowerCase().includes(params.search.toLowerCase()))
        : all;
      return {
        projects: filtered,
        meta: { page: 1, limit: 5, total: filtered.length, totalPages: 1 },
      };
    });
    vi.spyOn(taskApi, 'listWorkspaceTasksApi').mockResolvedValue({
      tasks: [],
      meta: { page: 1, limit: 1, total: 0, totalPages: 1 },
    });
    vi.spyOn(notificationApi, 'listNotificationsApi').mockResolvedValue({
      notifications: [],
      unreadCount: 0,
      meta: { page: 1, limit: 15, total: 0, totalPages: 1 },
    });
    vi.spyOn(auditApi, 'listAuditLogsApi').mockResolvedValue({
      logs: [],
      meta: { page: 1, limit: 5, total: 0, totalPages: 1 },
    });
  });

  it('renders NEXUS branding, sidebar navigation, workspace selector, and topbar', async () => {
    renderAuthenticatedApp();

    expect(screen.getByText('OrbitFlow')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText('Select workspace')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'My Tasks' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Projects' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Team' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();

    expect(screen.getByLabelText('Search workspace')).toBeInTheDocument();
    expect(screen.getByLabelText('Notifications')).toBeInTheDocument();
    expect(screen.getByLabelText('User profile menu')).toBeInTheDocument();
  });

  it('renders dashboard overview cards, recent projects, and task activity', async () => {
    renderAuthenticatedApp();

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Alex/i)).toBeInTheDocument();
    });

    expect(screen.getByText('Total Projects')).toBeInTheDocument();
    expect(screen.getByText('Active Projects')).toBeInTheDocument();
    expect(screen.getByText('Completed Tasks')).toBeInTheDocument();
    expect(screen.getByText('Overdue Tasks')).toBeInTheDocument();
    expect(screen.getByText('Recent Projects')).toBeInTheDocument();
    expect(screen.getByText('Recent Activity')).toBeInTheDocument();
  });

  it('switches workspace, filters recent projects via search, and switches navigation sections', async () => {
    renderAuthenticatedApp();

    const workspaceSelect = await screen.findByLabelText('Select workspace');
    fireEvent.change(workspaceSelect, { target: { value: 'ws-2' } });

    await waitFor(() => {
      expect(screen.getByText('Nexus Core Platform')).toBeInTheDocument();
    });

    const searchInput = screen.getByLabelText('Search workspace');
    fireEvent.change(searchInput, { target: { value: 'Kanban' } });
    await waitFor(() => {
      expect(screen.getByText('Kanban Drag & Drop Workflow')).toBeInTheDocument();
      expect(screen.queryByText('Auth & Refresh Token Engine')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Team' }));
    expect(await screen.findByText('Team Members')).toBeInTheDocument();
  });
});
