# Outliner AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single-user Express app that generates AI-powered research outlines (Blog/Video/Both) via Claude, lets the user drag-and-reorder sections, save to MariaDB, and export as `.md` or `.docx`.

**Architecture:** Monolithic Express app serving a static login page from `public/` and a protected app view from `views/`. All routes, DB access, and Claude calls live in one process. No build step — Tailwind and SortableJS loaded from CDN. Lambda-compatible via `serverless-http` in future.

**Tech Stack:** Node.js, Express, MariaDB (`mariadb` npm), Anthropic SDK (`anthropic`), bcryptjs, express-session, docx, dotenv, Jest, supertest

---

## File Map

| File | Responsibility |
|---|---|
| `server.js` | Express entry point — routes, session middleware, static serving |
| `db.js` | MariaDB connection pool; single `query(sql, params)` export |
| `claude.js` | Claude API call; returns parsed outline JSON |
| `export.js` | Pure functions: `toMarkdown(outline, format)`, `toDocx(outline, format)` |
| `schema.sql` | DDL for the `outlines` table |
| `.env` | Secrets and connection config |
| `public/index.html` | Login page — served statically |
| `views/app.html` | Outline editor — served only through authenticated `/app` route |
| `tests/export.test.js` | Unit tests for export functions |
| `tests/claude.test.js` | Unit tests for Claude integration (mocked SDK) |
| `tests/auth.test.js` | Supertest for login/logout routes |
| `tests/api.test.js` | Supertest for `/api/generate`, `/api/save`, `/api/export` |

---

## Task 1: Project Initialization

**Files:**
- Create: `package.json`
- Create: `.env.example`
- Create: `.gitignore`

- [ ] **Step 1: Initialize npm and install dependencies**

```bash
cd /Users/chrisostrowski/Projects/Outliner
npm init -y
npm install express mariadb anthropic bcryptjs express-session docx dotenv
npm install --save-dev jest supertest
```

Expected: `node_modules/` created, no errors.

- [ ] **Step 2: Update package.json scripts**

In `package.json`, replace the `"scripts"` section and add a `"jest"` key:

```json
"scripts": {
  "start": "node server.js",
  "test": "jest --runInBand --forceExit"
},
"jest": {
  "testEnvironment": "node"
}
```

- [ ] **Step 3: Create .env.example**

Create `.env.example`:

```
DB_HOST=192.168.1.111
DB_PORT=3308
DB_USER=
DB_PASS=
DB_NAME=outliner_db
CLAUDE_API_KEY=
SESSION_SECRET=
ADMIN_USER=admin
ADMIN_PASS_HASH=
PORT=3000
```

- [ ] **Step 4: Create .gitignore**

Create `.gitignore`:

```
node_modules/
.env
```

- [ ] **Step 5: Create .env and generate password hash**

```bash
cp .env.example .env
```

Fill in `DB_USER`, `DB_PASS`, `CLAUDE_API_KEY`, and `SESSION_SECRET` (any random string).

Generate `ADMIN_PASS_HASH`:

```bash
node -e "const b=require('bcryptjs'); b.hash('yourpassword',10).then(h=>console.log(h))"
```

Paste the printed hash into `.env` as the value of `ADMIN_PASS_HASH`.

- [ ] **Step 6: Commit**

```bash
git init
git add package.json package-lock.json .gitignore .env.example
git commit -m "chore: initialize project"
```

---

## Task 2: Database Schema + db.js

**Files:**
- Create: `schema.sql`
- Create: `db.js`

- [ ] **Step 1: Create schema.sql**

Create `schema.sql`:

