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
const notificationService = require('../src/services/notification.service');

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

describe('Module 10 (Phase 5): Mentions & Notifications', () => {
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
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      RefreshToken.deleteMany({}),
      Workspace.deleteMany({}),
      WorkspaceMember.deleteMany({}),
      Project.deleteMany({}),
      Task.deleteMany({}),
      Comment.deleteMany({}),
      Notification.deleteMany({}),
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
    ]);
    await disconnectDB();
  });

  async function setupEnv() {
    const owner = await registerAndLogin('Owner', 'owner@nexus.dev');
    const member1 = await registerAndLogin('Member 1', 'm1@nexus.dev');
    const member2 = await registerAndLogin('Member 2', 'm2@nexus.dev');
    const outsider = await registerAndLogin('Outsider', 'outsider@nexus.dev');

    const ws1Id = (
      await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'WS One' })
    ).body.data.workspace._id;

    const ws2Id = (
      await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${outsider.token}`)
        .send({ name: 'WS Two' })
    ).body.data.workspace._id;

    await Promise.all([
      request(app)
        .post(`/api/v1/workspaces/${ws1Id}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'm1@nexus.dev', role: 'member' }),
      request(app)
        .post(`/api/v1/workspaces/${ws1Id}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'm2@nexus.dev', role: 'member' }),
    ]);

    const projectId = (
      await request(app)
        .post(`/api/v1/workspaces/${ws1Id}/projects`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Notify Project' })
    ).body.data.project._id;

    const taskId = (
      await request(app)
        .post(`/api/v1/workspaces/${ws1Id}/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Build Notifications' })
    ).body.data.task._id;

    return { ws1Id, ws2Id, projectId, taskId, owner, member1, member2, outsider };
  }

  it('validates mentions, deduplicates IDs, excludes self-mentions, and creates mention notifications', async () => {
    const { ws1Id, taskId, owner, member1, outsider } = await setupEnv();

    // Non-member mention rejected
    const badMention = await request(app)
      .post(`/api/v1/workspaces/${ws1Id}/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        body: 'Hey @outsider',
        mentions: [outsider.user._id],
      });
    expect(badMention.status).toBe(400);
    expect(badMention.body.error.code).toBe('INVALID_MENTION');

    // Valid mentions with duplicate + self-mention
    const commentRes = await request(app)
      .post(`/api/v1/workspaces/${ws1Id}/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        body: 'Checking with @m1 and myself',
        mentions: [member1.user._id, member1.user._id, owner.user._id],
      });
    expect(commentRes.status).toBe(201);
    expect(commentRes.body.data.comment.mentions).toHaveLength(2);

    // Member1 receives 1 mention notification; Owner receives 0 self-notifications
    const m1Notifs = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${member1.token}`);
    expect(m1Notifs.status).toBe(200);
    expect(m1Notifs.body.data.notifications).toHaveLength(1);
    expect(m1Notifs.body.data.notifications[0].type).toBe('mention');
    expect(m1Notifs.body.data.unreadCount).toBe(1);

    const ownerNotifs = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(ownerNotifs.body.data.notifications).toHaveLength(0);
  });

  it('creates task assignment and status-change notifications without notifying on unchanged fields', async () => {
    const { ws1Id, taskId, owner, member1 } = await setupEnv();

    // Assign task to member1
    const assignRes = await request(app)
      .patch(`/api/v1/workspaces/${ws1Id}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ assignedTo: member1.user._id });
    expect(assignRes.status).toBe(200);

    // Update title only (status & assignee unchanged) -> no extra notification
    await request(app)
      .patch(`/api/v1/workspaces/${ws1Id}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Build Notifications V2' });

    // Change status -> status notification
    await request(app)
      .patch(`/api/v1/workspaces/${ws1Id}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'in_progress' });

    const m1Notifs = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${member1.token}`);
    expect(m1Notifs.body.data.notifications).toHaveLength(2);
    const types = m1Notifs.body.data.notifications.map((n) => n.type).sort();
    expect(types).toEqual(['task_assigned', 'task_status_changed']);
  });

  it('supports pagination, unread filtering, workspace filtering, mark-read, mark-all-read, dedupe, and recipient isolation', async () => {
    const { ws1Id, ws2Id, taskId, owner, member1, member2 } = await setupEnv();

    // Dedupe test on repeated dedupeKey
    await notificationService.createNotification({
      workspaceId: ws1Id,
      recipientId: member1.user._id,
      actorId: owner.user._id,
      type: 'comment_added',
      title: 'T1',
      message: 'M1',
      entityType: 'task',
      entityId: taskId,
      dedupeKey: 'retry-key-1',
    });
    await notificationService.createNotification({
      workspaceId: ws1Id,
      recipientId: member1.user._id,
      actorId: owner.user._id,
      type: 'comment_added',
      title: 'T1',
      message: 'M1',
      entityType: 'task',
      entityId: taskId,
      dedupeKey: 'retry-key-1',
    });

    await notificationService.createNotification({
      workspaceId: ws2Id,
      recipientId: member1.user._id,
      actorId: owner.user._id,
      type: 'workspace_invite',
      title: 'WS2 Invite',
      message: 'Welcome',
      entityType: 'workspace',
      entityId: ws2Id,
    });

    // Pagination & workspace filter
    const ws1Page = await request(app)
      .get(`/api/v1/notifications?workspaceId=${ws1Id}&page=1&limit=1`)
      .set('Authorization', `Bearer ${member1.token}`);
    expect(ws1Page.status).toBe(200);
    expect(ws1Page.body.data.notifications).toHaveLength(1);
    expect(ws1Page.body.meta.total).toBe(1);
    expect(ws1Page.body.data.unreadCount).toBe(2);

    const notifId = ws1Page.body.data.notifications[0]._id;

    // Member2 cannot read or mark Member1's notification as read -> 404
    const crossRead = await request(app)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${member2.token}`);
    expect(crossRead.status).toBe(404);
    expect(crossRead.body.error.code).toBe('NOTIFICATION_NOT_FOUND');

    // Member1 marks one as read
    const markOne = await request(app)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${member1.token}`);
    expect(markOne.status).toBe(200);
    expect(markOne.body.data.notification.isRead).toBe(true);

    // Unread filter returns 1 remaining unread
    const unreadOnly = await request(app)
      .get('/api/v1/notifications?unreadOnly=true')
      .set('Authorization', `Bearer ${member1.token}`);
    expect(unreadOnly.body.data.notifications).toHaveLength(1);
    expect(unreadOnly.body.data.unreadCount).toBe(1);

    // Mark all as read
    const markAll = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${member1.token}`)
      .send({});
    expect(markAll.status).toBe(200);
    expect(markAll.body.data.modifiedCount).toBe(1);

    const afterAll = await request(app)
      .get('/api/v1/notifications?unreadOnly=true')
      .set('Authorization', `Bearer ${member1.token}`);
    expect(afterAll.body.data.notifications).toHaveLength(0);
    expect(afterAll.body.data.unreadCount).toBe(0);
  });
});
