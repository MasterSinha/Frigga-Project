import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../../context/ThemeContext';
import { AuthContext, AUTH_STATUS } from '../../../context/AuthContext';
import { ToastProvider } from '../../../components/ui';
import App from '../../../App';
import * as workspaceApi from '../../../api/workspace.api';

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

  return {
    queryClient,
    ...render(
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
    ),
  };
}

describe('Frontend Module 3: Workspace Management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('fetches workspaces, handles deleted/missing persisted workspace gracefully, and switches with data isolation', async () => {
    const user = userEvent.setup();
    localStorage.setItem('nexus-active-workspace:u-owner', 'deleted-ws-id');

    const workspaces = [
      { _id: 'ws-1', name: 'Workspace Alpha', slug: 'ws-alpha', role: 'owner', memberCount: 2 },
      { _id: 'ws-2', name: 'Workspace Beta', slug: 'ws-beta', role: 'viewer', memberCount: 3 },
    ];

    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue(workspaces);
    const detailSpy = vi
      .spyOn(workspaceApi, 'getWorkspaceApi')
      .mockImplementation(async (id) => workspaces.find((w) => w._id === id));

    const membersSpy = vi
      .spyOn(workspaceApi, 'listWorkspaceMembersApi')
      .mockImplementation(async (id) => ({
        members:
          id === 'ws-1'
            ? [{ id: 'm1', role: 'owner', user: { _id: 'u-owner', name: 'Alex Rivera', email: 'alex@nexus.dev' } }]
            : [{ id: 'm2', role: 'viewer', user: { _id: 'u-other', name: 'Beta Member', email: 'beta@nexus.dev' } }],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      }));

    renderApp();

    // Falls back to ws-1 because deleted-ws-id is not in list
    await waitFor(() => {
      expect(screen.getByText('Workspace Alpha')).toBeInTheDocument();
    });
    expect(detailSpy).toHaveBeenCalledWith('ws-1');

    // Navigate to Team and verify ws-1 members only
    await user.click(screen.getByRole('button', { name: 'Team' }));
    expect(await screen.findByText('alex@nexus.dev')).toBeInTheDocument();
    expect(screen.queryByText('beta@nexus.dev')).not.toBeInTheDocument();

    // Switch to ws-2 -> fetches ws-2 members, isolates ws-1 data
    await user.selectOptions(screen.getByLabelText('Select workspace'), 'ws-2');
    expect(await screen.findByText('beta@nexus.dev')).toBeInTheDocument();
    expect(screen.queryByText('alex@nexus.dev')).not.toBeInTheDocument();
    expect(membersSpy).toHaveBeenCalledWith('ws-2', {});
  });

  it('creates a workspace and invalidates workspace queries', async () => {
    const user = userEvent.setup();
    const listSpy = vi
      .spyOn(workspaceApi, 'listWorkspacesApi')
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { _id: 'ws-new', name: 'Launchpad', slug: 'launchpad', role: 'owner', memberCount: 1 },
      ]);
    vi.spyOn(workspaceApi, 'getWorkspaceApi').mockResolvedValue({
      _id: 'ws-new',
      name: 'Launchpad',
      slug: 'launchpad',
      role: 'owner',
      memberCount: 1,
    });
    const createSpy = vi
      .spyOn(workspaceApi, 'createWorkspaceApi')
      .mockResolvedValue({
        workspace: { _id: 'ws-new', name: 'Launchpad', slug: 'launchpad' },
        role: 'owner',
      });

    renderApp();

    expect(await screen.findByText('No workspaces yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Create Workspace/i }));

    await user.type(screen.getByLabelText(/Workspace name/i), 'Launchpad');
    await user.click(
      screen.getAllByRole('button', { name: /Create Workspace/i }).at(-1)
    );

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalled();
      expect(createSpy.mock.calls[0][0]).toEqual({
        name: 'Launchpad',
        description: '',
      });
      expect(listSpy).toHaveBeenCalledTimes(2);
    });
  });

  it('updates workspace settings and enforces owner-only delete confirmation', async () => {
    const user = userEvent.setup();
    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue([
      { _id: 'ws-1', name: 'Alpha', slug: 'alpha', role: 'owner', memberCount: 1 },
    ]);
    vi.spyOn(workspaceApi, 'getWorkspaceApi').mockResolvedValue({
      _id: 'ws-1',
      name: 'Alpha',
      slug: 'alpha',
      description: 'Initial',
      role: 'owner',
      memberCount: 1,
    });
    const updateSpy = vi
      .spyOn(workspaceApi, 'updateWorkspaceApi')
      .mockResolvedValue({ _id: 'ws-1', name: 'Alpha Renamed', description: 'Initial' });
    const deleteSpy = vi
      .spyOn(workspaceApi, 'deleteWorkspaceApi')
      .mockResolvedValue({ deletedId: 'ws-1' });

    renderApp();
    await waitFor(() => expect(screen.getByText('Alpha')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(await screen.findByRole('button', { name: 'Workspace' }));
    const nameInput = await screen.findByLabelText(/Workspace name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Alpha Renamed');
    await user.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('ws-1', {
        name: 'Alpha Renamed',
        description: 'Initial',
      });
    });

    // Delete workspace via confirmation dialog
    await user.click(screen.getByRole('button', { name: /Delete Workspace/i }));
    await user.click(
      screen.getAllByRole('button', { name: /Delete Workspace/i }).at(-1)
    );

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('ws-1');
    });
  });

  it('enforces role-based UI permissions and protects last owner on Team page', async () => {
    const user = userEvent.setup();

    // Viewer cannot add members, edit roles, or delete workspace
    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue([
      { _id: 'ws-1', name: 'Viewer WS', slug: 'viewer-ws', role: 'viewer', memberCount: 2 },
    ]);
    vi.spyOn(workspaceApi, 'getWorkspaceApi').mockResolvedValue({
      _id: 'ws-1',
      name: 'Viewer WS',
      slug: 'viewer-ws',
      role: 'viewer',
      memberCount: 2,
    });
    vi.spyOn(workspaceApi, 'listWorkspaceMembersApi').mockResolvedValue({
      members: [
        { id: 'm1', role: 'owner', user: { _id: 'u-1', name: 'Sole Owner', email: 'owner@nexus.dev' } },
        { id: 'm2', role: 'viewer', user: { _id: 'u-owner', name: 'Alex Rivera', email: 'alex@nexus.dev' } },
      ],
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
    });

    renderApp();
    await waitFor(() => expect(screen.getByText('Viewer WS')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Team' }));
    expect(await screen.findByText('Sole Owner')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Member/i })).not.toBeInTheDocument();
    expect(screen.getByText('Protected Owner')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(await screen.findByRole('button', { name: 'Workspace' }));
    expect(await screen.findByLabelText(/Workspace name/i)).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Delete Workspace/i })).not.toBeInTheDocument();
  });

  it('displays ErrorState when workspace or member fetch fails with 403/500', async () => {
    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockRejectedValue(
      new Error('You do not have access to this workspace')
    );

    renderApp();

    expect(
      await screen.findByText('Unable to load workspaces')
    ).toBeInTheDocument();
    expect(
      screen.getByText('You do not have access to this workspace')
    ).toBeInTheDocument();
  });
});
