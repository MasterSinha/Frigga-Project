import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../../context/ThemeContext';
import { AuthProvider } from '../../../context/AuthContext';
import { ToastProvider } from '../../../components/ui';
import App from '../../../App';
import * as workspaceApi from '../../../api/workspace.api';
import * as projectApi from '../../../api/project.api';
import * as taskApi from '../../../api/task.api';
import * as notificationApi from '../../../api/notification.api';
import * as auditApi from '../../../api/audit.api';
import {
  apiClient,
  refreshClient,
  setAuthCallbacks,
} from '../../../api/axios';
import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
} from '../../../api/tokenStore';
import * as authApi from '../../../api/auth.api';

function renderWithAuth(initialRoute = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <App />
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Frontend Module 2: API Client & Authentication', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearAccessToken();
    localStorage.clear();
    sessionStorage.clear();
    setAuthCallbacks({});
    vi.spyOn(workspaceApi, 'listWorkspacesApi').mockResolvedValue([
      { _id: 'ws-1', name: 'Frigga Cloud Labs', slug: 'frigga-cloud-labs', role: 'owner', memberCount: 1 },
    ]);
    vi.spyOn(workspaceApi, 'getWorkspaceApi').mockResolvedValue({
      _id: 'ws-1',
      name: 'Frigga Cloud Labs',
      slug: 'frigga-cloud-labs',
      role: 'owner',
      memberCount: 1,
    });
    vi.spyOn(projectApi, 'listProjectsApi').mockResolvedValue({
      projects: [],
      meta: { page: 1, limit: 5, total: 0, totalPages: 1 },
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

  it('redirects unauthenticated users from protected routes to /login without flashing dashboard', async () => {
    vi.spyOn(authApi, 'refreshApi').mockRejectedValue(new Error('No cookie'));

    renderWithAuth('/');

    expect(screen.getByText(/Verifying session/i)).toBeInTheDocument();
    expect(screen.queryByText(/Welcome back/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in to OrbitFlow/i })).toBeInTheDocument();
    });
  });

  it('bootstraps session via /auth/refresh and /auth/me and keeps token in memory only', async () => {
    vi.spyOn(authApi, 'refreshApi').mockResolvedValue({
      accessToken: 'mem-access-token',
      user: { _id: 'u1', name: 'Alex Rivera', email: 'alex@nexus.dev' },
    });
    vi.spyOn(authApi, 'getMeApi').mockResolvedValue({
      user: { _id: 'u1', name: 'Alex Rivera', email: 'alex@nexus.dev' },
    });

    renderWithAuth('/');

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Alex/i)).toBeInTheDocument();
    });

    expect(getAccessToken()).toBe('mem-access-token');
    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(sessionStorage.getItem('accessToken')).toBeNull();
    expect(Object.keys(localStorage)).not.toContain('token');
    expect(Object.keys(sessionStorage)).toHaveLength(0);
  });

  it('validates login fields, handles API error, and logs in successfully', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'refreshApi').mockRejectedValue(new Error('No cookie'));
    const loginSpy = vi
      .spyOn(authApi, 'loginApi')
      .mockRejectedValueOnce(new Error('Invalid email or password'))
      .mockResolvedValueOnce({
        accessToken: 'login-jwt-token',
        user: { _id: 'u1', name: 'Morgan Chen', email: 'morgan@nexus.dev' },
      });

    renderWithAuth('/login');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in to OrbitFlow/i })).toBeInTheDocument();
    });

    // Submit empty form -> Zod validation errors
    await user.click(screen.getByRole('button', { name: /^Sign in$/i }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();

    // Failed login -> server error shown
    await user.type(screen.getByLabelText(/Email address/i), 'morgan@nexus.dev');
    await user.type(screen.getByLabelText(/^Password$/i), 'WrongPass1');
    await user.click(screen.getByRole('button', { name: /^Sign in$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid email or password'
    );

    // Successful login -> navigates to dashboard
    await user.clear(screen.getByLabelText(/^Password$/i));
    await user.type(screen.getByLabelText(/^Password$/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Morgan/i)).toBeInTheDocument();
    });

    expect(loginSpy).toHaveBeenCalledTimes(2);
    expect(getAccessToken()).toBe('login-jwt-token');
    expect(sessionStorage.length).toBe(0);
  });

  it('validates registration fields and registers a new user', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'refreshApi').mockRejectedValue(new Error('No cookie'));
    vi.spyOn(authApi, 'registerApi').mockResolvedValue({
      accessToken: 'reg-jwt-token',
      user: { _id: 'u2', name: 'Samira Patel', email: 'samira@nexus.dev' },
    });

    renderWithAuth('/register');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Create your OrbitFlow account/i })
      ).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Full name/i), 'Samira Patel');
    await user.type(screen.getByLabelText(/Work email/i), 'samira@nexus.dev');
    await user.type(screen.getByLabelText(/^Password$/i), 'weak');
    await user.type(screen.getByLabelText(/Confirm password/i), 'different');
    await user.click(screen.getByRole('button', { name: /Create account/i }));

    expect(
      await screen.findByText(/Password must be at least 8 characters/i)
    ).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/^Password$/i));
    await user.clear(screen.getByLabelText(/Confirm password/i));
    await user.type(screen.getByLabelText(/^Password$/i), 'Password123');
    await user.type(screen.getByLabelText(/Confirm password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /Create account/i }));

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Samira/i)).toBeInTheDocument();
    });
    expect(getAccessToken()).toBe('reg-jwt-token');
  });

  it('logs out, clears in-memory token, and returns to /login', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'refreshApi').mockResolvedValue({
      accessToken: 'active-token',
      user: { _id: 'u1', name: 'Alex Rivera', email: 'alex@nexus.dev' },
    });
    vi.spyOn(authApi, 'getMeApi').mockResolvedValue({
      user: { _id: 'u1', name: 'Alex Rivera', email: 'alex@nexus.dev' },
    });
    const logoutSpy = vi.spyOn(authApi, 'logoutApi').mockResolvedValue({
      success: true,
    });

    renderWithAuth('/');

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Alex/i)).toBeInTheDocument();
    });

    await user.click(screen.getByLabelText('User profile menu'));
    await user.click(screen.getByRole('menuitem', { name: /Sign out/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in to OrbitFlow/i })).toBeInTheDocument();
    });
    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
  });

  it('shares one single-flight refresh request across concurrent 401 responses and prevents infinite loops', async () => {
    setAccessToken('expired-token');

    const refreshSpy = vi.spyOn(refreshClient, 'post').mockResolvedValue({
      data: {
        success: true,
        data: {
          accessToken: 'fresh-token',
          user: { _id: 'u1', name: 'Alex' },
        },
      },
    });

    let callCount = 0;
    apiClient.defaults.adapter = async (config) => {
      callCount += 1;
      if (config.headers.Authorization === 'Bearer expired-token') {
        const err = new Error('Token expired');
        err.config = config;
        err.response = {
          status: 401,
          data: { message: 'Expired', error: { code: 'TOKEN_EXPIRED' } },
        };
        throw err;
      }
      return {
        status: 200,
        data: { ok: true, url: config.url },
        headers: {},
        config,
      };
    };

    const [res1, res2] = await Promise.all([
      apiClient.get('/workspaces'),
      apiClient.get('/notifications'),
    ]);

    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(callCount).toBe(4);
    expect(res1.data.ok).toBe(true);
    expect(res2.data.ok).toBe(true);
    expect(getAccessToken()).toBe('fresh-token');

    // Prevent infinite refresh loop if retried request also returns 401
    apiClient.defaults.adapter = async (config) => {
      const err = new Error('Still unauthorized');
      err.config = config;
      err.response = {
        status: 401,
        data: { message: 'Unauthorized', error: { code: 'UNAUTHORIZED' } },
      };
      throw err;
    };

    await expect(apiClient.get('/workspaces')).rejects.toThrow();
    expect(refreshSpy).toHaveBeenCalledTimes(2);
  });

  it('clears in-memory token and triggers onAuthFailure when refresh fails', async () => {
    setAccessToken('stale-token');
    const onAuthFailure = vi.fn();
    setAuthCallbacks({ onAuthFailure });

    vi.spyOn(refreshClient, 'post').mockRejectedValue({
      response: {
        status: 401,
        data: { message: 'Refresh token reused', error: { code: 'REFRESH_TOKEN_REUSED' } },
      },
    });

    apiClient.defaults.adapter = async (config) => {
      const err = new Error('Expired');
      err.config = config;
      err.response = {
        status: 401,
        data: { message: 'Expired', error: { code: 'TOKEN_EXPIRED' } },
      };
      throw err;
    };

    await expect(apiClient.get('/workspaces')).rejects.toThrow(
      'Refresh token reused'
    );
    expect(getAccessToken()).toBeNull();
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
  });
});
