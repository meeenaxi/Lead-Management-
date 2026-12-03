// These tests exercise app.js directly (no live MongoDB connection and no
// open port needed — app.js only builds the Express app, see its header
// comment). They cover the parts of the API that don't need a database:
// auth gating, request validation, the health check and the 404 handler.
// Routes that actually touch MongoDB are exercised manually (see README
// "Trying the API" section) since this environment has no local Mongo.

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const request = require('supertest');
const app = require('../app');

describe('GET /', () => {
  test('returns the API welcome payload', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/Lead & Workforce Management API/);
    expect(res.body.endpoints).toHaveProperty('employees');
  });
});

describe('GET /api/health', () => {
  test('reports status ok even without a database connection', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body).toHaveProperty('database');
  });
});

describe('404 handler', () => {
  test('returns a structured 404 for an unknown route', async () => {
    const res = await request(app).get('/api/not-a-real-route');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('auth gating (protect middleware)', () => {
  const protectedRoutes = [
    ['get', '/api/employees'],
    ['get', '/api/performance'],
    ['get', '/api/customers'],
    ['get', '/api/campaigns'],
    ['get', '/api/commission/rules'],
    ['get', '/api/analytics/top-performers'],
  ];

  test.each(protectedRoutes)('%s %s rejects a request with no token', async (method, path) => {
    const res = await request(app)[method](path);
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('rejects a malformed/invalid token', async () => {
    const res = await request(app)
      .get('/api/employees')
      .set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/login validation', () => {
  test('rejects a login with no email or password', async () => {
    const res = await request(app).post('/api/auth/login').send({});
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe('POST /api/auth/register validation', () => {
  test('rejects a weak/invalid registration payload', async () => {
    const res = await request(app).post('/api/auth/register').send({
      username: 'ab',          // too short
      email: 'not-an-email',   // invalid
      password: '123',         // too short
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Validation failed/);
    const fields = res.body.errors.map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['username', 'email', 'password']));
  });
});
