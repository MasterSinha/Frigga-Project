const request = require('supertest');
const jwt = require('jsonwebtoken');
const { app } = require('../src/app');
const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const User = require('../src/models/User');
const RefreshToken = require('../src/models/RefreshToken');
const Workspace = require('../src/models/Workspace');
const { WorkspaceMember } = require('../src/models/WorkspaceMember');
const { Project } = require('../src/models/Project');
const { Task } = require('../src/models/Task');

function extractCookieValue(setCookieHeaders, cookieName) {
  if (!Array.isArray(setCookieHeaders)) return null;
  const target = setCookieHeaders.find((c) => c.startsWith(`${cookieName}=`));
  if (!target) return null;
  return target.split(';')[0].split('=')[1];
}

describe('Module 8: Backend Security Audit & End-to-End Verification', () => {
  beforeAll(async () => {
    await connectDB(env.mongodbTestUri);
    await Promise.all([
      User.syncIndexes(),
      RefreshToken.syncIndexes(),
      Workspace.syncIndexes(),
      WorkspaceMember.syncIndexes(),
      Project.syncIndexes(),
      Task.syncIndexes(),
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
    ]);
    await disconnectDB();
  });

  it('rejects expired access tokens, invalid signatures, and wrong issuer/audience', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Audit User',
      email: 'audit@nexus.dev',
      password: 'Password123',
    });
    const userId = reg.body.data.user._id;

    // Expired token
    const expiredToken = jwt.sign(
      { sub: userId, type: 'access' },
      env.jwtAccessSecret,
      { algorithm: 'HS256', issuer: 'nexus-api', audience: 'nexus-client', expiresIn: '-10s' }
    );
    const expRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expRes.status).toBe(401);
    expect(expRes.body.error.code).toBe('TOKEN_EXPIRED');

    // Invalid signature
    const badSigToken = jwt.sign(
      { sub: userId, type: 'access' },
      'wrong-secret-key-that-is-not-valid-at-all',
      { algorithm: 'HS256', issuer: 'nexus-api', audience: 'nexus-client', expiresIn: '15m' }
    );
    const sigRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${badSigToken}`);
    expect(sigRes.status).toBe(401);
    expect(sigRes.body.error.code).toBe('UNAUTHORIZED');

    // Wrong audience
    const wrongAudToken = jwt.sign(
      { sub: userId, type: 'access' },
      env.jwtAccessSecret,
      { algorithm: 'HS256', issuer: 'nexus-api', audience: 'other-app', expiresIn: '15m' }
    );
    const audRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${wrongAudToken}`);
    expect(audRes.status).toBe(401);
    expect(audRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('prevents cross-workspace and cross-project task creation and reordering IDOR', async () => {
    const userA = await request(app).post('/api/v1/auth/register').send({
      name: 'User A',
      email: 'a@nexus.dev',
      password: 'Password123',
    });
    const userB = await request(app).post('/api/v1/auth/register').send({
      name: 'User B',
      email: 'b@nexus.dev',
      password: 'Password123',
    });

    const tokenA = userA.body.data.accessToken;
    const tokenB = userB.body.data.accessToken;

    const wsA = (
      await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'WS A' })
    ).body.data.workspace._id;

    const wsB = (
      await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ name: 'WS B' })
    ).body.data.workspace._id;

    const projA1 = (
      await request(app)
        .post(`/api/v1/workspaces/${wsA}/projects`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Proj A1' })
    ).body.data.project._id;

    const projA2 = (
      await request(app)
        .post(`/api/v1/workspaces/${wsA}/projects`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Proj A2' })
    ).body.data.project._id;

    const projB = (
      await request(app)
        .post(`/api/v1/workspaces/${wsB}/projects`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ name: 'Proj B' })
    ).body.data.project._id;

    const taskB = (
      await request(app)
        .post(`/api/v1/workspaces/${wsB}/projects/${projB}/tasks`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ title: 'Task B' })
    ).body.data.task._id;

    // Cross-workspace projectId when creating task
    const crossCreate = await request(app)
      .post(`/api/v1/workspaces/${wsA}/projects/${projB}/tasks`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Cross WS Task' });
    expect(crossCreate.status).toBe(404);
    expect(crossCreate.body.error.code).toBe('PROJECT_NOT_FOUND');

    // Cross-workspace taskId when reordering
    const crossReorder = await request(app)
      .patch(`/api/v1/workspaces/${wsA}/projects/${projA1}/tasks/reorder`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ taskId: taskB, targetStatus: 'done', targetPosition: 0 });
    expect(crossReorder.status).toBe(404);
    expect(crossReorder.body.error.code).toBe('TASK_NOT_FOUND');

    // Cross-project taskId within same workspace when reordering
    const taskA2 = (
      await request(app)
        .post(`/api/v1/workspaces/${wsA}/projects/${projA2}/tasks`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Task A2' })
    ).body.data.task._id;

    const wrongProjReorder = await request(app)
      .patch(`/api/v1/workspaces/${wsA}/projects/${projA1}/tasks/reorder`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ taskId: taskA2, targetStatus: 'done', targetPosition: 0 });
    expect(wrongProjReorder.status).toBe(404);
    expect(wrongProjReorder.body.error.code).toBe('TASK_NOT_FOUND');
  });

  it('executes full 13-step E2E workflow and cascading workspace deletion', async () => {
    // 1. Register users
    const regOwner = await request(app).post('/api/v1/auth/register').send({
      name: 'E2E Owner',
      email: 'e2e-owner@nexus.dev',
      password: 'Password123',
    });
    expect(regOwner.status).toBe(201);

    const regDev = await request(app).post('/api/v1/auth/register').send({
      name: 'E2E Dev',
      email: 'e2e-dev@nexus.dev',
      password: 'Password123',
    });
    expect(regDev.status).toBe(201);

    // 2. Login
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'e2e-owner@nexus.dev',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(200);
    const ownerToken = loginRes.body.data.accessToken;
    const ownerCookie = extractCookieValue(
      loginRes.headers['set-cookie'],
      'nexus_refresh_token'
    );

    // 3. Create workspace
    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'E2E Workspace' });
    expect(wsRes.status).toBe(201);
    const wsId = wsRes.body.data.workspace._id;

    // 4. Add workspace member & 5. Assign role
    const addMember = await request(app)
      .post(`/api/v1/workspaces/${wsId}/members`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: 'e2e-dev@nexus.dev', role: 'viewer' });
    expect(addMember.status).toBe(201);

    const promoteMember = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/members/${addMember.body.data.member.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ role: 'member' });
    expect(promoteMember.status).toBe(200);
    expect(promoteMember.body.data.member.role).toBe('member');

    // 6. Create project
    const projRes = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'E2E Launch', priority: 'high' });
    expect(projRes.status).toBe(201);
    const projectId = projRes.body.data.project._id;

    // 7. Create tasks & 8. Assign tasks
    const t1 = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Setup CI',
          assignedTo: regDev.body.data.user._id,
          status: 'todo',
        })
    ).body.data.task;

    const t2 = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Deploy Prod', status: 'todo' })
    ).body.data.task;

    // 9. Update task status
    const markDone = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/tasks/${t1._id}`)
      .set('Authorization', `Bearer ${regDev.body.data.accessToken}`)
      .send({ status: 'done' });
    expect(markDone.status).toBe(200);

    // 10. Reorder Kanban task
    const reorder = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks/reorder`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ taskId: t2._id, targetStatus: 'in_progress', targetPosition: 0 });
    expect(reorder.status).toBe(200);

    // 11. Verify project statistics
    const statsRes = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects/${projectId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(statsRes.body.data.project.stats).toEqual({
      totalTasks: 2,
      completedTasks: 1,
      pendingTasks: 1,
      completionPercentage: 50,
    });

    // Verify workspace cascading deletion cleans up projects, tasks, and members
    const delWs = await request(app)
      .delete(`/api/v1/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(delWs.status).toBe(200);
    expect(await Project.countDocuments({ workspaceId: wsId })).toBe(0);
    expect(await Task.countDocuments({ workspaceId: wsId })).toBe(0);
    expect(await WorkspaceMember.countDocuments({ workspaceId: wsId })).toBe(0);

    // 12. Revoke sessions & 13. Logout
    const revokeAll = await request(app)
      .delete('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(revokeAll.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', [`nexus_refresh_token=${ownerCookie}`]);
    expect(logoutRes.status).toBe(200);
  });
});
