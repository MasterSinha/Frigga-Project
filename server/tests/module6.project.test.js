const request = require('supertest');
const { app } = require('../src/app');
const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const User = require('../src/models/User');
const RefreshToken = require('../src/models/RefreshToken');
const Workspace = require('../src/models/Workspace');
const { WorkspaceMember } = require('../src/models/WorkspaceMember');
const { Project } = require('../src/models/Project');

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

describe('Module 6: Project Management & Authorization', () => {
  beforeAll(async () => {
    await connectDB(env.mongodbTestUri);
    await Promise.all([
      User.syncIndexes(),
      RefreshToken.syncIndexes(),
      Workspace.syncIndexes(),
      WorkspaceMember.syncIndexes(),
      Project.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      RefreshToken.deleteMany({}),
      Workspace.deleteMany({}),
      WorkspaceMember.deleteMany({}),
      Project.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await Promise.all([
      User.deleteMany({}),
      RefreshToken.deleteMany({}),
      Workspace.deleteMany({}),
      WorkspaceMember.deleteMany({}),
      Project.deleteMany({}),
    ]);
    await disconnectDB();
  });

  async function setupWorkspaceWithRoles() {
    const owner = await registerAndLogin('Owner User', 'owner@nexus.dev');
    const admin = await registerAndLogin('Admin User', 'admin@nexus.dev');
    const member1 = await registerAndLogin('Member One', 'member1@nexus.dev');
    const member2 = await registerAndLogin('Member Two', 'member2@nexus.dev');
    const viewer = await registerAndLogin('Viewer User', 'viewer@nexus.dev');
    const outsider = await registerAndLogin('Outsider User', 'outsider@nexus.dev');

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Nexus Engineering' });
    const wsId = wsRes.body.data.workspace._id;

    await Promise.all([
      request(app)
        .post(`/api/v1/workspaces/${wsId}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'admin@nexus.dev', role: 'admin' }),
      request(app)
        .post(`/api/v1/workspaces/${wsId}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'member1@nexus.dev', role: 'member' }),
      request(app)
        .post(`/api/v1/workspaces/${wsId}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'member2@nexus.dev', role: 'member' }),
      request(app)
        .post(`/api/v1/workspaces/${wsId}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: 'viewer@nexus.dev', role: 'viewer' }),
    ]);

    return { wsId, owner, admin, member1, member2, viewer, outsider };
  }

  it('supports project CRUD, pagination, search, filtering, and sorting', async () => {
    const { wsId, owner, admin } = await setupWorkspaceWithRoles();

    // Create 3 projects with varied status, priority, and dueDates
    const p1 = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Alpha API Gateway',
        status: 'active',
        priority: 'urgent',
        startDate: '2026-01-01',
        dueDate: '2026-03-01',
      });
    expect(p1.status).toBe(201);

    const p2 = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Beta Analytics UI',
        status: 'planning',
        priority: 'low',
        dueDate: '2026-02-01',
      });
    expect(p2.status).toBe(201);

    const p3 = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Gamma Auth Service',
        status: 'active',
        priority: 'high',
        dueDate: '2026-01-15',
      });
    expect(p3.status).toBe(201);

    // Pagination
    const page1 = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects?page=1&limit=2`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.data.projects).toHaveLength(2);
    expect(page1.body.meta.total).toBe(3);
    expect(page1.body.meta.totalPages).toBe(2);

    // Search by name
    const searchRes = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects?search=Analytics`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(searchRes.body.data.projects).toHaveLength(1);
    expect(searchRes.body.data.projects[0].name).toBe('Beta Analytics UI');

    // Filter by status & ownerId
    const filterRes = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects?status=active&ownerId=${owner.user._id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(filterRes.body.data.projects).toHaveLength(2);

    // Sort by priority desc (urgent -> high -> low)
    const sortPriority = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects?sortBy=priority&sortOrder=desc`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(sortPriority.body.data.projects.map((p) => p.priority)).toEqual([
      'urgent',
      'high',
      'low',
    ]);

    // Sort by dueDate asc
    const sortDue = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects?sortBy=dueDate&sortOrder=asc`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(sortDue.body.data.projects.map((p) => p.name)).toEqual([
      'Gamma Auth Service',
      'Beta Analytics UI',
      'Alpha API Gateway',
    ]);

    // Project details
    const detailRes = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects/${p1.body.data.project._id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.project.name).toBe('Alpha API Gateway');

    // Update & Delete by admin
    const updateRes = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/projects/${p1.body.data.project._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'completed', priority: 'medium' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.project.status).toBe('completed');

    const delRes = await request(app)
      .delete(`/api/v1/workspaces/${wsId}/projects/${p1.body.data.project._id}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(delRes.status).toBe(200);
  });

  it('enforces role-based permissions for viewer, member, admin, owner, and outsider', async () => {
    const { wsId, owner, member1, member2, viewer, outsider } =
      await setupWorkspaceWithRoles();

    // Viewer cannot create
    const viewerCreate = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ name: 'Viewer Attempt' });
    expect(viewerCreate.status).toBe(403);

    // Outsider cannot list
    const outsiderList = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(outsiderList.status).toBe(403);

    // Member1 cannot assign someone else as owner on creation
    const memberAssignOther = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects`)
      .set('Authorization', `Bearer ${member1.token}`)
      .send({ name: 'Member Project', ownerId: member2.user._id });
    expect(memberAssignOther.status).toBe(403);

    // Member1 creates own project
    const m1Create = await request(app)
      .post(`/api/v1/workspaces/${wsId}/projects`)
      .set('Authorization', `Bearer ${member1.token}`)
      .send({ name: 'Member1 Project' });
    expect(m1Create.status).toBe(201);
    const m1ProjId = m1Create.body.data.project._id;

    // Viewer can read, cannot update or delete
    const viewerGet = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects/${m1ProjId}`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(viewerGet.status).toBe(200);

    const viewerPatch = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/projects/${m1ProjId}`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ name: 'Blocked' });
    expect(viewerPatch.status).toBe(403);

    // Member2 cannot update Member1's project
    const m2Patch = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/projects/${m1ProjId}`)
      .set('Authorization', `Bearer ${member2.token}`)
      .send({ name: 'Hijack' });
    expect(m2Patch.status).toBe(403);

    // Member1 can update their own project, but cannot transfer ownership
    const m1PatchOwn = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/projects/${m1ProjId}`)
      .set('Authorization', `Bearer ${member1.token}`)
      .send({ name: 'Member1 Updated' });
    expect(m1PatchOwn.status).toBe(200);

    const m1Transfer = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/projects/${m1ProjId}`)
      .set('Authorization', `Bearer ${member1.token}`)
      .send({ ownerId: member2.user._id });
    expect(m1Transfer.status).toBe(403);

    // Member1 cannot delete even their own project
    const m1Delete = await request(app)
      .delete(`/api/v1/workspaces/${wsId}/projects/${m1ProjId}`)
      .set('Authorization', `Bearer ${member1.token}`);
    expect(m1Delete.status).toBe(403);

    // Owner can delete
    const ownerDelete = await request(app)
      .delete(`/api/v1/workspaces/${wsId}/projects/${m1ProjId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(ownerDelete.status).toBe(200);
  });

  it('prevents cross-workspace IDOR, invalid IDs, invalid date ranges, and mass assignment', async () => {
    const userA = await registerAndLogin('User A', 'usera@nexus.dev');
    const userB = await registerAndLogin('User B', 'userb@nexus.dev');

    const wsA = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Workspace A' });
    const wsB = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Workspace B' });

    const wsAId = wsA.body.data.workspace._id;
    const wsBId = wsB.body.data.workspace._id;

    const projB = await request(app)
      .post(`/api/v1/workspaces/${wsBId}/projects`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Secret Project B' });
    const projBId = projB.body.data.project._id;

    // Cross-workspace IDOR via Workspace A route -> 404 PROJECT_NOT_FOUND
    const idorGet = await request(app)
      .get(`/api/v1/workspaces/${wsAId}/projects/${projBId}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(idorGet.status).toBe(404);
    expect(idorGet.body.error.code).toBe('PROJECT_NOT_FOUND');

    // Invalid project ID -> 400 VALIDATION_ERROR
    const invalidId = await request(app)
      .get(`/api/v1/workspaces/${wsAId}/projects/invalid-id`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.code).toBe('VALIDATION_ERROR');

    // Invalid date range (dueDate < startDate) -> 400 VALIDATION_ERROR
    const badDates = await request(app)
      .post(`/api/v1/workspaces/${wsAId}/projects`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        name: 'Bad Dates',
        startDate: '2026-05-10',
        dueDate: '2026-05-01',
      });
    expect(badDates.status).toBe(400);
    expect(badDates.body.error.code).toBe('VALIDATION_ERROR');

    // Mass assignment attempt (workspaceId or createdBy in body) -> 400 VALIDATION_ERROR
    const massAssign = await request(app)
      .post(`/api/v1/workspaces/${wsAId}/projects`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        name: 'Mass Assign',
        workspaceId: wsBId,
        createdBy: userB.user._id,
      });
    expect(massAssign.status).toBe(400);
    expect(massAssign.body.error.code).toBe('VALIDATION_ERROR');
  });
});