```sql
CREATE TABLE IF NOT EXISTS outlines (
    id INT AUTO_INCREMENT PRIMARY KEY,
    topic VARCHAR(255) NOT NULL,
    format ENUM('blog', 'video', 'both') NOT NULL,
    structure JSON NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

- [ ] **Step 2: Run schema against local MariaDB**

```bash
mysql -h 192.168.1.111 -P 3308 -u YOUR_DB_USER -p outliner_db < schema.sql
```

Expected: no errors. Verify: `mysql -h 192.168.1.111 -P 3308 -u YOUR_DB_USER -p outliner_db -e "DESCRIBE outlines;"` shows the five columns.

- [ ] **Step 3: Create db.js**

Create `db.js`:

```javascript
require('dotenv').config();
const mariadb = require('mariadb');

const pool = mariadb.createPool({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  connectionLimit: 5,
});

async function query(sql, params) {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(sql, params);
  } finally {
    if (conn) conn.release();
  }
}

module.exports = { query };
```

- [ ] **Step 4: Smoke-test the connection**

```bash
node -e "require('./db').query('SELECT 1').then(r => console.log('DB OK', r)).catch(console.error)"
```

Expected output: `DB OK [ { '1': 1n } ]`

- [ ] **Step 5: Commit**

```bash
git add schema.sql db.js
git commit -m "feat: database schema and connection pool"
```

---

## Task 3: Export Functions (TDD)

**Files:**
- Create: `export.js`
- Create: `tests/export.test.js`

- [ ] **Step 1: Write the failing tests**

Create `tests/export.test.js`:

```javascript
const { toMarkdown, toDocx } = require('../export');

const blogOutline = {
  format: 'blog',
  topic: 'Node.js Best Practices',
  sections: [
    {
      title: 'Error Handling',
      talking_points: ['Use try/catch', 'Log errors centrally'],
      source_links: ['https://nodejs.org/docs'],
    },
  ],
};

const videoOutline = {
  format: 'video',
  topic: 'Node.js Tips',
  sections: [
    {
      segment: 'Hook',
      script_notes: 'Open with a surprising statistic.',
      talking_points: ['Node handles 10k req/sec', 'Used by Netflix'],
      source_links: ['https://nodejs.org'],
    },
  ],
};

describe('toMarkdown', () => {
  it('generates blog markdown with heading and bullets', () => {
    const md = toMarkdown(blogOutline, 'blog');
    expect(md).toContain('# Node.js Best Practices');
    expect(md).toContain('## Error Handling');
    expect(md).toContain('- Use try/catch');
    expect(md).toContain('- Source: https://nodejs.org/docs');
  });

  it('generates video markdown with segment and script notes', () => {
    const md = toMarkdown(videoOutline, 'video');
    expect(md).toContain('# Node.js Tips');
    expect(md).toContain('### Hook');
    expect(md).toContain('> Open with a surprising statistic.');
    expect(md).toContain('- Node handles 10k req/sec');
    expect(md).toContain('- Source: https://nodejs.org');
  });
});

