const request = require('supertest');
const jwt = require('jsonwebtoken');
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

describe('Module 3: User Model & Authentication', () => {
  const validUser = {
    name: 'Alex Rivera',
    email: 'Alex.Rivera@Nexus.dev',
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

  it('registers a user, hashes password & refresh token, sets HttpOnly cookie, and omits passwordHash', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(validUser);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('alex.rivera@nexus.dev');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).toBeUndefined();

    const setCookie = res.headers['set-cookie'];
    expect(setCookie).toBeDefined();
    expect(setCookie[0]).toContain('HttpOnly');
    expect(setCookie[0]).toContain('SameSite=Lax');

    const rawRefresh = extractCookieValue(setCookie, 'nexus_refresh_token');
    expect(rawRefresh).toBeTruthy();

    // Verify only SHA-256 hash is stored in MongoDB
    const storedToken = await RefreshToken.findOne({
      tokenHash: hashToken(rawRefresh),
    });
    expect(storedToken).toBeTruthy();
    expect(storedToken.tokenHash).not.toBe(rawRefresh);
    expect(storedToken.isRevoked).toBe(false);
  });

  it('rejects duplicate email registration with 409', async () => {
    await request(app).post('/api/v1/auth/register').send(validUser);
    const dupRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validUser, email: 'alex.rivera@nexus.dev' });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.success).toBe(false);
    expect(dupRes.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('rejects invalid registration payload with 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: 'weak',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(3);
  });

  it('logs in a valid user and returns access token without passwordHash', async () => {
    await request(app).post('/api/v1/auth/register').send(validUser);

    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'alex.rivera@nexus.dev',
      password: 'Password123',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user.lastLoginAt).toBeTruthy();
  });

  it('returns identical generic 401 error for incorrect password and nonexistent user', async () => {
    await request(app).post('/api/v1/auth/register').send(validUser);

    const wrongPass = await request(app).post('/api/v1/auth/login').send({
      email: 'alex.rivera@nexus.dev',
      password: 'WrongPassword1',
    });

    const unknownUser = await request(app).post('/api/v1/auth/login').send({
      email: 'nobody@nexus.dev',
      password: 'Password123',
    });

    expect(wrongPass.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPass.body.message).toBe('Invalid email or password');
    expect(unknownUser.body.message).toBe('Invalid email or password');
    expect(wrongPass.body.error.code).toBe(unknownUser.body.error.code);
  });

  it('rejects inactive user accounts on login and /me', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(validUser);
    const token = reg.body.data.accessToken;

    await User.updateOne(
      { email: 'alex.rivera@nexus.dev' },
      { $set: { isActive: false } }
    );

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'alex.rivera@nexus.dev',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(403);
    expect(loginRes.body.error.code).toBe('ACCOUNT_INACTIVE');

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(403);
    expect(meRes.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('verifies access token claims on GET /api/v1/auth/me', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(validUser);
    const token = reg.body.data.accessToken;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('alex.rivera@nexus.dev');
    expect(meRes.body.data.user.passwordHash).toBeUndefined();

    // Missing token
    const noTokenRes = await request(app).get('/api/v1/auth/me');
    expect(noTokenRes.status).toBe(401);

    // Wrong token type / audience
    const forgedToken = jwt.sign(
      { sub: reg.body.data.user._id, type: 'refresh' },
      env.jwtAccessSecret,
      { algorithm: 'HS256', issuer: 'nexus-api', audience: 'nexus-client', expiresIn: '15m' }
    );
    const forgedRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${forgedToken}`);
    expect(forgedRes.status).toBe(401);
  });

  it('revokes refresh token family and clears cookie on logout', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(validUser);
    const rawRefresh = extractCookieValue(
      reg.headers['set-cookie'],
      'nexus_refresh_token'
    );

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', [`nexus_refresh_token=${rawRefresh}`]);

    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.success).toBe(true);
    expect(logoutRes.headers['set-cookie'][0]).toContain('nexus_refresh_token=;');

    const storedToken = await RefreshToken.findOne({
      tokenHash: hashToken(rawRefresh),
    });
    expect(storedToken.isRevoked).toBe(true);
    expect(storedToken.revokedAt).toBeTruthy();
  });
});
