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

describe('Module 9 (Phase 5): Task Comments', () => {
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
    ]);
    await disconnectDB();
  });

  async function setupEnv() {
    const owner = await registerAndLogin('Owner', 'owner@nexus.dev');
    const admin = await registerAndLogin('Admin', 'admin@nexus.dev');
    const member1 = await registerAndLogin('Member 1', 'm1@nexus.dev');
    const member2 = await registerAndLogin('Member 2', 'm2@nexus.dev');
    const viewer = await registerAndLogin('Viewer', 'viewer@nexus.dev');
    const outsider = await registerAndLogin('Outsider', 'outsider@nexus.dev');

    const wsId = (
      await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Comment WS' })
    ).body.data.workspace._id;

    await Promise.all([
      request(app)
        .post(`/api/v1/workspaces/${wsId}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'admin@nexus.dev', role: 'admin' }),
      request(app)
        .post(`/api/v1/workspaces/${wsId}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'm1@nexus.dev', role: 'member' }),
      request(app)
        .post(`/api/v1/workspaces/${wsId}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'm2@nexus.dev', role: 'member' }),
      request(app)
        .post(`/api/v1/workspaces/${wsId}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'viewer@nexus.dev', role: 'viewer' }),
    ]);

    const projectId = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/projects`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Project Comments' })
    ).body.data.project._id;

    const task1Id = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Task One' })
    ).body.data.task._id;

    const task2Id = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Task Two' })
    ).body.data.task._id;

    return {
      wsId,
      projectId,
      task1Id,
      task2Id,
      owner,
      admin,
      member1,
      member2,
      viewer,
      outsider,
    };
  }

  it('creates, lists, edits, and deletes own comments and supports admin moderation', async () => {
    const { wsId, task1Id, admin, member1, member2, viewer } = await setupEnv();

    // Member1 creates a comment
    const createRes = await request(app)
      .post(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments`)
      .set('Authorization', `Bearer ${member1.token}`)
      .send({ body: 'Initial review comment' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.comment.body).toBe('Initial review comment');
    expect(createRes.body.data.comment.authorId.email).toBe('m1@nexus.dev');
    expect(createRes.body.data.comment.isEdited).toBe(false);
    const commentId = createRes.body.data.comment._id;

    // Viewer can list comments
    const listRes = await request(app)
      .get(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.comments).toHaveLength(1);

    // Member1 edits own comment -> isEdited becomes true
    const editOwn = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments/${commentId}`)
      .set('Authorization', `Bearer ${member1.token}`)
      .send({ body: 'Edited review comment' });
    expect(editOwn.status).toBe(200);
    expect(editOwn.body.data.comment.isEdited).toBe(true);
    expect(editOwn.body.data.comment.body).toBe('Edited review comment');

    // Member2 cannot edit or delete Member1's comment
    const m2Edit = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments/${commentId}`)
      .set('Authorization', `Bearer ${member2.token}`)
      .send({ body: 'Tampered' });
    expect(m2Edit.status).toBe(403);

    const m2Del = await request(app)
      .delete(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments/${commentId}`)
      .set('Authorization', `Bearer ${member2.token}`);
    expect(m2Del.status).toBe(403);

    // Admin can moderate (edit and delete) Member1's comment
    const adminEdit = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments/${commentId}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ body: 'Moderated by admin' });
    expect(adminEdit.status).toBe(200);

    const adminDel = await request(app)
      .delete(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments/${commentId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminDel.status).toBe(200);

    // Member1 creates and deletes own comment
    const c2 = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments`)
        .set('Authorization', `Bearer ${member1.token}`)
        .send({ body: 'Self delete test' })
    ).body.data.comment._id;

    const delOwn = await request(app)
      .delete(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments/${c2}`)
      .set('Authorization', `Bearer ${member1.token}`);
    expect(delOwn.status).toBe(200);
  });

  it('enforces viewer read-only, validation, mass assignment, and authorization checks', async () => {
    const { wsId, task1Id, owner, viewer, outsider } = await setupEnv();

    // Unauthenticated -> 401
    const unauth = await request(app).get(
      `/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments`
    );
    expect(unauth.status).toBe(401);

    // Outsider -> 403
    const outsiderRes = await request(app)
      .get(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(outsiderRes.status).toBe(403);

    // Viewer cannot create -> 403
    const viewerPost = await request(app)
      .post(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ body: 'Viewer cannot post' });
    expect(viewerPost.status).toBe(403);

    // Empty / whitespace / oversized body -> 400
    const emptyBody = await request(app)
      .post(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ body: '   ' });
    expect(emptyBody.status).toBe(400);

    const oversizedBody = await request(app)
      .post(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ body: 'a'.repeat(3001) });
    expect(oversizedBody.status).toBe(400);

    // Mass assignment attempt (authorId / workspaceId / taskId) -> 400
    const massAssign = await request(app)
      .post(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ body: 'Hello', authorId: viewer.user._id });
    expect(massAssign.status).toBe(400);

    // Invalid IDs -> 400
    const badId = await request(app)
      .get(`/api/v1/workspaces/${wsId}/tasks/not-an-id/comments`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(badId.status).toBe(400);
  });

  it('prevents cross-workspace task IDOR, cross-task comment access, and cascades on task delete', async () => {
    const { wsId, task1Id, task2Id, owner, outsider } = await setupEnv();

    const commentOnTask1 = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/tasks/${task1Id}/comments`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ body: 'Task 1 comment' })
    ).body.data.comment._id;

    // Cross-task comment access (commentOnTask1 accessed via task2Id) -> 404
    const crossTask = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/tasks/${task2Id}/comments/${commentOnTask1}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ body: 'Cross task edit' });
    expect(crossTask.status).toBe(404);
    expect(crossTask.body.error.code).toBe('COMMENT_NOT_FOUND');

    // Cross-workspace task IDOR -> 404 TASK_NOT_FOUND
    const outWsId = (
      await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${outsider.token}`)
        .send({ name: 'Outsider WS' })
    ).body.data.workspace._id;

    const crossWs = await request(app)
      .get(`/api/v1/workspaces/${outWsId}/tasks/${task1Id}/comments`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(crossWs.status).toBe(404);
    expect(crossWs.body.error.code).toBe('TASK_NOT_FOUND');

    // Task deletion cascades to comments
    const delTask = await request(app)
      .delete(`/api/v1/workspaces/${wsId}/tasks/${task1Id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(delTask.status).toBe(200);
    expect(await Comment.countDocuments({ taskId: task1Id })).toBe(0);
  });
});
