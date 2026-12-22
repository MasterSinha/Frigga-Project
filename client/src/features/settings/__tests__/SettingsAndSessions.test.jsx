import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../../context/ThemeContext';
import { AuthContext, AUTH_STATUS } from '../../../context/AuthContext';
import { WorkspaceProvider } from '../../../context/WorkspaceContext';
import { ToastProvider } from '../../../components/ui';
import { SettingsPage } from '../SettingsPage';
import * as workspaceApi from '../../../api/workspace.api';
import * as authApi from '../../../api/auth.api';
import * as userApi from '../../../api/user.api';

function renderSettings() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const clearSession = vi.fn();
  const updateUser = vi.fn();

  const authValue = {
    user: {
      _id: 'u-1',
      name: 'Alex Rivera',
      email: 'alex@nexus.dev',
      jobTitle: 'Developer',
      preferences: { theme: 'dark', emailNotifications: true },
    },
    status: AUTH_STATUS.AUTHENTICATED,
    isInitializing: false,
    isAuthenticated: true,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    clearSession,
    updateUser,
  };

  vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue([
    { _id: 'ws-1', name: 'Alpha WS', slug: 'alpha-ws', role: 'owner', memberCount: 1 },
  ]);
  vi.spyOn(workspaceApi, 'getWorkspaceApi').mockResolvedValue({
    _id: 'ws-1',
    name: 'Alpha WS',
    slug: 'alpha-ws',
    role: 'owner',
    memberCount: 1,
  });

  return {
    clearSession,
    updateUser,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ThemeProvider>
            <ToastProvider>
              <AuthContext.Provider value={authValue}>
                <WorkspaceProvider>
                  <SettingsPage />
                </WorkspaceProvider>
              </AuthContext.Provider>
            </ToastProvider>
          </ThemeProvider>
        </MemoryRouter>
      </QueryClientProvider>
    ),
  };
}

describe('Frontend Phase 6: Settings & Active Sessions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('updates profile and changes password (clearing session on password change)', async () => {
    const user = userEvent.setup();
    const updateProfileSpy = vi
      .spyOn(userApi, 'updateProfileApi')
      .mockResolvedValue({
        _id: 'u-1',
        name: 'Alex R.',
        email: 'alex@nexus.dev',
        jobTitle: 'Staff Engineer',
      });
    const changePasswordSpy = vi
      .spyOn(userApi, 'changePasswordApi')
      .mockResolvedValue({ success: true });

    const { clearSession, updateUser } = renderSettings();

    const nameInput = screen.getByLabelText('Display name');
    await user.clear(nameInput);
    await user.type(nameInput, 'Alex R.');
    await user.click(screen.getByRole('button', { name: /Save Profile/i }));

    await waitFor(() => {
      expect(updateProfileSpy).toHaveBeenCalled();
      expect(updateUser).toHaveBeenCalled();
    });

    await user.type(screen.getByLabelText('Current password'), 'Password123');
    await user.type(screen.getByLabelText('New password'), 'NewPassword123');
    await user.type(screen.getByLabelText('Confirm new password'), 'NewPassword123');
    await user.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => {
      expect(changePasswordSpy).toHaveBeenCalledWith(
        { currentPassword: 'Password123', newPassword: 'NewPassword123' },
        expect.anything()
      );
      expect(clearSession).toHaveBeenCalledTimes(1);
    });
  });

  it('lists active sessions without secrets and supports individual & bulk revocation', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'getSessionsApi').mockResolvedValue({
      sessions: [
        {
          id: 's-1',
          familyId: 'f-1',
          userAgent: 'Chrome/130 Windows',
          ipAddress: '127.0.0.1',
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 86400000).toISOString(),
          isCurrent: true,
        },
        {
          id: 's-2',
          familyId: 'f-2',
          userAgent: 'Firefox/128 Linux',
          ipAddress: '10.0.0.5',
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 86400000).toISOString(),
          isCurrent: false,
        },
      ],
    });
    const revokeOneSpy = vi
      .spyOn(authApi, 'revokeSessionApi')
      .mockResolvedValue({ success: true });
    const revokeAllSpy = vi
      .spyOn(authApi, 'revokeAllSessionsApi')
      .mockResolvedValue({ revokedCount: 1 });

    const { clearSession } = renderSettings();

    await user.click(screen.getByRole('button', { name: 'Active Sessions' }));

    expect(await screen.findByText('Chrome/130 Windows')).toBeInTheDocument();
    expect(screen.getByText('Current session')).toBeInTheDocument();
    expect(screen.getByText('Firefox/128 Linux')).toBeInTheDocument();

    // Revoke second session
    const revokeBtns = screen.getAllByRole('button', { name: /^Revoke$/i });
    await user.click(revokeBtns[1]);
    await user.click(screen.getByRole('button', { name: 'Revoke Session' }));

    await waitFor(() => {
      expect(revokeOneSpy).toHaveBeenCalledWith('s-2', expect.anything());
    });

    // Revoke all sessions
    await user.click(screen.getByRole('button', { name: /Revoke All Sessions/i }));
    await user.click(screen.getByRole('button', { name: 'Revoke All' }));

    await waitFor(() => {
      expect(revokeAllSpy).toHaveBeenCalledTimes(1);
      expect(clearSession).toHaveBeenCalledTimes(1);
    });
  });
});
