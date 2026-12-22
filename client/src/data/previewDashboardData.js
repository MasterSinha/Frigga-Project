/**
 * Temporary UI preview data for the NEXUS Dashboard shell.
 * Will be replaced by live TanStack Query + Axios API hooks in Modules 2-7.
 */
export const PREVIEW_WORKSPACES = [
  { id: 'ws-1', name: 'Frigga Cloud Labs', role: 'Owner' },
  { id: 'ws-2', name: 'Nexus Core Platform', role: 'Admin' },
];

export const PREVIEW_USER = {
  name: 'Alex Rivera',
  email: 'alex.rivera@friggacloud.dev',
  role: 'Owner',
};

export const PREVIEW_STATS = [
  {
    id: 'total-projects',
    label: 'Total Projects',
    value: '8',
    change: '+2 this month',
    tone: 'accent',
  },
  {
    id: 'active-projects',
    label: 'Active Projects',
    value: '5',
    change: '3 on schedule',
    tone: 'info',
  },
  {
    id: 'completed-tasks',
    label: 'Completed Tasks',
    value: '42',
    change: '76% completion rate',
    tone: 'success',
  },
  {
    id: 'overdue-tasks',
    label: 'Overdue Tasks',
    value: '3',
    change: 'Needs attention',
    tone: 'danger',
  },
];

export const PREVIEW_RECENT_PROJECTS = [
  {
    id: 'p-1',
    name: 'Auth & Refresh Token Engine',
    status: 'active',
    priority: 'urgent',
    dueDate: 'Dec 28, 2026',
    progress: 85,
    owner: 'Alex Rivera',
  },
  {
    id: 'p-2',
    name: 'Multi-Tenant Workspace RBAC',
    status: 'active',
    priority: 'high',
    dueDate: 'Jan 04, 2027',
    progress: 70,
    owner: 'Morgan Chen',
  },
  {
    id: 'p-3',
    name: 'Kanban Drag & Drop Workflow',
    status: 'planning',
    priority: 'medium',
    dueDate: 'Jan 12, 2027',
    progress: 35,
    owner: 'Samira Patel',
  },
  {
    id: 'p-4',
    name: 'Analytics & Audit Pipeline',
    status: 'completed',
    priority: 'low',
    dueDate: 'Dec 18, 2026',
    progress: 100,
    owner: 'Alex Rivera',
  },
];

export const PREVIEW_TASK_ACTIVITY = [
  {
    id: 'a-1',
    actor: 'Alex Rivera',
    action: 'moved',
    target: 'Implement atomic refresh token rotation',
    meta: 'Review -> Done',
    time: '14m ago',
  },
  {
    id: 'a-2',
    actor: 'Morgan Chen',
    action: 'assigned',
    target: 'Enforce cross-workspace IDOR guards',
    meta: 'High priority',
    time: '1h ago',
  },
  {
    id: 'a-3',
    actor: 'Samira Patel',
    action: 'created',
    target: 'Design Kanban column persistence',
    meta: 'Todo',
    time: '3h ago',
  },
  {
    id: 'a-4',
    actor: 'Alex Rivera',
    action: 'updated',
    target: 'Configure Helmet & CORS allowlist',
    meta: 'Completed',
    time: 'Yesterday',
  },
];
