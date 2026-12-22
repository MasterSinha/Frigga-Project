const request = require('supertest');
const { app } = require('../src/app');
const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const User = require('../src/models/User');
const RefreshToken = require('../src/models/RefreshToken');
const Workspace = require('../src/models/Workspace');
const { WorkspaceMember } = require('../src/models/WorkspaceMember');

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

describe('Module 5: Workspace Management & RBAC', () => {
  beforeAll(async () => {
    await connectDB(env.mongodbTestUri);
    await Promise.all([
      User.syncIndexes(),
      RefreshToken.syncIndexes(),
      Workspace.syncIndexes(),
      WorkspaceMember.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      RefreshToken.deleteMany({}),
      Workspace.deleteMany({}),
      WorkspaceMember.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await Promise.all([
      User.deleteMany({}),
      RefreshToken.deleteMany({}),
      Workspace.deleteMany({}),
      WorkspaceMember.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it('creates multiple workspaces with unique slugs and lists only joined workspaces', async () => {
    const alice = await registerAndLogin('Alice Owner', 'alice@nexus.dev');
    const bob = await registerAndLogin('Bob Outsider', 'bob@nexus.dev');

    const ws1 = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ name: 'Frigga Labs', description: 'Core engineering' });
    expect(ws1.status).toBe(201);
    expect(ws1.body.data.workspace.slug).toBe('frigga-labs');
    expect(ws1.body.data.role).toBe('owner');

    const ws2 = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ name: 'Frigga Labs' });
    expect(ws2.status).toBe(201);
    expect(ws2.body.data.workspace.slug).toMatch(/^frigga-labs-[a-f0-9]{6}$/);

    const aliceList = await request(app)
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${alice.token}`);
    expect(aliceList.status).toBe(200);
    expect(aliceList.body.data.workspaces).toHaveLength(2);

    const bobList = await request(app)
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${bob.token}`);
    expect(bobList.status).toBe(200);
    expect(bobList.body.data.workspaces).toHaveLength(0);
  });

  it('enforces membership and role permissions on workspace read, update, and delete', async () => {
    const owner = await registerAndLogin('Owner User', 'owner@nexus.dev');
    const admin = await registerAndLogin('Admin User', 'admin@nexus.dev');
    const viewer = await registerAndLogin('Viewer User', 'viewer@nexus.dev');
    const outsider = await registerAndLogin('Outsider User', 'outsider@nexus.dev');

    const createRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Alpha Workspace' });
    const wsId = createRes.body.data.workspace._id;

    // Add admin & viewer
    await request(app)
      .post(`/api/v1/workspaces/${wsId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'admin@nexus.dev', role: 'admin' });
    await request(app)
      .post(`/api/v1/workspaces/${wsId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'viewer@nexus.dev', role: 'viewer' });

    // Outsider denied
    const outsiderGet = await request(app)
      .get(`/api/v1/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(outsiderGet.status).toBe(403);

    // Viewer can read, cannot update
    const viewerGet = await request(app)
      .get(`/api/v1/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(viewerGet.status).toBe(200);

    const viewerPatch = await request(app)
      .patch(`/api/v1/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ name: 'Hacked' });
    expect(viewerPatch.status).toBe(403);

    // Admin can update, cannot delete
    const adminPatch = await request(app)
      .patch(`/api/v1/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'Alpha Updated' });
    expect(adminPatch.status).toBe(200);
    expect(adminPatch.body.data.workspace.name).toBe('Alpha Updated');

    const adminDelete = await request(app)
      .delete(`/api/v1/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminDelete.status).toBe(403);

    // Owner can delete
    const ownerDelete = await request(app)
      .delete(`/api/v1/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(ownerDelete.status).toBe(200);
  });

  it('prevents duplicate membership, unauthorized role escalation, and protects last owner', async () => {
    const owner = await registerAndLogin('Owner User', 'owner@nexus.dev');
    const admin = await registerAndLogin('Admin User', 'admin@nexus.dev');
    const member = await registerAndLogin('Member User', 'member@nexus.dev');

    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Beta Workspace' });
    const wsId = wsRes.body.data.workspace._id;

    const addAdmin = await request(app)
      .post(`/api/v1/workspaces/${wsId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'admin@nexus.dev', role: 'admin' });
    expect(addAdmin.status).toBe(201);
    const adminMemberId = addAdmin.body.data.member.id;

    // Duplicate membership -> 409
    const dupAdd = await request(app)
      .post(`/api/v1/workspaces/${wsId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'admin@nexus.dev', role: 'member' });
    expect(dupAdd.status).toBe(409);
    expect(dupAdd.body.error.code).toBe('ALREADY_MEMBER');

    // Add member
    const addMember = await request(app)
      .post(`/api/v1/workspaces/${wsId}/members`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ email: 'member@nexus.dev', role: 'member' });
    expect(addMember.status).toBe(201);
    const memberId = addMember.body.data.member.id;

    // Admin cannot promote self or member to owner
    const escalateSelf = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/members/${adminMemberId}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ role: 'owner' });
    expect(escalateSelf.status).toBe(403);

    // Get owner membership id
    const listRes = await request(app)
      .get(`/api/v1/workspaces/${wsId}/members`)
      .set('Authorization', `Bearer ${owner.token}`);
    const ownerMember = listRes.body.data.members.find((m) => m.role === 'owner');

    // Admin cannot demote or remove owner
    const demoteOwner = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/members/${ownerMember.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ role: 'viewer' });
    expect(demoteOwner.status).toBe(403);

    // Last owner cannot demote or remove self
    const selfDemote = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/members/${ownerMember.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'admin' });
    expect(selfDemote.status).toBe(400);
    expect(selfDemote.body.error.code).toBe('LAST_OWNER_PROTECTED');

    const selfRemove = await request(app)
      .delete(`/api/v1/workspaces/${wsId}/members/${ownerMember.id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(selfRemove.status).toBe(400);
    expect(selfRemove.body.error.code).toBe('LAST_OWNER_PROTECTED');

    // Owner transfers ownership to member -> member becomes owner, previous owner becomes admin
    const transfer = await request(app)
      .patch(`/api/v1/workspaces/${wsId}/members/${memberId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'owner' });
    expect(transfer.status).toBe(200);
    expect(transfer.body.data.member.role).toBe('owner');
    expect(transfer.body.data.member.ownershipTransferred).toBe(true);

    const updatedWs = await Workspace.findById(wsId).lean();
    expect(String(updatedWs.ownerId)).toBe(member.user._id);
  });

  it('prevents cross-workspace IDOR, validates IDs, and rejects inactive users', async () => {
    const userA = await registerAndLogin('User A', 'usera@nexus.dev');
    const userB = await registerAndLogin('User B', 'userb@nexus.dev');
    const inactiveUser = await registerAndLogin('Inactive User', 'inactive@nexus.dev');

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

    // Get memberId in Workspace B
    const bMembers = await request(app)
      .get(`/api/v1/workspaces/${wsBId}/members`)
      .set('Authorization', `Bearer ${userB.token}`);
    const bMemberId = bMembers.body.data.members[0].id;

    // User A tries to manipulate Workspace B's memberId via Workspace A route (IDOR)
    const idorRes = await request(app)
      .delete(`/api/v1/workspaces/${wsAId}/members/${bMemberId}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(idorRes.status).toBe(404);
    expect(idorRes.body.error.code).toBe('MEMBER_NOT_FOUND');

    // Invalid workspace ID -> 400 VALIDATION_ERROR
    const invalidIdRes = await request(app)
      .get('/api/v1/workspaces/not-a-valid-id')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(invalidIdRes.status).toBe(400);
    expect(invalidIdRes.body.error.code).toBe('VALIDATION_ERROR');

    // Deactivate user -> cannot be added, and their token is rejected
    await User.updateOne(
      { _id: inactiveUser.user._id },
      { $set: { isActive: false } }
    );

    const addInactive = await request(app)
      .post(`/api/v1/workspaces/${wsAId}/members`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ email: 'inactive@nexus.dev', role: 'member' });
    expect(addInactive.status).toBe(400);
    expect(addInactive.body.error.code).toBe('USER_INACTIVE');

    const inactiveAccess = await request(app)
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${inactiveUser.token}`);
    expect(inactiveAccess.status).toBe(403);
    expect(inactiveAccess.body.error.code).toBe('ACCOUNT_INACTIVE');
  });
});
