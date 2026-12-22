const request = require('supertest');
const { app } = require('../src/app');
const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const User = require('../src/models/User');
const RefreshToken = require('../src/models/RefreshToken');
const Workspace = require('../src/models/Workspace');
const { WorkspaceMember } = require('../src/models/WorkspaceMember');
const { Project } = require('../src/models/Project');
const { Task } = require('../src/models/Task');
const Comment = require('../src/models/Comment');
const { Notification } = require('../src/models/Notification');
const { NotificationOutbox } = require('../src/models/NotificationOutbox');
const { AuditLog } = require('../src/models/AuditLog');
const auditService = require('../src/services/audit.service');

async function registerAndLogin(name, email) {
  const res = await request(app).post('/api/v1/auth/register').send({
    name,
    email,
    password: 'Password123',
  });
  return {
    user: res.body.data.user,
    token: res.body.data.accessToken,
  };
}

describe('Module 12 (Phase 5): Audit Logs & Workspace Analytics', () => {
  beforeAll(async () => {
    await connectDB(env.mongodbTestUri);
    await Promise.all([
      User.syncIndexes(),
      RefreshToken.syncIndexes(),
      Workspace.syncIndexes(),
      WorkspaceMember.syncIndexes(),
      Project.syncIndexes(),
      Task.syncIndexes(),
      Comment.syncIndexes(),
      Notification.syncIndexes(),
      NotificationOutbox.syncIndexes(),
      AuditLog.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    await Promise.all([
      User.deleteMany({}),
      RefreshToken.deleteMany({}),
      Workspace.deleteMany({}),
      WorkspaceMember.deleteMany({}),
      Project.deleteMany({}),
      Task.deleteMany({}),
      Comment.deleteMany({}),
      Notification.deleteMany({}),
      NotificationOutbox.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await Promise.all([
      User.deleteMany({}),
      RefreshToken.deleteMany({}),
      Workspace.deleteMany({}),
      WorkspaceMember.deleteMany({}),
      Project.deleteMany({}),
      Task.deleteMany({}),
      Comment.deleteMany({}),
      Notification.deleteMany({}),
      NotificationOutbox.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
    await disconnectDB();
  });

  async function setupEnv() {
    const owner = await registerAndLogin('Owner', 'owner@nexus.dev');
    const admin = await registerAndLogin('Admin', 'admin@nexus.dev');
    const member = await registerAndLogin('Member', 'member@nexus.dev');
    const viewer = await registerAndLogin('Viewer', 'viewer@nexus.dev');
    const outsider = await registerAndLogin('Outsider', 'outsider@nexus.dev');

    const ws1Id = (
      await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Audit & Analytics WS' })
    ).body.data.workspace._id;

    const ws2Id = (
      await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${outsider.token}`)
        .send({ name: 'Isolated WS 2' })
    ).body.data.workspace._id;

    await Promise.all([
      request(app)
        .post(`/api/v1/workspaces/${ws1Id}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'admin@nexus.dev', role: 'admin' }),
      request(app)
        .post(`/api/v1/workspaces/${ws1Id}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'member@nexus.dev', role: 'member' }),
      request(app)
        .post(`/api/v1/workspaces/${ws1Id}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'viewer@nexus.dev', role: 'viewer' }),
    ]);

    return { ws1Id, ws2Id, owner, admin, member, viewer, outsider };
  }

  it('records audit events across workspace, member, project, task, and comment operations with RBAC and filtering', async () => {
    const { ws1Id, ws2Id, owner, admin, member, viewer, outsider } =
      await setupEnv();

    // Update workspace
    await request(app)
      .patch(`/api/v1/workspaces/${ws1Id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ description: 'Updated desc' });

    // Create & update project
    const projId = (
      await request(app)
        .post(`/api/v1/workspaces/${ws1Id}/projects`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Audit Project' })
    ).body.data.project._id;

    // Create, update status, reorder task
    const taskId = (
      await request(app)
        .post(`/api/v1/workspaces/${ws1Id}/projects/${projId}/tasks`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Audit Task' })
    ).body.data.task._id;

    await request(app)
      .patch(`/api/v1/workspaces/${ws1Id}/projects/${projId}/tasks/reorder`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ taskId, targetStatus: 'in_progress', targetPosition: 0 });

    // Create & edit comment
    const commentId = (
      await request(app)
        .post(`/api/v1/workspaces/${ws1Id}/tasks/${taskId}/comments`)
        .set('Authorization', `Bearer ${member.token}`)
        .send({ body: 'Audit comment' })
    ).body.data.comment._id;

    await request(app)
      .patch(`/api/v1/workspaces/${ws1Id}/tasks/${taskId}/comments/${commentId}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ body: 'Audit comment edited' });

    // Member & Viewer denied -> 403
    const memberRes = await request(app)
      .get(`/api/v1/workspaces/${ws1Id}/audit-logs`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(memberRes.status).toBe(403);

    const viewerRes = await request(app)
      .get(`/api/v1/workspaces/${ws1Id}/audit-logs`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(viewerRes.status).toBe(403);

    // Owner & Admin allowed, with pagination & entityType/action filtering
    const adminRes = await request(app)
      .get(`/api/v1/workspaces/${ws1Id}/audit-logs?page=1&limit=20`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminRes.status).toBe(200);
    const actions = adminRes.body.data.logs.map((l) => l.action);
    expect(actions).toContain('workspace.created');
    expect(actions).toContain('workspace.updated');
    expect(actions).toContain('member.added');
    expect(actions).toContain('project.created');
    expect(actions).toContain('task.created');
    expect(actions).toContain('task.reordered');
    expect(actions).toContain('comment.created');
    expect(actions).toContain('comment.updated');

    const filtered = await request(app)
      .get(`/api/v1/workspaces/${ws1Id}/audit-logs?entityType=task&action=task.reordered`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.logs).toHaveLength(1);
    expect(filtered.body.data.logs[0].action).toBe('task.reordered');

    // Cross-workspace isolation: ws2 logs contain only ws2 events
    const ws2Logs = await request(app)
      .get(`/api/v1/workspaces/${ws2Id}/audit-logs`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(ws2Logs.body.data.logs).toHaveLength(1);
    expect(ws2Logs.body.data.logs[0].action).toBe('workspace.created');
  });

  it('sanitizes sensitive metadata, deduplicates retries, and never breaks primary operations on audit failure', async () => {
    const { ws1Id, owner } = await setupEnv();

    // Metadata sanitization + dedupeKey idempotency
    await auditService.recordAuditEvent({
      workspaceId: ws1Id,
      actorId: owner.user._id,
      action: 'custom.test',
      entityType: 'workspace',
      entityId: ws1Id,
      metadata: { password: 'secret', accessToken: 'jwt', safe: 'ok' },
      dedupeKey: 'dedupe-audit-1',
    });
    await auditService.recordAuditEvent({
      workspaceId: ws1Id,
      actorId: owner.user._id,
      action: 'custom.test',
      entityType: 'workspace',
      entityId: ws1Id,
      metadata: { safe: 'duplicate' },
      dedupeKey: 'dedupe-audit-1',
    });

    const saved = await AuditLog.find({
      workspaceId: ws1Id,
      action: 'custom.test',
    }).lean();
    expect(saved).toHaveLength(1);
    expect(saved[0].metadata.password).toBe('[REDACTED]');
    expect(saved[0].metadata.accessToken).toBe('[REDACTED]');
    expect(saved[0].metadata.safe).toBe('ok');

    // Audit DB failure does not fail primary project creation
    vi.spyOn(AuditLog, 'create').mockRejectedValueOnce(
      new Error('Audit DB unavailable')
    );
    const projRes = await request(app)
      .post(`/api/v1/workspaces/${ws1Id}/projects`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Resilient Project' });
    expect(projRes.status).toBe(201);
  });

  it('computes accurate workspace analytics across empty and populated datasets with strict isolation', async () => {
    const { ws1Id, ws2Id, owner, member, outsider } = await setupEnv();

    // Empty workspace analytics (zero denominators)
    const emptyAnalytics = await request(app)
      .get(`/api/v1/workspaces/${ws2Id}/analytics`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(emptyAnalytics.status).toBe(200);
    expect(emptyAnalytics.body.data.analytics.summary).toEqual({
      totalProjects: 0,
      activeProjects: 0,
      totalTasks: 0,
      completedTasks: 0,
      pendingTasks: 0,
      overdueTasks: 0,
      completionRate: 0,
    });
    expect(emptyAnalytics.body.data.analytics.unassignedTasks).toBe(0);

    // Populate ws1 with 2 projects (1 active, 1 planning) and 4 tasks
    const p1 = (
      await request(app)
        .post(`/api/v1/workspaces/${ws1Id}/projects`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Project One', status: 'active' })
    ).body.data.project._id;

    const p2 = (
      await request(app)
        .post(`/api/v1/workspaces/${ws1Id}/projects`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Project Two', status: 'planning' })
    ).body.data.project._id;

    // 2 tasks in p1: 1 done (assigned to member), 1 overdue todo (unassigned)
    await request(app)
      .post(`/api/v1/workspaces/${ws1Id}/projects/${p1}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Done Task',
        status: 'done',
        priority: 'high',
        assignedTo: member.user._id,
        dueDate: '2020-01-01', // Done tasks are NOT overdue
      });

    await request(app)
      .post(`/api/v1/workspaces/${ws1Id}/projects/${p1}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Overdue Task',
        status: 'todo',
        priority: 'urgent',
        dueDate: '2020-01-01', // Unassigned & overdue
      });

    // 1 task in p2: in_progress (assigned to member)
    await request(app)
      .post(`/api/v1/workspaces/${ws1Id}/projects/${p2}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Active Task',
        status: 'in_progress',
        priority: 'medium',
        assignedTo: member.user._id,
        dueDate: '2028-01-01',
      });

    const res = await request(app)
      .get(`/api/v1/workspaces/${ws1Id}/analytics`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(res.status).toBe(200);
    const analytics = res.body.data.analytics;

    expect(analytics.summary).toEqual({
      totalProjects: 2,
      activeProjects: 1,
      totalTasks: 3,
      completedTasks: 1,
      pendingTasks: 2,
      overdueTasks: 1,
      completionRate: 33.3,
    });
    expect(analytics.unassignedTasks).toBe(1);
    expect(analytics.completedVsPending).toEqual({ completed: 1, pending: 2 });

    const p1Stats = analytics.projectCompletion.find(
      (p) => String(p.projectId) === p1
    );
    expect(p1Stats.completionRate).toBe(50);

    const memberStats = analytics.teamProductivity.find(
      (m) => String(m.userId) === member.user._id
    );
    expect(memberStats.assignedTasks).toBe(2);
    expect(memberStats.completedTasks).toBe(1);
    expect(memberStats.completionRate).toBe(50);

    // Unauthorized outsider & invalid workspaceId
    const unauth = await request(app)
      .get(`/api/v1/workspaces/${ws1Id}/analytics`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(unauth.status).toBe(403);

    const badId = await request(app)
      .get('/api/v1/workspaces/invalid-id/analytics')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(badId.status).toBe(400);
  });
});
