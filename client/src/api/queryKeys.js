export const queryKeys = {
  auth: {
    sessions: ['auth', 'sessions'],
  },
  workspaces: {
    all: ['workspaces'],
    detail: (workspaceId) => ['workspaces', 'detail', workspaceId],
    members: (workspaceId, params = {}) => [
      'workspaces',
      'members',
      workspaceId,
      params,
    ],
  },
  projects: {
    all: (workspaceId) => ['workspaces', workspaceId, 'projects'],
    list: (workspaceId, params = {}) => [
      'workspaces',
      workspaceId,
      'projects',
      'list',
      params,
    ],
    detail: (workspaceId, projectId) => [
      'workspaces',
      workspaceId,
      'projects',
      'detail',
      projectId,
    ],
  },
  tasks: {
    workspaceAll: (workspaceId) => ['workspaces', workspaceId, 'tasks'],
    workspaceList: (workspaceId, params = {}) => [
      'workspaces',
      workspaceId,
      'tasks',
      'list',
      params,
    ],
    projectAll: (workspaceId, projectId) => [
      'workspaces',
      workspaceId,
      'projects',
      projectId,
      'tasks',
    ],
    projectList: (workspaceId, projectId, params = {}) => [
      'workspaces',
      workspaceId,
      'projects',
      projectId,
      'tasks',
      'list',
      params,
    ],
    detail: (workspaceId, taskId) => [
      'workspaces',
      workspaceId,
      'tasks',
      'detail',
      taskId,
    ],
  },
  comments: {
    list: (workspaceId, taskId) => [
      'workspaces',
      workspaceId,
      'tasks',
      taskId,
      'comments',
    ],
  },
  notifications: {
    all: ['notifications'],
    list: (params = {}) => ['notifications', 'list', params],
  },
  auditLogs: {
    all: (workspaceId) => ['workspaces', workspaceId, 'audit-logs'],
    list: (workspaceId, params = {}) => [
      'workspaces',
      workspaceId,
      'audit-logs',
      params,
    ],
  },
  analytics: {
    workspace: (workspaceId) => ['workspaces', workspaceId, 'analytics'],
  },
};
