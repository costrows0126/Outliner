# Outliner AI — Design Spec
**Date:** 2026-04-29

## Overview

A single-user Express/Node web app that takes a topic, calls Claude to generate a structured research outline (Blog, Video, or Both), lets the user drag-and-reorder sections, save to MariaDB, and export as `.md` or `.docx`.

---

## Decisions Made

| Question | Decision |
|---|---|
| Claude research method | Training knowledge only — no live web search |
| Blog vs Video structure | Distinct: Blog = sections/talking points, Video = segments/script notes |
| Authentication | Single hardcoded user via `.env` — no registration UI |
| Save behavior | Explicit "Save" button snapshots current order to DB |
| History sidebar | Deferred — not in v1 |

---

## File Structure

```
Outliner/
├── server.js          # Express entry point — routes, session, static serving
├── db.js              # MariaDB connection pool (local vs RDS via env vars)
├── claude.js          # Claude API calls — outline generation
├── export.js          # .docx and .md export builders
├── .env               # Secrets and config
├── package.json
└── public/
    ├── index.html     # Login page
    └── app.html       # Main outline editor (served after auth)
```

---

## Architecture

**Monolithic Express app.** All routes, DB, and Claude calls in one process. Frontend is static files in `public/`. Lambda-compatible via `serverless-http` for future cloud deployment.

### Request Flow

1. `POST /login` — bcryptjs compares password against `ADMIN_PASS_HASH` from `.env`, sets `express-session`
2. `POST /api/generate` — authenticated; calls `claude.js`; returns JSON outline
3. `POST /api/save` — saves reordered outline JSON to MariaDB; returns `{ id }`
4. `GET /api/export?id=&format=` — fetches outline from DB, streams `.md` or `.docx` as download

All `/api/*` routes return `401` if no session. Frontend redirects to login on 401.

---

## Claude Integration

**Model:** `claude-sonnet-4-6`
**Method:** Single user message with structured prompt. Response parsed with `JSON.parse()`. No tool use, no streaming, no web search.

### Prompt Template

```
You are a research assistant. The user wants a {format} outline on the topic: "{topic}".

Return ONLY valid JSON matching this schema — no commentary, no markdown fences.
```

### JSON Schema — Blog

```json
{
  "format": "blog",
  "topic": "string",
  "sections": [
    {
      "title": "string",
      "talking_points": ["string"],
      "source_links": ["string"]
    }
  ]
}
```

### JSON Schema — Video

```json
{
  "format": "video",
  "topic": "string",
  "sections": [
    {
      "segment": "string",
      "script_notes": "string",
      "talking_points": ["string"],
      "source_links": ["string"]
    }
  ]
}
```

### JSON Schema — Both

```json
{
  "blog": {
    "format": "blog",
    "topic": "string",
    "sections": [{ "title": "string", "talking_points": ["string"], "source_links": ["string"] }]
  },
  "video": {
    "format": "video",
    "topic": "string",
    "sections": [{ "segment": "string", "script_notes": "string", "talking_points": ["string"], "source_links": ["string"] }]
  }
}
```

**Error handling:** if `JSON.parse()` fails, return a user-facing error message — do not crash the server.

---

## Frontend (app.html)

Single HTML file, Tailwind CSS via CDN, SortableJS via CDN, plain vanilla JS. No build step.

### Layout

- **Top bar:** topic text input, format selector (`Blog` / `Video` / `Both`), "Generate" button
- **Main area:** one column (Blog or Video) or two side-by-side columns (Both) of draggable section cards
- **Card contents:** section title/segment name, talking points as bullet list, source links
- **Bottom bar:** "Save" button; for Blog/Video: "Export .md" + "Export .docx"; for Both: "Export Blog .md", "Export Blog .docx", "Export Video .md", "Export Video .docx"

### Client State

```js
let currentOutline = null; // parsed JSON from /api/generate
let savedId = null;        // set after successful /api/save
```

- SortableJS mutates `currentOutline.sections` in-place on drag end
- Clicking "Generate" resets both `currentOutline` and `savedId` to `null` and clears the card area
- "Save" POSTs the current outline state; on success sets `savedId`
- Export buttons are disabled until `savedId` is set (Save must precede Export)
- For "Both" format: two independent SortableJS instances; Save sends `{ blog: [...], video: [...] }`; four Export buttons

---

## Database

```sql
CREATE TABLE outlines (
    id INT AUTO_INCREMENT PRIMARY KEY,
    topic VARCHAR(255),
    format ENUM('blog', 'video', 'both'),
    structure JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

No `users` table — auth is single hardcoded user via `.env`.

### Environment Variables

```
DB_HOST=192.168.1.111
DB_PORT=3308
DB_USER=
DB_PASS=
DB_NAME=outliner_db
CLAUDE_API_KEY=
SESSION_SECRET=
ADMIN_USER=
ADMIN_PASS_HASH=   # bcryptjs hash of the admin password
```

Switching local → RDS = change `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`. No code changes.

**Generating the initial password hash:** run `node -e "const b=require('bcryptjs'); b.hash('yourpassword',10).then(h=>console.log(h))"` and paste the output into `ADMIN_PASS_HASH` in `.env`.

---

## Export

### Markdown (`.md`)

Template literal mapping:

- **Blog section:** `## {title}\n- {talking_point}\n- Source: {url}`
- **Video segment:** `### {segment}\n> {script_notes}\n- {talking_point}\n- Source: {url}`

Streamed with `Content-Disposition: attachment; filename="{topic}.md"`.

### Word (`.docx`)

Uses the `docx` npm library:

- Blog: `Heading2` per section title, `BulletList` for talking points, `Paragraph` for sources
- Video: `Heading2` per segment, `Paragraph` for script notes, `BulletList` for talking points, `Paragraph` for sources

Streamed with `Content-Disposition: attachment; filename="{topic}.docx"`.

### Both Format

Two separate export buttons: `Export Blog .md/.docx` and `Export Video .md/.docx`. Each hits the same `/api/export` endpoint with `?format=blog` or `?format=video`.

---

## Dependencies

```json
{
  "express": "latest",
  "mariadb": "latest",
  "anthropic": "latest",
  "bcryptjs": "latest",
  "express-session": "latest",
  "docx": "latest",
  "dotenv": "latest"
}
```

CDN (no install): Tailwind CSS, SortableJS.

---

## Out of Scope (v1)

- User registration / multi-user
- History sidebar / outline browser
- Live web search / tool use
- Cloud deployment / Lambda packaging
- Tests
