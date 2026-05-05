jest.mock('../store', () => ({ saveOutline: jest.fn(), getOutline: jest.fn() }));
jest.mock('../claude', () => ({ generateOutline: jest.fn() }));

const request = require('supertest');
const bcrypt = require('bcryptjs');
const { saveOutline, getOutline } = require('../store');
const { generateOutline } = require('../claude');

let app;
let agent;

beforeAll(() => {
  process.env.SESSION_SECRET = 'api-test-secret';
  process.env.ADMIN_USER = 'admin';
  process.env.ADMIN_PASS_HASH = bcrypt.hashSync('password123', 10);
  app = require('../server');
});

beforeEach(async () => {
  jest.clearAllMocks();
  agent = request.agent(app);
  await agent
    .post('/login')
    .send('username=admin&password=password123')
    .set('Content-Type', 'application/x-www-form-urlencoded');
});

const mockBlogOutline = {
  format: 'blog',
  topic: 'Node.js',
  sections: [{ title: 'Intro', talking_points: ['Fast'], source_links: ['https://nodejs.org'] }],
};

describe('POST /api/generate', () => {
  it('returns 401 without session', async () => {
    const res = await request(app)
      .post('/api/generate')
      .send({ topic: 'Node.js', format: 'blog' });
    expect(res.status).toBe(401);
  });

  it('returns outline JSON for valid request', async () => {
    generateOutline.mockResolvedValue(mockBlogOutline);
    const res = await agent.post('/api/generate').send({ topic: 'Node.js', format: 'blog' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(mockBlogOutline);
    expect(generateOutline).toHaveBeenCalledWith('Node.js', 'blog');
  });

  it('returns 400 if topic is missing', async () => {
    const res = await agent.post('/api/generate').send({ format: 'blog' });
    expect(res.status).toBe(400);
  });

  it('returns 500 on Claude error', async () => {
    generateOutline.mockRejectedValue(new Error('API rate limit'));
    const res = await agent
      .post('/api/generate')
      .send({ topic: 'Node.js', format: 'blog' });
    expect(res.status).toBe(500);
    expect(res.body.error).toContain('API rate limit');
  });
});

describe('POST /api/save', () => {
  it('saves outline and returns numeric id', async () => {
    saveOutline.mockReturnValue({ id: 42 });
    const res = await agent.post('/api/save').send({
      topic: 'Node.js',
      format: 'blog',
      structure: mockBlogOutline,
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 42 });
    expect(saveOutline).toHaveBeenCalledWith({
      topic: 'Node.js',
      format: 'blog',
      structure: mockBlogOutline,
    });
  });

  it('returns 400 if structure is missing', async () => {
    const res = await agent.post('/api/save').send({ topic: 'Node.js', format: 'blog' });
    expect(res.status).toBe(400);
  });

  it('returns 401 without session', async () => {
    const res = await request(app).post('/api/save').send({
      topic: 'Node.js',
      format: 'blog',
      structure: mockBlogOutline,
    });
    expect(res.status).toBe(401);
  });

  it('returns 500 on store error', async () => {
    saveOutline.mockImplementation(() => { throw new Error('disk full'); });
    const res = await agent.post('/api/save').send({
      topic: 'Node.js',
      format: 'blog',
      structure: mockBlogOutline,
    });
    expect(res.status).toBe(500);
    expect(res.body.error).toContain('disk full');
  });

  it('returns 400 for invalid format', async () => {
    const res = await agent.post('/api/save').send({
      topic: 'Node.js',
      format: 'pdf',
      structure: mockBlogOutline,
    });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/export', () => {
  it('returns 404 if outline not found', async () => {
    getOutline.mockReturnValue(null);
    const res = await agent.get('/api/export?id=999&format=blog&ext=md');
    expect(res.status).toBe(404);
  });

  it('streams a markdown file for blog format', async () => {
    getOutline.mockReturnValue({
      id: 1,
      topic: 'Node.js',
      format: 'blog',
      structure: JSON.stringify(mockBlogOutline),
    });
    const res = await agent.get('/api/export?id=1&format=blog&ext=md');
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('.md');
    expect(res.text).toContain('# Node.js');
  });

  it('streams a docx file for blog format', async () => {
    getOutline.mockReturnValue({
      id: 1,
      topic: 'Node.js',
      format: 'blog',
      structure: JSON.stringify(mockBlogOutline),
    });
    const res = await agent.get('/api/export?id=1&format=blog&ext=docx');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('wordprocessingml');
  });

  it('extracts the blog sub-outline when saved format is both', async () => {
    const bothStructure = { blog: mockBlogOutline, video: { format: 'video', topic: 'Node.js', sections: [] } };
    getOutline.mockReturnValue({
      id: 2,
      topic: 'Node.js',
      format: 'both',
      structure: JSON.stringify(bothStructure),
    });
    const res = await agent.get('/api/export?id=2&format=blog&ext=md');
    expect(res.status).toBe(200);
    expect(res.text).toContain('# Node.js');
  });

  it('returns 401 without session', async () => {
    const res = await request(app).get('/api/export?id=1&format=blog&ext=md');
    expect(res.status).toBe(401);
  });

  it('returns 400 for format=both on export', async () => {
    const res = await agent.get('/api/export?id=1&format=both&ext=md');
    expect(res.status).toBe(400);
  });
});
