const request = require('supertest');
const { app } = require('../src/app');
const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const User = require('../src/models/User');
const RefreshToken = require('../src/models/RefreshToken');

describe('Module 13 (Phase 6): User Profile & Password Management', () => {
  beforeAll(async () => {
    await connectDB(env.mongodbTestUri);
    await Promise.all([User.syncIndexes(), RefreshToken.syncIndexes()]);
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), RefreshToken.deleteMany({})]);
  });

  afterAll(async () => {
    await Promise.all([User.deleteMany({}), RefreshToken.deleteMany({})]);
    await disconnectDB();
  });

  it('updates user profile fields and rejects mass-assignment fields', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Samira Patel',
      email: 'samira@nexus.dev',
      password: 'Password123',
    });
    const token = reg.body.data.accessToken;

    const patchRes = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Samira P.',
        jobTitle: 'Senior Engineer',
        preferences: { theme: 'light', emailNotifications: false },
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.user.name).toBe('Samira P.');
    expect(patchRes.body.data.user.jobTitle).toBe('Senior Engineer');
    expect(patchRes.body.data.user.preferences.theme).toBe('light');
    expect(patchRes.body.data.user.passwordHash).toBeUndefined();

    // Reject unknown/protected fields
    const badRes = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ isActive: false });
    expect(badRes.status).toBe(400);
  });

  it('changes password, verifies current password, and revokes all active refresh sessions', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Samira Patel',
      email: 'samira@nexus.dev',
      password: 'Password123',
    });
    const token = reg.body.data.accessToken;
    const userId = reg.body.data.user._id;

    // Wrong current password -> 400
    const wrongCurrent = await request(app)
      .patch('/api/v1/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'WrongPassword1', newPassword: 'NewPassword123' });
    expect(wrongCurrent.status).toBe(400);
    expect(wrongCurrent.body.error.code).toBe('INVALID_CURRENT_PASSWORD');

    // Valid password change -> 200 & revokes all refresh tokens
    const okRes = await request(app)
      .patch('/api/v1/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'Password123', newPassword: 'NewPassword123' });
    expect(okRes.status).toBe(200);

    const activeTokens = await RefreshToken.countDocuments({
      userId,
      isRevoked: false,
    });
    expect(activeTokens).toBe(0);

    // Login works with new password
    const newLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'samira@nexus.dev',
      password: 'NewPassword123',
    });
    expect(newLogin.status).toBe(200);
  });
});
