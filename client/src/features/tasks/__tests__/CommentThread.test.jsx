import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../../context/ThemeContext';
import { AuthContext, AUTH_STATUS } from '../../../context/AuthContext';
import { ToastProvider } from '../../../components/ui';
import { WorkspaceProvider } from '../../../context/WorkspaceContext';
import { CommentThread } from '../CommentThread';
import * as workspaceApi from '../../../api/workspace.api';
import * as commentApi from '../../../api/comment.api';

function renderThread(taskId = 'task-1', role = 'owner') {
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

  vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue([
    { _id: 'ws-1', name: 'Alpha WS', role, memberCount: 2 },
  ]);
  vi.spyOn(workspaceApi, 'getWorkspaceApi').mockResolvedValue({
    _id: 'ws-1',
    name: 'Alpha WS',
    role,
    memberCount: 2,
  });
  vi.spyOn(workspaceApi, 'listWorkspaceMembersApi').mockResolvedValue({
    members: [
      { id: 'm1', role: 'owner', user: { _id: 'u-1', name: 'Alex Rivera', email: 'alex@nexus.dev' } },
      { id: 'm2', role: 'member', user: { _id: 'u-2', name: 'Morgan Chen', email: 'morgan@nexus.dev' } },
    ],
    meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
  });

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ThemeProvider>
            <ToastProvider>
              <AuthContext.Provider value={authValue}>
                <WorkspaceProvider>
                  <CommentThread taskId={taskId} />
                </WorkspaceProvider>
              </AuthContext.Provider>
            </ToastProvider>
          </ThemeProvider>
        </MemoryRouter>
      </QueryClientProvider>
    ),
  };
}

describe('Frontend Phase 5 Module 6: Comments & @Mentions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('shows empty state, creates comment with @mention selection, edits, and deletes with confirmation', async () => {
    const user = userEvent.setup();
    const createdComment = {
      _id: 'c-1',
      body: 'Checking @Morgan Chen on this',
      mentions: ['u-2'],
      isEdited: false,
      createdAt: new Date().toISOString(),
      authorId: { _id: 'u-1', name: 'Alex Rivera', email: 'alex@nexus.dev' },
    };

    vi.spyOn(commentApi, 'listCommentsApi')
      .mockResolvedValueOnce({ comments: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1 } })
      .mockResolvedValueOnce({ comments: [createdComment], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } })
      .mockResolvedValueOnce({
        comments: [{ ...createdComment, body: 'Updated comment', isEdited: true }],
        meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
      })
      .mockResolvedValue({ comments: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1 } });

    const createSpy = vi
      .spyOn(commentApi, 'createCommentApi')
      .mockResolvedValue(createdComment);
    const updateSpy = vi
      .spyOn(commentApi, 'updateCommentApi')
      .mockResolvedValue({ ...createdComment, body: 'Updated comment', isEdited: true });
    const deleteSpy = vi
      .spyOn(commentApi, 'deleteCommentApi')
      .mockResolvedValue({ deletedId: 'c-1' });

    renderThread('task-1', 'owner');

    expect(await screen.findByText('No comments yet')).toBeInTheDocument();

    // Type comment and trigger @mention autocomplete
    const editor = screen.getByLabelText('Add a comment');
    await user.type(editor, 'Checking @Mor');
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: /Morgan Chen/i }));
    await user.type(editor, 'on this');

    await user.click(screen.getByRole('button', { name: /Post Comment/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith('ws-1', 'task-1', {
        body: 'Checking @Morgan Chen on this',
        mentions: ['u-2'],
      });
    });

    expect(await screen.findByText(/Checking/i)).toBeInTheDocument();

    // Edit comment
    await user.click(screen.getByLabelText('Edit comment'));
    const editBox = screen.getByLabelText('Edit comment body');
    await user.clear(editBox);
    await user.type(editBox, 'Updated comment');
    await user.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('ws-1', 'task-1', 'c-1', {
        body: 'Updated comment',
      });
    });
    expect(await screen.findByText('edited')).toBeInTheDocument();

    // Delete comment with confirmation
    await user.click(screen.getByLabelText('Delete comment'));
    await user.click(screen.getByRole('button', { name: 'Delete Comment' }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('ws-1', 'task-1', 'c-1');
    });
  });

  it('enforces viewer read-only restrictions and handles API error + retry', async () => {
    const user = userEvent.setup();
    vi.spyOn(commentApi, 'listCommentsApi')
      .mockRejectedValueOnce(new Error('Forbidden access'))
      .mockResolvedValue({ comments: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1 } });

    renderThread('task-1', 'viewer');

    expect(await screen.findByText('Unable to load comments')).toBeInTheDocument();
    expect(
      screen.getByText(/Viewers have read-only access/i)
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Add a comment')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No comments yet')).toBeInTheDocument();
  });

  it('avoids stale comments when switching between tasks', async () => {
    vi.spyOn(commentApi, 'listCommentsApi').mockImplementation(async (_ws, taskId) => ({
      comments: [
        {
          _id: `c-${taskId}`,
          body: `Comment for ${taskId}`,
          mentions: [],
          isEdited: false,
          createdAt: new Date().toISOString(),
          authorId: { _id: 'u-1', name: 'Alex Rivera' },
        },
      ],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    }));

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

    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue([
      { _id: 'ws-1', name: 'Alpha WS', role: 'owner', memberCount: 1 },
    ]);
    vi.spyOn(workspaceApi, 'getWorkspaceApi').mockResolvedValue({
      _id: 'ws-1',
      name: 'Alpha WS',
      role: 'owner',
      memberCount: 1,
    });
    vi.spyOn(workspaceApi, 'listWorkspaceMembersApi').mockResolvedValue({
      members: [],
      meta: { page: 1, limit: 100, total: 0, totalPages: 1 },
    });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ThemeProvider>
            <ToastProvider>
              <AuthContext.Provider value={authValue}>
                <WorkspaceProvider>
                  <CommentThread taskId="task-A" />
                </WorkspaceProvider>
              </AuthContext.Provider>
            </ToastProvider>
          </ThemeProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('Comment for task-A')).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ThemeProvider>
            <ToastProvider>
              <AuthContext.Provider value={authValue}>
                <WorkspaceProvider>
                  <CommentThread taskId="task-B" />
                </WorkspaceProvider>
              </AuthContext.Provider>
            </ToastProvider>
          </ThemeProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText('Comment for task-B')).toBeInTheDocument();
    expect(screen.queryByText('Comment for task-A')).not.toBeInTheDocument();
  });
});
