const request = require('supertest');
const { z } = require('zod');
const { createApp } = require('../src/app');
const { env } = require('../src/config/env');
const validate = require('../src/middleware/validate');
const asyncHandler = require('../src/utils/asyncHandler');
const { sendSuccess } = require('../src/utils/apiResponse');

const testApp = createApp({
  extraRoutes(app) {
    const bodySchema = z.object({
      email: z.string().email(),
      age: z.number().int().min(18),
    });

    const querySchema = z.object({
      page: z.coerce.number().int().min(1).default(1),
    });

    app.post(
      '/api/v1/_test/validate',
      validate({ body: bodySchema, query: querySchema }),
      (req, res) => {
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Validated',
          data: { body: req.body, query: req.validatedQuery },
        });
      }
    );

    app.get(
      '/api/v1/_test/error/:type',
      asyncHandler(async (req) => {
        const { type } = req.params;
        if (type === 'cast') {
          const err = new Error('Cast to ObjectId failed');
          err.name = 'CastError';
          err.path = 'workspaceId';
          throw err;
        }
        if (type === 'duplicate') {
          const err = new Error('E11000 duplicate key error collection: users index: email_1');
          err.code = 11000;
          err.keyPattern = { email: 1 };
          throw err;
        }
        if (type === 'mongoose-val') {
          const err = new Error('User validation failed');
          err.name = 'ValidationError';
          err.errors = {
            name: { path: 'name', message: 'Name is required' },
          };
          throw err;
        }
        if (type === 'jwt-expired') {
          const err = new Error('jwt expired');
          err.name = 'TokenExpiredError';
          throw err;
        }
        if (type === 'jwt-invalid') {
          const err = new Error('invalid signature');
          err.name = 'JsonWebTokenError';
          throw err;
        }
        throw new Error('Sensitive internal DB connection string leaked');
      })
    );
  },
});

describe('Module 2: Express App & Centralized Middleware', () => {
  it('returns healthy status and correlation ID on GET /api/v1/health', async () => {
    const res = await request(testApp)
      .get('/api/v1/health')
      .set('X-Request-Id', 'req-12345678');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe('req-12345678');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data).toHaveProperty('uptime');
    expect(res.body.data).toHaveProperty('database');
  });

  it('returns standardized 404 response for unknown routes', async () => {
    const res = await request(testApp).get('/api/v1/unknown-route');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.data).toBeNull();
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.requestId).toBeTruthy();
  });

  it('handles malformed JSON payloads with 400 INVALID_JSON', async () => {
    const res = await request(testApp)
      .post('/api/v1/_test/validate')
      .set('Content-Type', 'application/json')
      .send('{"email": "broken');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('validates request body and query using Zod and returns field details', async () => {
    const badRes = await request(testApp)
      .post('/api/v1/_test/validate?page=0')
      .send({ email: 'not-an-email', age: 12 });

    expect(badRes.status).toBe(400);
    expect(badRes.body.success).toBe(false);
    expect(badRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(badRes.body.error.details.length).toBeGreaterThanOrEqual(2);

    const goodRes = await request(testApp)
      .post('/api/v1/_test/validate?page=2')
      .send({ email: 'alex@nexus.dev', age: 25, extraField: 'stripped' });

    expect(goodRes.status).toBe(200);
    expect(goodRes.body.data.query.page).toBe(2);
    expect(goodRes.body.data.body).toEqual({ email: 'alex@nexus.dev', age: 25 });
  });

  it('allows configured CLIENT_URL origin and rejects unauthorized CORS origins', async () => {
    const allowed = await request(testApp)
      .get('/api/v1/health')
      .set('Origin', env.clientUrl);

    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(env.clientUrl);
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const blocked = await request(testApp)
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example.com');

    expect(blocked.status).toBe(403);
    expect(blocked.body.success).toBe(false);
    expect(blocked.body.error.code).toBe('CORS_ERROR');
  });

  it('normalizes CastError, duplicate key, Mongoose ValidationError, and JWT errors', async () => {
    const castRes = await request(testApp).get('/api/v1/_test/error/cast');
    expect(castRes.status).toBe(400);
    expect(castRes.body.error.code).toBe('INVALID_ID');

    const dupRes = await request(testApp).get('/api/v1/_test/error/duplicate');
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_KEY');
    expect(dupRes.body.message).not.toContain('E11000');

    const valRes = await request(testApp).get('/api/v1/_test/error/mongoose-val');
    expect(valRes.status).toBe(400);
    expect(valRes.body.error.code).toBe('VALIDATION_ERROR');

    const expRes = await request(testApp).get('/api/v1/_test/error/jwt-expired');
    expect(expRes.status).toBe(401);
    expect(expRes.body.error.code).toBe('TOKEN_EXPIRED');

    const invRes = await request(testApp).get('/api/v1/_test/error/jwt-invalid');
    expect(invRes.status).toBe(401);
    expect(invRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('sanitizes unexpected 500 errors and hides stack traces in production', async () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const res = await request(testApp).get('/api/v1/_test/error/boom');
      expect(res.status).toBe(500);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.body.message).toBe('An unexpected internal error occurred');
      expect(res.body.error.stack).toBeUndefined();
    } finally {
      process.env.NODE_ENV = originalEnv;
    }
  });
});