describe('toDocx', () => {
  it('returns a Buffer for blog outline', async () => {
    const buf = await toDocx(blogOutline, 'blog');
    expect(buf).toBeInstanceOf(Buffer);
    expect(buf.length).toBeGreaterThan(0);
  });

  it('returns a Buffer for video outline', async () => {
    const buf = await toDocx(videoOutline, 'video');
    expect(buf).toBeInstanceOf(Buffer);
    expect(buf.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npm test -- tests/export.test.js
```

Expected: FAIL — `Cannot find module '../export'`

- [ ] **Step 3: Create export.js**

Create `export.js`:

```javascript
const { Document, Packer, Paragraph, HeadingLevel, TextRun } = require('docx');

function blogSectionToMd(section) {
  const points = section.talking_points.map(p => `- ${p}`).join('\n');
  const sources = section.source_links.map(s => `- Source: ${s}`).join('\n');
  return `## ${section.title}\n${points}\n${sources}`;
}

function videoSectionToMd(section) {
  const points = section.talking_points.map(p => `- ${p}`).join('\n');
  const sources = section.source_links.map(s => `- Source: ${s}`).join('\n');
  return `### ${section.segment}\n> ${section.script_notes}\n${points}\n${sources}`;
}

function toMarkdown(outline, format) {
  const header = `# ${outline.topic}\n\n`;
  if (format === 'blog') {
    return header + outline.sections.map(blogSectionToMd).join('\n\n');
  }
  return header + outline.sections.map(videoSectionToMd).join('\n\n');
}

function blogSectionToDocx(section) {
  return [
    new Paragraph({ text: section.title, heading: HeadingLevel.HEADING_2 }),
    ...section.talking_points.map(p => new Paragraph({ text: p, bullet: { level: 0 } })),
    ...section.source_links.map(s => new Paragraph({ text: `Source: ${s}` })),
  ];
}

function videoSectionToDocx(section) {
  return [
    new Paragraph({ text: section.segment, heading: HeadingLevel.HEADING_2 }),
    new Paragraph({ children: [new TextRun({ text: section.script_notes, italics: true })] }),
    ...section.talking_points.map(p => new Paragraph({ text: p, bullet: { level: 0 } })),
    ...section.source_links.map(s => new Paragraph({ text: `Source: ${s}` })),
  ];
}

async function toDocx(outline, format) {
  const topicParagraph = new Paragraph({ text: outline.topic, heading: HeadingLevel.HEADING_1 });
  const sectionParagraphs = format === 'blog'
    ? outline.sections.flatMap(blogSectionToDocx)
    : outline.sections.flatMap(videoSectionToDocx);

  const doc = new Document({
    sections: [{ children: [topicParagraph, ...sectionParagraphs] }],
  });
  return Packer.toBuffer(doc);
}

module.exports = { toMarkdown, toDocx };
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npm test -- tests/export.test.js
```

Expected: PASS — 4 tests passing.

- [ ] **Step 5: Commit**

```bash
git add export.js tests/export.test.js
git commit -m "feat: export functions for markdown and docx"
```

---

## Task 4: Claude Integration (TDD)

**Files:**
- Create: `claude.js`
- Create: `tests/claude.test.js`

- [ ] **Step 1: Write the failing tests**

Create `tests/claude.test.js`:

```javascript
jest.mock('@anthropic-ai/sdk');

const Anthropic = require('@anthropic-ai/sdk');
const { generateOutline } = require('../claude');

const mockBlogResponse = {
  format: 'blog',
  topic: 'Node.js',
  sections: [{ title: 'Intro', talking_points: ['Fast'], source_links: ['https://nodejs.org'] }],
};

beforeEach(() => {
  process.env.CLAUDE_API_KEY = 'test-key';
  Anthropic.mockImplementation(() => ({
    messages: {
      create: jest.fn().mockResolvedValue({
        content: [{ text: JSON.stringify(mockBlogResponse) }],
      }),
    },
  }));
});

describe('generateOutline', () => {
  it('returns parsed JSON for blog format', async () => {
    const result = await generateOutline('Node.js', 'blog');
    expect(result).toEqual(mockBlogResponse);
  });

  it('throws on invalid JSON response from Claude', async () => {
    Anthropic.mockImplementation(() => ({
      messages: {
        create: jest.fn().mockResolvedValue({
          content: [{ text: 'not valid json' }],
        }),
      },
    }));
    await expect(generateOutline('Node.js', 'blog')).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npm test -- tests/claude.test.js
```

Expected: FAIL — `Cannot find module '../claude'`

- [ ] **Step 3: Create claude.js**

Create `claude.js`:

```javascript
require('dotenv').config();
const Anthropic = require('@anthropic-ai/sdk');

const BLOG_SCHEMA = JSON.stringify({
  format: 'blog',
  topic: 'string',
  sections: [{ title: 'string', talking_points: ['string'], source_links: ['string'] }],
}, null, 2);

const VIDEO_SCHEMA = JSON.stringify({
  format: 'video',
  topic: 'string',
  sections: [{ segment: 'string', script_notes: 'string', talking_points: ['string'], source_links: ['string'] }],
}, null, 2);

const BOTH_SCHEMA = JSON.stringify({
  blog: { format: 'blog', topic: 'string', sections: [{ title: 'string', talking_points: ['string'], source_links: ['string'] }] },
  video: { format: 'video', topic: 'string', sections: [{ segment: 'string', script_notes: 'string', talking_points: ['string'], source_links: ['string'] }] },
}, null, 2);

function getSchema(format) {
  if (format === 'blog') return BLOG_SCHEMA;
  if (format === 'video') return VIDEO_SCHEMA;
  return BOTH_SCHEMA;
}

async function generateOutline(topic, format) {
  const client = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY });
  const schema = getSchema(format);

  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 4096,
    messages: [
      {
        role: 'user',
        content: `You are a research assistant. The user wants a ${format} outline on the topic: "${topic}".\n\nReturn ONLY valid JSON matching this schema — no commentary, no markdown fences:\n\n${schema}`,
      },
    ],
  });

  const text = message.content[0].text;
  return JSON.parse(text);
}

module.exports = { generateOutline };
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npm test -- tests/claude.test.js
```

Expected: PASS — 2 tests passing.

- [ ] **Step 5: Commit**

```bash
git add claude.js tests/claude.test.js
git commit -m "feat: Claude API integration for outline generation"
```

---

## Task 5: Express Server — Auth Routes (TDD)

**Files:**
- Create: `server.js`
- Create: `public/index.html` (placeholder)
- Create: `views/app.html` (placeholder)
- Create: `tests/auth.test.js`

- [ ] **Step 1: Write the failing auth tests**

Create `tests/auth.test.js`:

```javascript
jest.mock('../db', () => ({ query: jest.fn() }));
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
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npm test -- tests/auth.test.js
```

Expected: FAIL — `Cannot find module '../server'`

- [ ] **Step 3: Create placeholder HTML files**

```bash
mkdir -p public views
```

Create `public/index.html`:

```html
<!DOCTYPE html><html><body>Login</body></html>
```

Create `views/app.html`:

```html
<!DOCTYPE html><html><body>App</body></html>
```

- [ ] **Step 4: Create server.js**

Create `server.js`:

```javascript
require('dotenv').config();
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const path = require('path');

const { query } = require('./db');
const { generateOutline } = require('./claude');
const { toMarkdown, toDocx } = require('./export');

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false },
}));
app.use(express.static(path.join(__dirname, 'public')));

function requireAuth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

app.get('/', (req, res) => {
  if (req.session.user) return res.redirect('/app');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/app', requireAuth, (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'app.html'));
});

app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (username !== process.env.ADMIN_USER) return res.redirect('/?error=1');
  const valid = await bcrypt.compare(password, process.env.ADMIN_PASS_HASH);
  if (!valid) return res.redirect('/?error=1');
  req.session.user = username;
  res.redirect('/app');
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

app.post('/api/generate', requireAuth, async (req, res) => {
  const { topic, format } = req.body;
  if (!topic || !format) return res.status(400).json({ error: 'topic and format are required' });
  try {
    const outline = await generateOutline(topic, format);
    res.json(outline);
  } catch (err) {
    res.status(500).json({ error: `Failed to generate outline: ${err.message}` });
  }
});

app.post('/api/save', requireAuth, async (req, res) => {
  const { topic, format, structure } = req.body;
  if (!topic || !format || !structure) return res.status(400).json({ error: 'topic, format, and structure are required' });
  try {
    const result = await query(
      'INSERT INTO outlines (topic, format, structure) VALUES (?, ?, ?)',
      [topic, format, JSON.stringify(structure)]
    );
    res.json({ id: Number(result.insertId) });
  } catch (err) {
    res.status(500).json({ error: `Failed to save: ${err.message}` });
  }
});

app.get('/api/export', requireAuth, async (req, res) => {
  const { id, format, ext } = req.query;
  if (!id || !format || !ext) return res.status(400).json({ error: 'id, format, and ext are required' });
  try {
    const rows = await query('SELECT * FROM outlines WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ error: 'Outline not found' });
    const row = rows[0];
    let structure = typeof row.structure === 'string' ? JSON.parse(row.structure) : row.structure;
    if (row.format === 'both') structure = structure[format];
    const slug = row.topic.replace(/[^a-z0-9]/gi, '-').toLowerCase();
    if (ext === 'md') {
      const md = toMarkdown(structure, format);
      res.setHeader('Content-Disposition', `attachment; filename="${slug}.md"`);
      res.setHeader('Content-Type', 'text/markdown');
      return res.send(md);
    }
    if (ext === 'docx') {
      const buf = await toDocx(structure, format);
      res.setHeader('Content-Disposition', `attachment; filename="${slug}.docx"`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      return res.send(buf);
    }
    res.status(400).json({ error: 'ext must be md or docx' });
  } catch (err) {
    res.status(500).json({ error: `Export failed: ${err.message}` });
  }
});

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Outliner running on http://localhost:${PORT}`));
}

module.exports = app;
```

- [ ] **Step 5: Run auth tests to verify they pass**

```bash
npm test -- tests/auth.test.js
```

Expected: PASS — 5 tests passing.

- [ ] **Step 6: Commit**

```bash
git add server.js public/index.html views/app.html tests/auth.test.js
git commit -m "feat: Express server scaffold with session auth"
```

---

## Task 6: API Routes (TDD)

**Files:**
- Create: `tests/api.test.js`
- (server.js already has the routes — this task writes and passes the tests)

- [ ] **Step 1: Write the failing API tests**

Create `tests/api.test.js`:

```javascript
jest.mock('../db', () => ({ query: jest.fn() }));
jest.mock('../claude', () => ({ generateOutline: jest.fn() }));

const request = require('supertest');
const bcrypt = require('bcryptjs');
const { query } = require('../db');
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
    const res = await agent
      .post('/api/generate')
      .send({ topic: 'Node.js', format: 'blog' });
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
    query.mockResolvedValue({ insertId: 42n });
    const res = await agent.post('/api/save').send({
      topic: 'Node.js',
      format: 'blog',
      structure: mockBlogOutline,
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 42 });
    expect(query).toHaveBeenCalledWith(
      'INSERT INTO outlines (topic, format, structure) VALUES (?, ?, ?)',
      ['Node.js', 'blog', JSON.stringify(mockBlogOutline)]
    );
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
});

