const request = require('supertest');
const { app } = require('../src/app');
const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const User = require('../src/models/User');
const RefreshToken = require('../src/models/RefreshToken');
const { hashToken } = require('../src/utils/tokens');

function extractCookieValue(setCookieHeaders, cookieName) {
  if (!Array.isArray(setCookieHeaders)) return null;
  const target = setCookieHeaders.find((c) => c.startsWith(`${cookieName}=`));
  if (!target) return null;
  return target.split(';')[0].split('=')[1];
}

describe('Module 4: Refresh Token Rotation & Session Management', () => {
  const userPayload = {
    name: 'Morgan Chen',
    email: 'morgan.chen@nexus.dev',
    password: 'Password123',
  };

  beforeAll(async () => {
    await connectDB(env.mongodbTestUri);
    await User.syncIndexes();
    await RefreshToken.syncIndexes();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await RefreshToken.deleteMany({});
  });

  afterAll(async () => {
    await User.deleteMany({});
    await RefreshToken.deleteMany({});
    await disconnectDB();
  });

  it('rotates refresh token atomically, preserves familyId, and records replacedByTokenHash', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(userPayload);
    const token1 = extractCookieValue(reg.headers['set-cookie'], 'nexus_refresh_token');
    const stored1 = await RefreshToken.findOne({ tokenHash: hashToken(token1) }).lean();

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`nexus_refresh_token=${token1}`]);

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.success).toBe(true);
    expect(refreshRes.body.data.accessToken).toBeTruthy();
    expect(refreshRes.body.data.refreshToken).toBeUndefined();

    const token2 = extractCookieValue(refreshRes.headers['set-cookie'], 'nexus_refresh_token');
    expect(token2).toBeTruthy();
    expect(token2).not.toBe(token1);

    const updated1 = await RefreshToken.findOne({ tokenHash: hashToken(token1) }).lean();
    const stored2 = await RefreshToken.findOne({ tokenHash: hashToken(token2) }).lean();

    expect(updated1.isRevoked).toBe(true);
    expect(updated1.replacedByTokenHash).toBe(hashToken(token2));
    expect(stored2.isRevoked).toBe(false);
    expect(stored2.familyId).toBe(stored1.familyId);
  });

  it('rejects missing, invalid, and expired refresh tokens and clears cookie', async () => {
    const missingRes = await request(app).post('/api/v1/auth/refresh');
    expect(missingRes.status).toBe(401);
    expect(missingRes.body.error.code).toBe('REFRESH_TOKEN_MISSING');

    const invalidRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', ['nexus_refresh_token=nonexistent_random_token']);
    expect(invalidRes.status).toBe(401);
    expect(invalidRes.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    expect(invalidRes.headers['set-cookie'][0]).toContain('nexus_refresh_token=;');

    const reg = await request(app).post('/api/v1/auth/register').send(userPayload);
    const token1 = extractCookieValue(reg.headers['set-cookie'], 'nexus_refresh_token');
    await RefreshToken.updateOne(
      { tokenHash: hashToken(token1) },
      { $set: { expiresAt: new Date(Date.now() - 60000) } }
    );

    const expiredRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`nexus_refresh_token=${token1}`]);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error.code).toBe('REFRESH_TOKEN_EXPIRED');
  });

  it('detects refresh token reuse and revokes the entire token family', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(userPayload);
    const token1 = extractCookieValue(reg.headers['set-cookie'], 'nexus_refresh_token');

    // Legitimate rotation: token1 -> token2
    const refresh1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`nexus_refresh_token=${token1}`]);
    const token2 = extractCookieValue(refresh1.headers['set-cookie'], 'nexus_refresh_token');

    // Replay compromised token1
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`nexus_refresh_token=${token1}`]);

    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');
    expect(replayRes.headers['set-cookie'][0]).toContain('nexus_refresh_token=;');

    // token2 in the same family must now be revoked too
    const stored2 = await RefreshToken.findOne({ tokenHash: hashToken(token2) }).lean();
    expect(stored2.isRevoked).toBe(true);

    const useToken2 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`nexus_refresh_token=${token2}`]);
    expect(useToken2.status).toBe(401);
    expect(useToken2.body.error.code).toBe('REFRESH_TOKEN_REUSED');
  });

  it('handles concurrent refresh requests atomically (at most one succeeds)', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(userPayload);
    const token1 = extractCookieValue(reg.headers['set-cookie'], 'nexus_refresh_token');

    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', [`nexus_refresh_token=${token1}`]),
      request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', [`nexus_refresh_token=${token1}`]),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([200, 401]);
  });

  it('rejects refresh for inactive user and revokes family', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(userPayload);
    const token1 = extractCookieValue(reg.headers['set-cookie'], 'nexus_refresh_token');

    await User.updateOne(
      { email: userPayload.email },
      { $set: { isActive: false } }
    );

    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`nexus_refresh_token=${token1}`]);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
    expect(res.headers['set-cookie'][0]).toContain('nexus_refresh_token=;');

    const stored = await RefreshToken.findOne({ tokenHash: hashToken(token1) }).lean();
    expect(stored.isRevoked).toBe(true);
  });

  it('supports logout after rotation', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(userPayload);
    const token1 = extractCookieValue(reg.headers['set-cookie'], 'nexus_refresh_token');

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`nexus_refresh_token=${token1}`]);
    const token2 = extractCookieValue(refreshRes.headers['set-cookie'], 'nexus_refresh_token');

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', [`nexus_refresh_token=${token2}`]);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`nexus_refresh_token=${token2}`]);
    expect(afterLogout.status).toBe(401);
  });

  it('lists active sessions without token hashes and supports individual & bulk revocation', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(userPayload);
    const cookie1 = extractCookieValue(reg.headers['set-cookie'], 'nexus_refresh_token');

    const login2 = await request(app)
      .post('/api/v1/auth/login')
      .set('User-Agent', 'SecondDevice/1.0')
      .send({ email: userPayload.email, password: userPayload.password });
    const accessToken = login2.body.data.accessToken;
    const cookie2 = extractCookieValue(login2.headers['set-cookie'], 'nexus_refresh_token');

    // List sessions
    const listRes = await request(app)
      .get('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Cookie', [`nexus_refresh_token=${cookie2}`]);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.sessions).toHaveLength(2);
    for (const session of listRes.body.data.sessions) {
      expect(session.tokenHash).toBeUndefined();
      expect(session.id).toBeTruthy();
      expect(session.familyId).toBeTruthy();
    }
    const currentSession = listRes.body.data.sessions.find((s) => s.isCurrent);
    const otherSession = listRes.body.data.sessions.find((s) => !s.isCurrent);
    expect(currentSession).toBeTruthy();
    expect(otherSession).toBeTruthy();

    // Revoke individual session (otherSession)
    const delOne = await request(app)
      .delete(`/api/v1/auth/sessions/${otherSession.id}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(delOne.status).toBe(200);

    // Other session's refresh token is now revoked
    const refreshOther = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`nexus_refresh_token=${cookie1}`]);
    expect(refreshOther.status).toBe(401);

    // Revoke all remaining sessions
    const delAll = await request(app)
      .delete('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(delAll.status).toBe(200);
    expect(delAll.body.data.revokedCount).toBe(1);

    const listAfter = await request(app)
      .get('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(listAfter.body.data.sessions).toHaveLength(0);
  });
});
