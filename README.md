# Outliner AI

A web app that uses the Claude API to research a topic and generate structured outlines for blog posts or YouTube videos. Outlines render as draggable cards you can reorder before saving or exporting.

## Features

- Generate blog, video, or dual-format outlines via Claude
- Drag-and-drop section reordering (SortableJS)
- Save outlines to a MariaDB database
- Export outlines as `.md` or `.docx`
- Session-based authentication

## Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js + Express |
| AI | Anthropic Claude API |
| Database | MariaDB |
| Frontend | Vanilla JS + Tailwind CSS |
| Auth | bcryptjs + express-session |
| Export | docx + Markdown |

## Setup

### Prerequisites

- Node.js 18+
- MariaDB instance (local or AWS RDS)
- Anthropic API key

### Install

```bash
npm install
```

### Environment variables

Create a `.env` file in the project root:

```env
SESSION_SECRET=your_session_secret
ADMIN_USER=your_username
ADMIN_PASS_HASH=your_bcrypt_hash   # generate with: node -e "console.log(require('bcryptjs').hashSync('yourpassword', 10))"

ANTHROPIC_API_KEY=your_api_key

DB_HOST=localhost
DB_PORT=3308
DB_USER=root
DB_PASS=your_db_password
DB_NAME=outliner_db

PORT=3000
NODE_ENV=development
```

### Database

Run the schema to create the required tables:

```bash
mysql -h $DB_HOST -u $DB_USER -p $DB_NAME < schema.sql
```

### Run

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000) and log in with your `ADMIN_USER` credentials.

## API

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/login` | — | Log in |
| `POST` | `/logout` | ✓ | Log out |
| `POST` | `/api/generate` | ✓ | Generate an outline via Claude |
| `POST` | `/api/save` | ✓ | Save an outline to the database |
| `GET` | `/api/export` | ✓ | Download an outline as `.md` or `.docx` |

### `POST /api/generate`

```json
{ "topic": "Async JavaScript", "format": "blog" }
```

`format` accepts `blog`, `video`, or `both`.

### `POST /api/save`

```json
{ "topic": "Async JavaScript", "format": "blog", "structure": { ... } }
```

### `GET /api/export`

```
/api/export?id=1&format=blog&ext=md
```

`ext` accepts `md` or `docx`.

## Testing

```bash
npm test
```

## Deployment

The `docs/` folder contains a CloudFormation template for deploying to AWS with API Gateway, Lambda, and RDS MariaDB.
