import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../../context/ThemeContext';
import { AuthContext, AUTH_STATUS } from '../../../context/AuthContext';
import { ToastProvider } from '../../../components/ui';
import App from '../../../App';
import * as workspaceApi from '../../../api/workspace.api';
import * as projectApi from '../../../api/project.api';
import * as taskApi from '../../../api/task.api';
import * as notificationApi from '../../../api/notification.api';
import * as auditApi from '../../../api/audit.api';

function renderApp(userOverride = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue = {
    user: {
      _id: 'u-owner',
      name: 'Alex Rivera',
      email: 'alex@nexus.dev',
      ...userOverride,
    },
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

describe('Frontend Module 4: Project Management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    vi.spyOn(taskApi, 'listWorkspaceTasksApi').mockResolvedValue({
      tasks: [],
      meta: { page: 1, limit: 1, total: 0, totalPages: 1 },
    });
    vi.spyOn(taskApi, 'listProjectTasksApi').mockResolvedValue({
      tasks: [],
      columns: { backlog: [], todo: [], in_progress: [], review: [], done: [] },
      meta: { page: 1, limit: 200, total: 0, totalPages: 1 },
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

  it('lists projects, supports search, filters, sorting, and pagination', async () => {
    const user = userEvent.setup();
    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue([
      { _id: 'ws-1', name: 'Workspace Alpha', role: 'owner', memberCount: 2 },
    ]);
    vi.spyOn(workspaceApi, 'getWorkspaceApi').mockResolvedValue({
      _id: 'ws-1',
      name: 'Workspace Alpha',
      role: 'owner',
      memberCount: 2,
    });

    const listSpy = vi
      .spyOn(projectApi, 'listProjectsApi')
      .mockImplementation(async (_wsId, params) => ({
        projects: [
          {
            _id: 'p-1',
            name: params?.search ? `Filtered: ${params.search}` : 'Nexus Core',
            description: 'Core platform',
            status: params?.status || 'active',
            priority: params?.priority || 'high',
            ownerId: { _id: 'u-owner', name: 'Alex Rivera' },
            stats: { totalTasks: 10, completedTasks: 7, pendingTasks: 3, completionPercentage: 70 },
          },
        ],
        meta: {
          page: params?.page || 1,
          limit: 9,
          total: 18,
          totalPages: 2,
        },
      }));

    renderApp();
    await waitFor(() => expect(screen.getByText('Workspace Alpha')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Projects' }));
    expect(await screen.findByText('Nexus Core')).toBeInTheDocument();
    expect(screen.getByText('7/10 tasks completed')).toBeInTheDocument();
    expect(screen.getByText('70%')).toBeInTheDocument();

    // Filter by status & priority & sort
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'completed');
    await user.selectOptions(screen.getByLabelText('Filter by priority'), 'urgent');
    await user.selectOptions(screen.getByLabelText('Sort projects'), 'priority:desc');

    // Pagination Next
    await user.click(screen.getByRole('button', { name: /Next/i }));

    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(
        'ws-1',
        expect.objectContaining({
          page: 2,
          status: 'completed',
          priority: 'urgent',
          sortBy: 'priority',
          sortOrder: 'desc',
        })
      );
    });

    // Debounced search
    await user.type(screen.getByLabelText('Search projects'), 'Auth');
    await waitFor(() => {
      expect(screen.getByText('Filtered: Auth')).toBeInTheDocument();
    });
  });

  it('creates, edits, and deletes a project with confirmation', async () => {
    const user = userEvent.setup();
    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue([
      { _id: 'ws-1', name: 'Alpha', role: 'owner', memberCount: 1 },
    ]);
    vi.spyOn(workspaceApi, 'getWorkspaceApi').mockResolvedValue({
      _id: 'ws-1',
      name: 'Alpha',
      role: 'owner',
      memberCount: 1,
    });

    const projectDoc = {
      _id: 'p-1',
      name: 'API Gateway',
      description: 'Gateway service',
      status: 'active',
      priority: 'high',
      ownerId: { _id: 'u-owner', name: 'Alex Rivera' },
      createdBy: { _id: 'u-owner', name: 'Alex Rivera' },
      stats: { totalTasks: 4, completedTasks: 2, pendingTasks: 2, completionPercentage: 50 },
    };

    vi.spyOn(projectApi, 'listProjectsApi').mockResolvedValue({
      projects: [projectDoc],
      meta: { page: 1, limit: 9, total: 1, totalPages: 1 },
    });
    const createSpy = vi
      .spyOn(projectApi, 'createProjectApi')
      .mockResolvedValue({ ...projectDoc, _id: 'p-2', name: 'New Service' });
    vi.spyOn(projectApi, 'getProjectApi').mockResolvedValue(projectDoc);
    const updateSpy = vi
      .spyOn(projectApi, 'updateProjectApi')
      .mockResolvedValue({ ...projectDoc, name: 'API Gateway V2' });
    const deleteSpy = vi
      .spyOn(projectApi, 'deleteProjectApi')
      .mockResolvedValue({ deletedId: 'p-1' });

    renderApp();
    await waitFor(() => expect(screen.getByText('Alpha')).toBeInTheDocument());

    // Create project
    await user.click(screen.getByRole('button', { name: 'Projects' }));
    await user.click(await screen.findByRole('button', { name: /New Project/i }));
    await user.type(screen.getByLabelText(/Project name/i), 'New Service');
    await user.click(screen.getByRole('button', { name: /Create Project/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        'ws-1',
        expect.objectContaining({ name: 'New Service', status: 'active', priority: 'medium' })
      );
    });

    // Open Project Details
    await user.click(screen.getByText('API Gateway'));
    const editBtn = await screen.findByRole('button', { name: /Edit Project/i });
    expect(screen.getByText('50%')).toBeInTheDocument();

    // Edit Project
    await user.click(editBtn);
    const editName = await screen.findByLabelText(/Project name/i);
    await user.clear(editName);
    await user.type(editName, 'API Gateway V2');
    await user.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        'ws-1',
        'p-1',
        expect.objectContaining({ name: 'API Gateway V2' })
      );
    });

    // Delete Project with confirmation
    await user.click(screen.getByRole('button', { name: /^Delete$/i }));
    await user.click(screen.getByRole('button', { name: /Delete Project/i }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('ws-1', 'p-1');
    });
  });

  it('isolates project data when switching workspaces and enforces role-based UI permissions', async () => {
    const user = userEvent.setup();
    const workspaces = [
      { _id: 'ws-1', name: 'Owner WS', role: 'owner', memberCount: 1 },
      { _id: 'ws-2', name: 'Viewer WS', role: 'viewer', memberCount: 2 },
    ];

    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue(workspaces);
    vi.spyOn(workspaceApi, 'getWorkspaceApi').mockImplementation(async (id) =>
      workspaces.find((w) => w._id === id)
    );
    vi.spyOn(projectApi, 'listProjectsApi').mockImplementation(async (wsId) => ({
      projects:
        wsId === 'ws-1'
          ? [
              {
                _id: 'p-ws1',
                name: 'WS1 Secret Project',
                status: 'active',
                priority: 'high',
                ownerId: { _id: 'u-owner', name: 'Alex Rivera' },
                stats: { totalTasks: 0, completedTasks: 0, pendingTasks: 0, completionPercentage: 0 },
              },
            ]
          : [
              {
                _id: 'p-ws2',
                name: 'WS2 Viewer Project',
                status: 'planning',
                priority: 'low',
                ownerId: { _id: 'u-other', name: 'Other Owner' },
                stats: { totalTasks: 0, completedTasks: 0, pendingTasks: 0, completionPercentage: 0 },
              },
            ],
      meta: { page: 1, limit: 9, total: 1, totalPages: 1 },
    }));
    vi.spyOn(projectApi, 'getProjectApi').mockResolvedValue({
      _id: 'p-ws2',
      name: 'WS2 Viewer Project',
      status: 'planning',
      priority: 'low',
      ownerId: { _id: 'u-other', name: 'Other Owner' },
      createdBy: { _id: 'u-other', name: 'Other Owner' },
      stats: { totalTasks: 0, completedTasks: 0, pendingTasks: 0, completionPercentage: 0 },
    });

    renderApp();
    await waitFor(() => expect(screen.getByText('Owner WS')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Projects' }));
    expect(await screen.findByText('WS1 Secret Project')).toBeInTheDocument();

    // Switch to Viewer WS -> isolates WS1 projects and hides New Project button
    await user.selectOptions(screen.getByLabelText('Select workspace'), 'ws-2');
    expect(await screen.findByText('WS2 Viewer Project')).toBeInTheDocument();
    expect(screen.queryByText('WS1 Secret Project')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New Project/i })).not.toBeInTheDocument();

    // Viewer opens project details -> cannot Edit or Delete
    await user.click(screen.getByText('WS2 Viewer Project'));
    expect(await screen.findByPlaceholderText('Search tasks...')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit Project/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete$/i })).not.toBeInTheDocument();
  });

  it('displays EmptyState and ErrorState cleanly on ProjectsPage', async () => {
    const user = userEvent.setup();
    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue([
      { _id: 'ws-1', name: 'Alpha', role: 'owner', memberCount: 1 },
    ]);
    vi.spyOn(workspaceApi, 'getWorkspaceApi').mockResolvedValue({
      _id: 'ws-1',
      name: 'Alpha',
      role: 'owner',
      memberCount: 1,
    });
    let shouldFail = true;
    vi.spyOn(projectApi, 'listProjectsApi').mockImplementation(async () => {
      if (shouldFail) {
        throw new Error('Permission denied');
      }
      return {
        projects: [],
        meta: { page: 1, limit: 9, total: 0, totalPages: 1 },
      };
    });

    renderApp();
    await waitFor(() => expect(screen.getByText('Alpha')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Projects' }));
    expect(await screen.findByText('Unable to load projects')).toBeInTheDocument();

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No projects found')).toBeInTheDocument();
  });
});
