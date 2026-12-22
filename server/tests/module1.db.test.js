const mongoose = require('mongoose');
const { parseEnv, env } = require('../src/config/env');
const { connectDB, disconnectDB, maskMongoUri } = require('../src/config/db');
const { sanitizeMeta } = require('../src/utils/logger');

describe('Module 1: Environment & MongoDB Configuration', () => {
  afterAll(async () => {
    await disconnectDB();
  });

  it('parses valid environment configuration', () => {
    const parsed = parseEnv({
      NODE_ENV: 'test',
      PORT: '5050',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/nexus_dev',
      MONGODB_TEST_URI: 'mongodb://127.0.0.1:27017/nexus_test',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      CLIENT_URL: 'http://localhost:5173',
    });

    expect(parsed.nodeEnv).toBe('test');
    expect(parsed.port).toBe(5050);
    expect(parsed.mongodbUri).toBe('mongodb://127.0.0.1:27017/nexus_test');
  });

  it('throws on missing or short JWT secrets and invalid MongoDB URI', () => {
    expect(() =>
      parseEnv({
        MONGODB_URI: 'http://invalid-uri',
        JWT_ACCESS_SECRET: 'short',
        JWT_REFRESH_SECRET: 'short',
      })
    ).toThrow(/Invalid environment configuration/);
  });

  it('masks credentials in MongoDB URIs and redacts sensitive log metadata', () => {
    expect(maskMongoUri('mongodb://admin:s3cr3t@localhost:27017/nexus')).toBe(
      'mongodb://***:***@localhost:27017/nexus'
    );

    const sanitized = sanitizeMeta({
      user: 'alex',
      password: 'my-password',
      nested: { refreshToken: 'secret-token' },
    });
    expect(sanitized.user).toBe('alex');
    expect(sanitized.password).toBe('[REDACTED]');
    expect(sanitized.nested.refreshToken).toBe('[REDACTED]');
  });

  it('rejects invalid URI when connecting to MongoDB', async () => {
    await expect(connectDB('not-a-mongo-uri')).rejects.toThrow(
      /invalid connection URI/i
    );
  });

  it('connects and disconnects cleanly against the isolated test database', async () => {
    const conn = await connectDB(env.mongodbTestUri);
    expect(conn.readyState).toBe(1);
    expect(mongoose.connection.name).toBe('nexus_test');

    await disconnectDB();
    expect(mongoose.connection.readyState).toBe(0);
  });
});
