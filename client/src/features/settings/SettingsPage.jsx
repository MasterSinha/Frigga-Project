import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Laptop,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
  useToast,
} from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { queryKeys } from '../../api/queryKeys';
import {
  getSessionsApi,
  revokeAllSessionsApi,
  revokeSessionApi,
} from '../../api/auth.api';
import { changePasswordApi, updateProfileApi } from '../../api/user.api';
import { WorkspaceSettingsPage } from '../workspaces/WorkspaceSettingsPage';

const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must not exceed 80 characters'),
  jobTitle: z
    .string()
    .trim()
    .max(80, 'Job title must not exceed 80 characters')
    .optional()
    .default(''),
  emailNotifications: z.boolean().default(true),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Z]/, 'Must include at least one uppercase letter')
      .regex(/[a-z]/, 'Must include at least one lowercase letter')
      .regex(/[0-9]/, 'Must include at least one number'),
    confirmNewPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((d) => d.newPassword === d.confirmNewPassword, {
    message: 'Passwords do not match',
    path: ['confirmNewPassword'],
  });

function formatTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function SettingsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user, updateUser, clearSession } = useAuth();
  const { theme, setTheme } = useTheme();

  const [tab, setTab] = useState('profile');
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revokeAllOpen, setRevokeAllOpen] = useState(false);

  // Profile form
  const profileForm = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || '',
      jobTitle: user?.jobTitle || '',
      emailNotifications: user?.preferences?.emailNotifications ?? true,
    },
  });

  useEffect(() => {
    if (user) {
      profileForm.reset({
        name: user.name || '',
        jobTitle: user.jobTitle || '',
        emailNotifications: user.preferences?.emailNotifications ?? true,
      });
    }
  }, [user, profileForm]);

  const profileMutation = useMutation({
    mutationFn: updateProfileApi,
    onSuccess: (updatedUser) => {
      updateUser?.(updatedUser);
      toast.success('Profile updated');
    },
    onError: (err) => {
      toast.error(err?.message || 'Failed to update profile');
    },
  });

  // Password form
  const passwordForm = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmNewPassword: '',
    },
  });

  const passwordMutation = useMutation({
    mutationFn: changePasswordApi,
    onSuccess: () => {
      toast.success('Password updated. Please sign in again.');
      clearSession();
    },
    onError: (err) => {
      toast.error(err?.message || 'Failed to update password');
    },
  });

  // Active sessions
  const sessionsQuery = useQuery({
    queryKey: queryKeys.auth.sessions,
    queryFn: getSessionsApi,
    enabled: tab === 'sessions',
  });

  const revokeOneMutation = useMutation({
    mutationFn: revokeSessionApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.sessions });
      toast.success('Session revoked');
      setRevokeTarget(null);
    },
    onError: (err) => {
      toast.error(err?.message || 'Failed to revoke session');
    },
  });

  const revokeAllMutation = useMutation({
    mutationFn: revokeAllSessionsApi,
    onSuccess: () => {
      toast.success('All sessions revoked. Please sign in again.');
      setRevokeAllOpen(false);
      clearSession();
    },
    onError: (err) => {
      toast.error(err?.message || 'Failed to revoke sessions');
    },
  });

  const sessions = sessionsQuery.data?.sessions || [];

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Settings
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Manage your account profile, security sessions, and workspace configuration.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          {[
            { id: 'profile', label: 'Profile & Security' },
            { id: 'sessions', label: 'Active Sessions' },
            { id: 'workspace', label: 'Workspace' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[var(--accent-soft)] text-indigo-500'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'profile' && (
        <div className="grid max-w-3xl grid-cols-1 gap-6">
          {/* Profile Information */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
              <User className="h-4 w-4 text-indigo-500" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Profile Information
              </h3>
            </div>

            <form
              onSubmit={profileForm.handleSubmit((values) =>
                profileMutation.mutate({
                  name: values.name,
                  jobTitle: values.jobTitle,
                  preferences: {
                    theme,
                    emailNotifications: values.emailNotifications,
                  },
                })
              )}
              className="mt-4 space-y-4"
              noValidate
            >
              <Input
                label="Display name"
                error={profileForm.formState.errors.name?.message}
                {...profileForm.register('name')}
              />

              <Input
                label="Email address"
                value={user?.email || ''}
                disabled
                hint="Account email cannot be changed here."
              />

              <Input
                label="Job title"
                placeholder="e.g. Software Developer"
                error={profileForm.formState.errors.jobTitle?.message}
                {...profileForm.register('jobTitle')}
              />

              <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    Interface Theme
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Switch between dark and light appearance
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant={theme === 'light' ? 'primary' : 'ghost'}
                    size="sm"
                    onClick={() => setTheme('light')}
                  >
                    <Sun className="h-3.5 w-3.5" />
                    Light
                  </Button>
                  <Button
                    variant={theme === 'dark' ? 'primary' : 'ghost'}
                    size="sm"
                    onClick={() => setTheme('dark')}
                  >
                    <Moon className="h-3.5 w-3.5" />
                    Dark
                  </Button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-[var(--border-subtle)] accent-indigo-600"
                  {...profileForm.register('emailNotifications')}
                />
                <span>Receive email notification digests (preference)</span>
              </label>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  loading={profileMutation.isPending}
                  disabled={profileMutation.isPending}
                >
                  Save Profile
                </Button>
              </div>
            </form>
          </section>

          {/* Change Password */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
              <Lock className="h-4 w-4 text-indigo-500" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Change Password
              </h3>
            </div>

            <form
              onSubmit={passwordForm.handleSubmit((values) =>
                passwordMutation.mutate({
                  currentPassword: values.currentPassword,
                  newPassword: values.newPassword,
                })
              )}
              className="mt-4 space-y-4"
              noValidate
            >
              <Input
                label="Current password"
                type="password"
                autoComplete="current-password"
                error={passwordForm.formState.errors.currentPassword?.message}
                {...passwordForm.register('currentPassword')}
              />
              <Input
                label="New password"
                type="password"
                autoComplete="new-password"
                error={passwordForm.formState.errors.newPassword?.message}
                {...passwordForm.register('newPassword')}
              />
              <Input
                label="Confirm new password"
                type="password"
                autoComplete="new-password"
                error={passwordForm.formState.errors.confirmNewPassword?.message}
                {...passwordForm.register('confirmNewPassword')}
              />

              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  loading={passwordMutation.isPending}
                  disabled={passwordMutation.isPending}
                >
                  Update Password
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}

      {tab === 'sessions' && (
        <section className="max-w-3xl space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Active Sessions
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Devices currently signed in to your OrbitFlow account.
              </p>
            </div>
            {sessions.length > 0 && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setRevokeAllOpen(true)}
              >
                Revoke All Sessions
              </Button>
            )}
          </div>

          {sessionsQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : sessionsQuery.isError ? (
            <ErrorState
              title="Unable to load sessions"
              message={sessionsQuery.error?.message}
              onRetry={sessionsQuery.refetch}
            />
          ) : sessions.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="No active sessions"
              description="No active refresh sessions were found."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Laptop className="mt-0.5 h-4 w-4 text-[var(--text-muted)] shrink-0" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {session.userAgent || 'Browser Session'}
                        </span>
                        {session.isCurrent && (
                          <Badge variant="success">Current session</Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        IP: {session.ipAddress || 'Unknown'} · Started{' '}
                        {formatTime(session.createdAt)} · Expires{' '}
                        {formatTime(session.expiresAt)}
                      </p>
                    </div>
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setRevokeTarget(session)}
                    className="text-rose-500 hover:bg-rose-500/10 self-start sm:self-center"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Revoke
                  </Button>
                </div>
              ))}
            </div>
          )}

          <ConfirmDialog
            open={Boolean(revokeTarget)}
            onClose={() => setRevokeTarget(null)}
            onConfirm={() => revokeOneMutation.mutate(revokeTarget.id)}
            title="Revoke Session"
            description="This will immediately sign out that device and invalidate its refresh token family."
            confirmLabel="Revoke Session"
            loading={revokeOneMutation.isPending}
          />

          <ConfirmDialog
            open={revokeAllOpen}
            onClose={() => setRevokeAllOpen(false)}
            onConfirm={() => revokeAllMutation.mutate()}
            title="Revoke All Sessions"
            description="You will be signed out of all devices, including this current session."
            confirmLabel="Revoke All"
            loading={revokeAllMutation.isPending}
          />
        </section>
      )}

      {tab === 'workspace' && <WorkspaceSettingsPage />}
    </div>
  );
}
