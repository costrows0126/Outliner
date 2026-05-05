jest.mock('../store', () => ({ saveOutline: jest.fn(), getOutline: jest.fn() }));
jest.mock('../claude', () => ({ generateOutline: jest.fn() }));

const request = require('supertest');
const bcrypt = require('bcryptjs');

let app;

beforeAll(() => {
  process.env.SESSION_SECRET = 'test-secret';
  process.env.ADMIN_USER = 'admin';
  process.env.ADMIN_PASS_HASH = bcrypt.hashSync('password123', 10);
  app = require('../server');
});

describe('GET /', () => {
  it('serves the login page when not authenticated', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
  });

  it('redirects to /app when already authenticated', async () => {
    const agent = request.agent(app);
    await agent
      .post('/login')
      .send('username=admin&password=password123')
      .set('Content-Type', 'application/x-www-form-urlencoded');
    const res = await agent.get('/');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/app');
  });
});

describe('POST /login', () => {
  it('redirects to /app on valid credentials', async () => {
    const res = await request(app)
      .post('/login')
      .send('username=admin&password=password123')
      .set('Content-Type', 'application/x-www-form-urlencoded');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/app');
  });

  it('redirects to /?error=1 on wrong password', async () => {
    const res = await request(app)
      .post('/login')
      .send('username=admin&password=wrongpassword')
      .set('Content-Type', 'application/x-www-form-urlencoded');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/?error=1');
  });

  it('redirects to /?error=1 on unknown username', async () => {
    const res = await request(app)
      .post('/login')
      .send('username=hacker&password=password123')
      .set('Content-Type', 'application/x-www-form-urlencoded');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/?error=1');
  });
});

describe('GET /app', () => {
  it('returns 401 when not authenticated', async () => {
    const res = await request(app).get('/app');
    expect(res.status).toBe(401);
  });
});