describe('GET /api/export', () => {
  it('returns 404 if outline not found', async () => {
    query.mockResolvedValue([]);
    const res = await agent.get('/api/export?id=999&format=blog&ext=md');
    expect(res.status).toBe(404);
  });

  it('streams a markdown file for blog format', async () => {
    query.mockResolvedValue([{
      id: 1,
      topic: 'Node.js',
      format: 'blog',
      structure: JSON.stringify(mockBlogOutline),
    }]);
    const res = await agent.get('/api/export?id=1&format=blog&ext=md');
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('.md');
    expect(res.text).toContain('# Node.js');
  });

  it('streams a docx file for blog format', async () => {
    query.mockResolvedValue([{
      id: 1,
      topic: 'Node.js',
      format: 'blog',
      structure: JSON.stringify(mockBlogOutline),
    }]);
    const res = await agent.get('/api/export?id=1&format=blog&ext=docx');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('wordprocessingml');
  });

  it('extracts the blog sub-outline when saved format is both', async () => {
    const bothStructure = { blog: mockBlogOutline, video: { format: 'video', topic: 'Node.js', sections: [] } };
    query.mockResolvedValue([{
      id: 2,
      topic: 'Node.js',
      format: 'both',
      structure: JSON.stringify(bothStructure),
    }]);
    const res = await agent.get('/api/export?id=2&format=blog&ext=md');
    expect(res.status).toBe(200);
    expect(res.text).toContain('# Node.js');
  });

  it('returns 401 without session', async () => {
    const res = await request(app).get('/api/export?id=1&format=blog&ext=md');
    expect(res.status).toBe(401);
  });
});
```

- [ ] **Step 2: Run API tests**

```bash
npm test -- tests/api.test.js
```

Expected: PASS — 11 tests passing.

- [ ] **Step 3: Run the full test suite**

```bash
npm test
```

Expected: All tests pass across all four test files.

- [ ] **Step 4: Commit**

```bash
git add tests/api.test.js
git commit -m "test: API route test suite"
```

---

## Task 7: Login Page

**Files:**
- Modify: `public/index.html`

- [ ] **Step 1: Replace the login page placeholder**

Replace `public/index.html` with:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Outliner AI — Login</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="min-h-screen bg-gray-100 flex items-center justify-center">
  <div class="bg-white p-8 rounded-xl shadow-md w-full max-w-sm">
    <h1 class="text-2xl font-bold text-gray-800 mb-6 text-center">Outliner AI</h1>
    <form method="POST" action="/login" class="space-y-4">
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Username</label>
        <input name="username" type="text" required autocomplete="username"
          class="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Password</label>
        <input name="password" type="password" required autocomplete="current-password"
          class="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
      </div>
      <button type="submit"
        class="w-full bg-indigo-600 text-white py-2 rounded-lg font-semibold hover:bg-indigo-700 transition">
        Log In
      </button>
    </form>
    <p id="error-msg" class="mt-4 text-center text-red-500 text-sm hidden">
      Invalid username or password.
    </p>
  </div>
  <script>
    if (new URLSearchParams(window.location.search).get('error')) {
      document.getElementById('error-msg').classList.remove('hidden');
    }
  </script>
</body>
</html>
```

