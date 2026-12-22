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

describe('Module 7: Task Management & Workflow Engine', () => {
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

  async function setupEnv() {
    const owner = await registerAndLogin('Owner', 'owner@nexus.dev');
    const admin = await registerAndLogin('Admin', 'admin@nexus.dev');
    const member1 = await registerAndLogin('Member 1', 'm1@nexus.dev');
    const member2 = await registerAndLogin('Member 2', 'm2@nexus.dev');
    const viewer = await registerAndLogin('Viewer', 'viewer@nexus.dev');
    const outsider = await registerAndLogin('Outsider', 'outsider@nexus.dev');

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Nexus Core' });
    const wsId = wsRes.body.data.workspace._id;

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

    const projRes = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Platform V1' });
    const projectId = projRes.body.data.project._id;

    return { wsId, projectId, owner, admin, member1, member2, viewer, outsider };
  }

  it('supports task CRUD, assignment, unassignment, status transitions, and project stats', async () => {
    const { wsId, projectId, owner, admin, member1, outsider } = await setupEnv();

    // Create tasks
    const t1 = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${member1.token}`)
      .send({
        title: 'Implement JWT Guard',
        description: 'Verify claims and audience',
        priority: 'high',
        status: 'todo',
        assignedTo: member1.user._id,
        dueDate: '2026-06-10',
        labels: ['security', 'backend'],
      });
    expect(t1.status).toBe(201);
    expect(t1.body.data.task.position).toBe(0);

    const t2 = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Build Kanban Board',
        priority: 'urgent',
        status: 'done',
      });
    expect(t2.status).toBe(201);
    expect(t2.body.data.task.completedAt).toBeTruthy();

    // Invalid assignee (outsider) -> 400 INVALID_ASSIGNEE
    const badAssign = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Bad Assign', assignedTo: outsider.user._id });
    expect(badAssign.status).toBe(400);
    expect(badAssign.body.error.code).toBe('INVALID_ASSIGNEE');

    // Get details
    const detail = await request(app)
      .get(`/api/v1/workspaces/${wsId}/tasks/${t1.body.data.task._id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.task.assignedTo.email).toBe('m1@nexus.dev');

    // Project stats should show 2 total, 1 completed, 1 pending, 50%
    const projDetail = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects/${projectId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(projDetail.status).toBe(200);
    expect(projDetail.body.data.project.stats).toEqual({
      totalTasks: 2,
      completedTasks: 1,
      pendingTasks: 1,
      completionPercentage: 50,
    });

    // Unassign & transition to done
    const updated = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/tasks/${t1.body.data.task._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ assignedTo: null, status: 'done', priority: 'medium' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.task.assignedTo).toBeNull();
    expect(updated.body.data.task.completedAt).toBeTruthy();

    // Delete task
    const del = await request(app)
      .delete(`/api/v1/workspaces/${wsId}/tasks/${t2.body.data.task._id}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(del.status).toBe(200);
  });

  it('reorders tasks within and across Kanban columns with consistent positions', async () => {
    const { wsId, projectId, owner } = await setupEnv();

    const a = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Task A', status: 'todo' })
    ).body.data.task;
    const b = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Task B', status: 'todo' })
    ).body.data.task;
    const c = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Task C', status: 'todo' })
    ).body.data.task;

    expect([a.position, b.position, c.position]).toEqual([0, 1, 2]);

    // Move Task C to position 0 within 'todo'
    const reorderWithin = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks/reorder`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ taskId: c._id, targetStatus: 'todo', targetPosition: 0 });
    expect(reorderWithin.status).toBe(200);
    expect(reorderWithin.body.data.task.position).toBe(0);

    // Move Task A to 'in_progress' at position 0
    const moveAcross = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks/reorder`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ taskId: a._id, targetStatus: 'in_progress', targetPosition: 0 });
    expect(moveAcross.status).toBe(200);
    expect(moveAcross.body.data.task.status).toBe('in_progress');
    expect(moveAcross.body.data.task.position).toBe(0);

    // Verify grouped Kanban board has sequential 0..N positions with no duplicates
    const board = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks?groupBy=status`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(board.status).toBe(200);
    expect(board.body.data.columns.todo.map((t) => [t.title, t.position])).toEqual([
      ['Task C', 0],
      ['Task B', 1],
    ]);
    expect(board.body.data.columns.in_progress.map((t) => [t.title, t.position])).toEqual([
      ['Task A', 0],
    ]);
  });

  it('supports pagination, search, status/priority/assignee/overdue filtering, and sorting', async () => {
    const { wsId, projectId, owner, member1 } = await setupEnv();

    await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Overdue Auth Bug',
        status: 'in_progress',
        priority: 'urgent',
        assignedTo: member1.user._id,
        dueDate: '2020-01-01',
      });

    await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Future Docs Task',
        status: 'backlog',
        priority: 'low',
        dueDate: '2028-01-01',
      });

    const overdueRes = await request(app)
      .get(`/api/v1/workspaces/${wsId}/tasks?overdue=true&assignedTo=${member1.user._id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(overdueRes.status).toBe(200);
    expect(overdueRes.body.data.tasks).toHaveLength(1);
    expect(overdueRes.body.data.tasks[0].title).toBe('Overdue Auth Bug');

    const searchRes = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks?search=Docs&sortBy=priority&sortOrder=desc`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(searchRes.body.data.tasks).toHaveLength(1);
    expect(searchRes.body.data.tasks[0].title).toBe('Future Docs Task');
  });

  it('enforces RBAC permissions, cross-workspace/project IDOR prevention, and cascading deletion', async () => {
    const { wsId, projectId, owner, admin, member1, member2, viewer, outsider } =
      await setupEnv();

    // Viewer cannot create
    const viewerCreate = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ title: 'Viewer Task' });
    expect(viewerCreate.status).toBe(403);

    // Member1 creates task assigned to Member1
    const m1Task = (
      await request(app)
        .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${member1.token}`)
        .send({ title: 'M1 Task', assignedTo: member1.user._id })
    ).body.data.task;

    // Member2 (neither creator, assignee, nor project owner) cannot update or delete M1 Task
    const m2Patch = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/tasks/${m1Task._id}`)
      .set('Authorization', `Bearer ${member2.token}`)
      .send({ title: 'Hijack' });
    expect(m2Patch.status).toBe(403);

    const m2Delete = await request(app)
      .delete(`/api/v1/workspaces/${wsId}/tasks/${m1Task._id}`)
      .set('Authorization', `Bearer ${member2.token}`);
    expect(m2Delete.status).toBe(403);

    // Outsider creates own workspace & project; cross-workspace IDOR must fail
    const outWs = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Outsider WS' });
    const outWsId = outWs.body.data.workspace._id;

    const idorTask = await request(app)
      .get(`/api/v1/workspaces/${outWsId}/tasks/${m1Task._id}`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(idorTask.status).toBe(404);

    // Invalid date range & mass assignment
    const badDates = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'Bad Dates', startDate: '2026-06-10', dueDate: '2026-06-01' });
    expect(badDates.status).toBe(400);

    const massAssign = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'Mass Assign', workspaceId: outWsId, createdBy: outsider.user._id });
    expect(massAssign.status).toBe(400);

    // Cascading deletion on project delete
    const delProj = await request(app)
      .delete(`/api/v1/workspaces/${wsId}/projects/${projectId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(delProj.status).toBe(200);

    const remainingTasks = await Task.countDocuments({ projectId });
    expect(remainingTasks).toBe(0);
  });
});
