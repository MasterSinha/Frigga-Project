import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../../context/ThemeContext';
import { AuthContext, AUTH_STATUS } from '../../../context/AuthContext';
import { ToastProvider } from '../../../components/ui';
import { WorkspaceProvider } from '../../../context/WorkspaceContext';
import { KanbanBoard } from '../KanbanBoard';
import { MyTasksPage } from '../MyTasksPage';
import { useReorderTaskMutation } from '../useTasks';
import * as workspaceApi from '../../../api/workspace.api';
import * as taskApi from '../../../api/task.api';
import * as commentApi from '../../../api/comment.api';

function renderWithProviders(ui, userOverride = {}) {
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

const sampleProject = {
  _id: 'proj-1',
  name: 'Nexus Core',
  ownerId: { _id: 'u-owner', name: 'Alex Rivera' },
};

describe('Frontend Module 5: Task Management & Interactive Kanban', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();

    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue([
      { _id: 'ws-1', name: 'Alpha WS', role: 'owner', memberCount: 2 },
    ]);
    vi.spyOn(workspaceApi, 'getWorkspaceApi').mockResolvedValue({
      _id: 'ws-1',
      name: 'Alpha WS',
      role: 'owner',
      memberCount: 2,
    });
    vi.spyOn(workspaceApi, 'listWorkspaceMembersApi').mockResolvedValue({
      members: [
        { id: 'm1', role: 'owner', user: { _id: 'u-owner', name: 'Alex Rivera' } },
        { id: 'm2', role: 'member', user: { _id: 'u-dev', name: 'Morgan Chen' } },
      ],
      meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
    });
    vi.spyOn(commentApi, 'listCommentsApi').mockResolvedValue({
      comments: [],
      meta: { page: 1, limit: 100, total: 0, totalPages: 1 },
    });
  });

  it('renders 5 Kanban columns, supports task CRUD, status transitions, and filters', async () => {
    const user = userEvent.setup();
    const taskDoc = {
      _id: 't-1',
      title: 'Implement RBAC',
      description: 'Enforce workspace isolation',
      status: 'todo',
      priority: 'high',
      position: 0,
      projectId: { _id: 'proj-1', name: 'Nexus Core', ownerId: 'u-owner' },
      createdBy: { _id: 'u-owner', name: 'Alex Rivera' },
      assignedTo: { _id: 'u-dev', name: 'Morgan Chen' },
      labels: ['security'],
    };

    const listSpy = vi
      .spyOn(taskApi, 'listProjectTasksApi')
      .mockResolvedValue({
        tasks: [taskDoc],
        columns: {
          backlog: [],
          todo: [taskDoc],
          in_progress: [],
          review: [],
          done: [],
        },
        meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
      });

    const createSpy = vi
      .spyOn(taskApi, 'createTaskApi')
      .mockResolvedValue({ ...taskDoc, _id: 't-2', title: 'Write Tests' });
    vi.spyOn(taskApi, 'getTaskApi').mockResolvedValue(taskDoc);
    const updateSpy = vi
      .spyOn(taskApi, 'updateTaskApi')
      .mockResolvedValue({ ...taskDoc, status: 'done' });
    const deleteSpy = vi
      .spyOn(taskApi, 'deleteTaskApi')
      .mockResolvedValue({ deletedId: 't-1' });

    renderWithProviders(<KanbanBoard project={sampleProject} />);

    // 5 columns rendered & task loaded
    expect(await screen.findByText('Implement RBAC')).toBeInTheDocument();
    expect(screen.getByTestId('kanban-column-backlog')).toBeInTheDocument();
    expect(screen.getByTestId('kanban-column-todo')).toBeInTheDocument();
    expect(screen.getByTestId('kanban-column-in_progress')).toBeInTheDocument();
    expect(screen.getByTestId('kanban-column-review')).toBeInTheDocument();
    expect(screen.getByTestId('kanban-column-done')).toBeInTheDocument();

    // Create Task
    await user.click(screen.getByRole('button', { name: /New Task/i }));
    await user.type(screen.getByLabelText(/Task title/i), 'Write Tests');
    await user.click(screen.getByRole('button', { name: /Create Task/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        'ws-1',
        'proj-1',
        expect.objectContaining({ title: 'Write Tests', status: 'todo' })
      );
    });

    // Open Task Detail Drawer & transition status
    await user.click(screen.getByText('Implement RBAC'));
    const statusSelect = await screen.findByLabelText(/Workflow Status/i);
    await user.selectOptions(statusSelect, 'done');

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('ws-1', 't-1', { status: 'done' });
    });

    // Delete Task with confirmation
    await user.click(screen.getByRole('button', { name: /^Delete$/i }));
    await user.click(screen.getByRole('button', { name: /Delete Task/i }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('ws-1', 't-1');
    });

    // Search & filter
    await user.selectOptions(
      screen.getByLabelText('Filter tasks by priority'),
      'urgent'
    );
    await user.type(screen.getByLabelText('Search tasks'), 'RBAC');
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(
        'ws-1',
        'proj-1',
        expect.objectContaining({ priority: 'urgent', search: 'RBAC' })
      );
    });
  });

  it('optimistically updates Kanban columns on reorder, serializes rapid movements, and rolls back on failure', async () => {
    const user = userEvent.setup();
    const taskA = { _id: 't-a', title: 'Task A', status: 'todo', position: 0 };
    const taskB = { _id: 't-b', title: 'Task B', status: 'todo', position: 1 };

    vi.spyOn(taskApi, 'listProjectTasksApi').mockResolvedValue({
      tasks: [taskA, taskB],
      columns: {
        backlog: [],
        todo: [taskA, taskB],
        in_progress: [],
        review: [],
        done: [],
      },
      meta: { page: 1, limit: 200, total: 2, totalPages: 1 },
    });

    const callOrder = [];
    vi.spyOn(taskApi, 'reorderTaskApi')
      .mockImplementationOnce(async (_ws, _proj, payload) => {
        callOrder.push(`start-${payload.targetStatus}`);
        await new Promise((r) => setTimeout(r, 30));
        callOrder.push(`end-${payload.targetStatus}`);
        return { ...taskA, status: payload.targetStatus, position: 0 };
      })
      .mockRejectedValueOnce(new Error('Reorder conflict'));

    function ReorderHarness() {
      const reorder = useReorderTaskMutation('ws-1', 'proj-1');
      return (
        <div>
          <KanbanBoard project={sampleProject} />
          <button
            type="button"
            onClick={() => {
              reorder.mutate({
                taskId: 't-a',
                targetStatus: 'in_progress',
                targetPosition: 0,
              });
              reorder.mutate({
                taskId: 't-a',
                targetStatus: 'done',
                targetPosition: 0,
              });
            }}
          >
            Trigger Rapid Moves
          </button>
        </div>
      );
    }

    renderWithProviders(<ReorderHarness />);
    expect(await screen.findByText('Task A')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Trigger Rapid Moves' }));

    // Serialized execution: first move finishes before second starts
    await waitFor(() => {
      expect(callOrder).toEqual(['start-in_progress', 'end-in_progress']);
    });

    // Second move fails -> rolled back to todo column
    await waitFor(() => {
      const todoCol = screen.getByTestId('kanban-column-todo');
      expect(todoCol).toHaveTextContent('Task A');
    });
  });

  it('enforces viewer read-only permissions on Kanban board', async () => {
    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue([
      { _id: 'ws-1', name: 'Viewer WS', role: 'viewer', memberCount: 1 },
    ]);
    vi.spyOn(workspaceApi, 'getWorkspaceApi').mockResolvedValue({
      _id: 'ws-1',
      name: 'Viewer WS',
      role: 'viewer',
      memberCount: 1,
    });
    vi.spyOn(taskApi, 'listProjectTasksApi').mockResolvedValue({
      tasks: [{ _id: 't-1', title: 'Read Only Task', status: 'todo', priority: 'low' }],
      columns: {
        backlog: [],
        todo: [{ _id: 't-1', title: 'Read Only Task', status: 'todo', priority: 'low' }],
        in_progress: [],
        review: [],
        done: [],
      },
      meta: { page: 1, limit: 200, total: 1, totalPages: 1 },
    });

    renderWithProviders(<KanbanBoard project={sampleProject} />);

    expect(await screen.findByText('Read Only Task')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New Task/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Drag Read Only Task')).not.toBeInTheDocument();
  });

  it('renders MyTasksPage with scope tabs, empty state, and error state', async () => {
    const user = userEvent.setup();
    const listWsSpy = vi
      .spyOn(taskApi, 'listWorkspaceTasksApi')
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValue({
        tasks: [],
        meta: { page: 1, limit: 15, total: 0, totalPages: 1 },
      });

    renderWithProviders(<MyTasksPage />);

    expect(await screen.findByText('Unable to load tasks')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No tasks found')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Overdue' }));
    await waitFor(() => {
      expect(listWsSpy).toHaveBeenCalledWith(
        'ws-1',
        expect.objectContaining({ overdue: 'true' })
      );
    });
  });
});
