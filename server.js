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
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  },
}));

function requireAuth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

app.get('/', (req, res) => {
  if (req.session.user) return res.redirect('/app');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('/app', requireAuth, (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'app.html'));
});

app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (username !== process.env.ADMIN_USER) return res.redirect('/?error=1');
  if (!process.env.ADMIN_PASS_HASH) return res.redirect('/?error=1');
  const valid = await bcrypt.compare(password, process.env.ADMIN_PASS_HASH);
  if (!valid) return res.redirect('/?error=1');
  req.session.user = username;
  res.redirect('/app');
});

app.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) console.error('Session destroy error:', err);
    res.redirect('/');
  });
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
  if (!['blog', 'video', 'both'].includes(format)) {
    return res.status(400).json({ error: 'format must be blog, video, or both' });
  }
  if (topic.length > 255) {
    return res.status(400).json({ error: 'topic must be 255 characters or fewer' });
  }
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
  if (!['blog', 'video'].includes(format)) {
    return res.status(400).json({ error: 'format must be blog or video for export' });
  }
  if (!['md', 'docx'].includes(ext)) {
    return res.status(400).json({ error: 'ext must be md or docx' });
  }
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
  } catch (err) {
    res.status(500).json({ error: `Export failed: ${err.message}` });
  }
});

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Outliner running on http://localhost:${PORT}`));
}

module.exports = app;
