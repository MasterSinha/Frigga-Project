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
const {
  enqueueAndDispatch,
  processPendingOutbox,
} = require('../src/services/notificationOutbox.service');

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

describe('Module 11 (Phase 5): Persistent Notification Outbox & Recovery', () => {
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
    ]);
    await disconnectDB();
  });

  async function setupEnv() {
    const owner = await registerAndLogin('Owner', 'owner@nexus.dev');
    const member1 = await registerAndLogin('Member 1', 'm1@nexus.dev');

    const wsId = (
      await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Outbox WS' })
    ).body.data.workspace._id;

    await request(app)
      .post(`/api/v1/workspaces/${wsId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'm1@nexus.dev', role: 'member' });

    const projectId = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/projects`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Outbox Project' })
    ).body.data.project._id;

    const taskId = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Outbox Task' })
    ).body.data.task._id;

    return { wsId, projectId, taskId, owner, member1 };
  }

  it('keeps comment write successful on notification DB failure and recovers via retry processing', async () => {
    const { wsId, taskId, owner, member1 } = await setupEnv();

    const createSpy = vi
      .spyOn(Notification, 'create')
      .mockRejectedValueOnce(new Error('Transient MongoDB write timeout'));

    const commentRes = await request(app)
      .post(`/api/v1/workspaces/${wsId}/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        body: 'Ping @m1',
        mentions: [member1.user._id],
      });

    // Primary comment operation must still succeed
    expect(commentRes.status).toBe(201);
    expect(await Notification.countDocuments({ recipientId: member1.user._id })).toBe(0);

    // Outbox event preserved in pending state with attempts=1 and lastError
    const pending = await NotificationOutbox.findOne({
      recipientId: member1.user._id,
    }).lean();
    expect(pending).toBeTruthy();
    expect(pending.status).toBe('pending');
    expect(pending.attempts).toBe(1);
    expect(pending.lastError).toContain('Transient MongoDB write timeout');

    // Restore DB delivery and fast-forward nextRetryAt -> retry recovers notification
    createSpy.mockRestore();
    await NotificationOutbox.updateOne(
      { _id: pending._id },
      { $set: { nextRetryAt: new Date(Date.now() - 1000) } }
    );

    const retryResult = await processPendingOutbox({ limit: 10, workerId: 'w-recover' });
    expect(retryResult.processedCount).toBe(1);

    const recoveredOutbox = await NotificationOutbox.findById(pending._id).lean();
    expect(recoveredOutbox.status).toBe('processed');
    expect(recoveredOutbox.processedAt).toBeTruthy();
    expect(recoveredOutbox.attempts).toBe(2);

    const notifs = await Notification.find({ recipientId: member1.user._id }).lean();
    expect(notifs).toHaveLength(1);
    expect(notifs[0].type).toBe('mention');
  });

  it('enforces bounded retries and transitions to terminal failed state', async () => {
    const { wsId, taskId, owner, member1 } = await setupEnv();

    vi.spyOn(Notification, 'create').mockRejectedValue(
      new Error('Persistent DB outage')
    );

    await enqueueAndDispatch({
      eventId: 'bounded-retry-event',
      workspaceId: wsId,
      recipientId: member1.user._id,
      actorId: owner.user._id,
      type: 'task_assigned',
      title: 'Assigned',
      message: 'You were assigned',
      entityType: 'task',
      entityId: taskId,
      maxAttempts: 3,
      deliverImmediately: true,
    });

    // Attempt 1 failed inline; run 2 more retry cycles
    for (let i = 0; i < 2; i += 1) {
      await NotificationOutbox.updateMany(
        { eventId: 'bounded-retry-event' },
        { $set: { nextRetryAt: new Date(Date.now() - 1000) } }
      );
      await processPendingOutbox({ limit: 10, workerId: `w-${i}` });
    }

    const terminal = await NotificationOutbox.findOne({
      eventId: 'bounded-retry-event',
    }).lean();
    expect(terminal.status).toBe('failed');
    expect(terminal.attempts).toBe(3);
    expect(terminal.failedAt).toBeTruthy();

    // Subsequent worker runs do not pick up terminal failed events
    const afterTerminal = await processPendingOutbox({ limit: 10, workerId: 'w-after' });
    expect(afterTerminal.processedCount).toBe(0);
    expect(afterTerminal.failedCount).toBe(0);
  });

  it('prevents duplicate notifications on duplicate enqueues and concurrent worker processing', async () => {
    const { wsId, taskId, owner, member1 } = await setupEnv();

    // Duplicate enqueue with same stable eventId
    await enqueueAndDispatch({
      eventId: 'stable-event-1',
      workspaceId: wsId,
      recipientId: member1.user._id,
      actorId: owner.user._id,
      type: 'task_assigned',
      title: 'Assigned',
      message: 'Assigned once',
      entityType: 'task',
      entityId: taskId,
      deliverImmediately: false,
    });

    await enqueueAndDispatch({
      eventId: 'stable-event-1',
      workspaceId: wsId,
      recipientId: member1.user._id,
      actorId: owner.user._id,
      type: 'task_assigned',
      title: 'Assigned',
      message: 'Assigned once',
      entityType: 'task',
      entityId: taskId,
      deliverImmediately: false,
    });

    // Enqueue 4 more distinct events
    for (let i = 2; i <= 5; i += 1) {
      await enqueueAndDispatch({
        eventId: `stable-event-${i}`,
        workspaceId: wsId,
        recipientId: member1.user._id,
        actorId: owner.user._id,
        type: 'task_status_changed',
        title: `Status ${i}`,
        message: `Moved ${i}`,
        entityType: 'task',
        entityId: taskId,
        deliverImmediately: false,
      });
    }

    // Run 3 concurrent workers simultaneously
    const results = await Promise.all([
      processPendingOutbox({ limit: 10, workerId: 'worker-1' }),
      processPendingOutbox({ limit: 10, workerId: 'worker-2' }),
      processPendingOutbox({ limit: 10, workerId: 'worker-3' }),
    ]);

    const totalProcessed = results.reduce((sum, r) => sum + r.processedCount, 0);
    expect(totalProcessed).toBe(5);
    expect(await Notification.countDocuments({ recipientId: member1.user._id })).toBe(5);
  });
});