- [ ] **Step 2: Manual test**

```bash
npm start
```

Open `http://localhost:3000`. Verify:
1. Login form renders correctly
2. Submitting wrong credentials shows the error message
3. Submitting correct credentials (from `.env`) redirects to `/app` (placeholder page)

- [ ] **Step 3: Commit**

```bash
git add public/index.html
git commit -m "feat: login page UI"
```

---

## Task 8: App Editor

**Files:**
- Modify: `views/app.html`

- [ ] **Step 1: Replace the app placeholder**

Replace `views/app.html` with:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Outliner AI</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdn.jsdelivr.net/npm/sortablejs@1.15.2/Sortable.min.js"></script>
</head>
<body class="min-h-screen bg-gray-100 pb-20">

  <!-- Top bar -->
  <div class="bg-white border-b border-gray-200 px-6 py-4 flex flex-wrap items-center gap-3">
    <h1 class="text-xl font-bold text-indigo-600">Outliner AI</h1>
    <input id="topic" type="text" placeholder="Enter a topic..."
      class="flex-1 min-w-48 border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
    <select id="format"
      class="border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500">
      <option value="blog">Blog</option>
      <option value="video">Video</option>
      <option value="both">Both</option>
    </select>
    <button onclick="generate()"
      class="bg-indigo-600 text-white px-5 py-2 rounded-lg font-semibold hover:bg-indigo-700 transition">
      Generate
    </button>
    <form method="POST" action="/logout" class="ml-auto">
      <button type="submit" class="text-sm text-gray-500 hover:text-gray-700">Log out</button>
    </form>
  </div>

  <!-- Main area -->
  <div class="p-6">
    <p id="status" class="text-gray-500 text-sm mb-4"></p>
    <div id="cards"></div>
  </div>

  <!-- Bottom bar -->
  <div class="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-6 py-3 flex items-center gap-3 flex-wrap">
    <button id="save-btn" onclick="save()" disabled
      class="bg-green-600 text-white px-5 py-2 rounded-lg font-semibold hover:bg-green-700 transition disabled:opacity-40 disabled:cursor-not-allowed">
      Save
    </button>
    <div id="export-area" class="flex gap-2 flex-wrap"></div>
  </div>

  <script>
    let currentOutline = null;
    let savedId = null;
    let sortableInstances = [];

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function setStatus(msg) {
      document.getElementById('status').textContent = msg;
    }

    function updateBottomBar() {
      const saveBtn = document.getElementById('save-btn');
      const exportArea = document.getElementById('export-area');
      saveBtn.disabled = !currentOutline;

      if (!savedId) {
        exportArea.innerHTML = currentOutline
          ? '<span class="text-sm text-gray-500">Save to enable export</span>'
          : '';
        return;
      }

      const format = document.getElementById('format').value;
      const btnClass = 'bg-gray-700 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-800 transition';

      if (format === 'both') {
        exportArea.innerHTML = `
          <button onclick="exportFile('blog','md')" class="${btnClass}">Blog .md</button>
          <button onclick="exportFile('blog','docx')" class="${btnClass}">Blog .docx</button>
          <button onclick="exportFile('video','md')" class="${btnClass}">Video .md</button>
          <button onclick="exportFile('video','docx')" class="${btnClass}">Video .docx</button>
        `;
      } else {
        exportArea.innerHTML = `
          <button onclick="exportFile('${escapeHtml(format)}','md')" class="${btnClass}">Export .md</button>
          <button onclick="exportFile('${escapeHtml(format)}','docx')" class="${btnClass}">Export .docx</button>
        `;
      }
    }

    function makeBlogCard(section) {
      const card = document.createElement('div');
      card.className = 'bg-white rounded-lg shadow p-4 cursor-grab active:cursor-grabbing';
      card.dataset.sectionJson = JSON.stringify(section);
      card.innerHTML = `
        <h3 class="font-semibold text-gray-800">${escapeHtml(section.title)}</h3>
        <ul class="mt-2 list-disc list-inside text-sm text-gray-600 space-y-1">
          ${section.talking_points.map(p => `<li>${escapeHtml(p)}</li>`).join('')}
        </ul>
        <div class="mt-2 text-xs text-indigo-500 space-y-0.5">
          ${section.source_links.map(s => `<a href="${escapeHtml(s)}" target="_blank" class="block truncate hover:underline">${escapeHtml(s)}</a>`).join('')}
        </div>
      `;
      return card;
    }

    function makeVideoCard(section) {
      const card = document.createElement('div');
      card.className = 'bg-white rounded-lg shadow p-4 cursor-grab active:cursor-grabbing';
      card.dataset.sectionJson = JSON.stringify(section);
      card.innerHTML = `
        <h3 class="font-semibold text-gray-800">${escapeHtml(section.segment)}</h3>
        <p class="mt-1 text-sm italic text-gray-500">${escapeHtml(section.script_notes)}</p>
        <ul class="mt-2 list-disc list-inside text-sm text-gray-600 space-y-1">
          ${section.talking_points.map(p => `<li>${escapeHtml(p)}</li>`).join('')}
        </ul>
        <div class="mt-2 text-xs text-indigo-500 space-y-0.5">
          ${section.source_links.map(s => `<a href="${escapeHtml(s)}" target="_blank" class="block truncate hover:underline">${escapeHtml(s)}</a>`).join('')}
        </div>
      `;
      return card;
    }

    function getSectionsFromContainer(el) {
      return Array.from(el.children).map(card => JSON.parse(card.dataset.sectionJson));
    }

    function renderOutline() {
      sortableInstances.forEach(s => s.destroy());
      sortableInstances = [];

      const container = document.getElementById('cards');
      container.innerHTML = '';
      const format = document.getElementById('format').value;

      if (format === 'both') {
        container.className = 'flex gap-4';

        ['blog', 'video'].forEach(key => {
          const makeCard = key === 'blog' ? makeBlogCard : makeVideoCard;
          const col = document.createElement('div');
          col.className = 'flex-1';
          const heading = document.createElement('h2');
          heading.className = 'text-lg font-bold text-gray-700 mb-2 capitalize';
          heading.textContent = key;
          const list = document.createElement('div');
          list.className = 'space-y-2';
          currentOutline[key].sections.forEach(s => list.appendChild(makeCard(s)));
          col.appendChild(heading);
          col.appendChild(list);
          container.appendChild(col);
          sortableInstances.push(new Sortable(list, {
            animation: 150,
            onEnd: () => { currentOutline[key].sections = getSectionsFromContainer(list); },
          }));
        });
      } else {
        container.className = 'space-y-2';
        const makeCard = format === 'blog' ? makeBlogCard : makeVideoCard;
        currentOutline.sections.forEach(s => container.appendChild(makeCard(s)));
        sortableInstances.push(new Sortable(container, {
          animation: 150,
          onEnd: () => { currentOutline.sections = getSectionsFromContainer(container); },
        }));
      }
    }

    async function generate() {
      const topic = document.getElementById('topic').value.trim();
      const format = document.getElementById('format').value;
      if (!topic) { setStatus('Please enter a topic.'); return; }

      currentOutline = null;
      savedId = null;
      updateBottomBar();
      document.getElementById('cards').innerHTML = '';
      setStatus('Generating…');

      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, format }),
      });

      if (res.status === 401) { window.location.href = '/'; return; }
      if (!res.ok) {
        const err = await res.json();
        setStatus(`Error: ${err.error}`);
        return;
      }

      currentOutline = await res.json();
      setStatus('');
      renderOutline();
      updateBottomBar();
    }

    async function save() {
      const topic = document.getElementById('topic').value.trim();
      const format = document.getElementById('format').value;
      setStatus('Saving…');

      const res = await fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, format, structure: currentOutline }),
      });

      if (res.status === 401) { window.location.href = '/'; return; }
      if (!res.ok) {
        const err = await res.json();
        setStatus(`Save failed: ${err.error}`);
        return;
      }

      const data = await res.json();
      savedId = data.id;
      setStatus('Saved.');
      updateBottomBar();
    }

    function exportFile(format, ext) {
      window.location.href =
        `/api/export?id=${savedId}&format=${encodeURIComponent(format)}&ext=${encodeURIComponent(ext)}`;
    }
  </script>
</body>
</html>
```

- [ ] **Step 2: Start the server and do a full manual test**

```bash
npm start
```

Test the golden path in order:

1. Open `http://localhost:3000` — login form should appear
2. Log in with your credentials — should redirect to `/app`
3. Enter a topic (e.g. "Remote work productivity"), select **Blog**, click Generate
4. Verify cards render: each card shows a title, bullet talking points, and source links
5. Drag a card to a new position — order should update in the UI
6. Click **Save** — status should show "Saved."
7. Click **Export .md** — verify a markdown file downloads and contains the topic heading and sections
8. Click **Export .docx** — verify a Word file downloads and opens without errors
9. Change format to **Video**, click Generate, verify cards show segment name + script notes italicized
10. Change format to **Both**, click Generate, verify two side-by-side columns (Blog / Video)
11. Save and verify all four export buttons appear and each download works

- [ ] **Step 3: Run full test suite one final time**

```bash
npm test
```

Expected: All tests pass.

- [ ] **Step 4: Final commit**

```bash
git add views/app.html
git commit -m "feat: app editor with draggable cards, save, and export"
```

---

## Out of Scope (v1)

- User registration / multi-user support
- History sidebar / saved outline browser
- Live web search / Claude tool use
- AWS Lambda / CloudFormation deployment
