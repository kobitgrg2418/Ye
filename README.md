# ye

A personal routine dashboard for a student who is also an IT intern. It plans your day around classes, the internship shift, assignments and deadlines. The AI is a **local Ollama model**, so nothing leaves your machine.

Timezone defaults to Asia/Kathmandu. The week runs Sunday to Friday and Saturday is the day off. The look follows the Mira dashboard reference: royal blue gradient accent, deep-blue workload hero, Windows 11 style type and corners.

## Architecture

- **Frontend**: Next.js (App Router, TypeScript, Tailwind). The browser only talks to Next.js.
- **Backend**: Django (plain JSON views, SQLite). Next.js proxies `/api/*` to it (`DJANGO_URL`, default `http://127.0.0.1:8000`).
- **AI**: a local Ollama model, called by Django only.
- **Admin**: Django admin with the Jazzmin theme at http://localhost:8000/admin (local login `admin` / `admin`, created on first run in DEBUG; change it).

## Prerequisites

- Node.js 20 or newer and Python 3.11 or newer
- [Ollama](https://ollama.com) (optional, but needed for the AI features)

```bash
ollama pull llama3.1:8b
ollama serve   # if it is not already running
```

## Getting started

```bash
npm install
npm run setup:backend        # creates backend/.venv and installs Django, Jazzmin, httpx
cp .env.example .env.local   # optional, defaults work
npm run dev                  # migrates + seeds, then starts Django (8000) and Next.js (3000)
```

Open http://localhost:3000. The SQLite database lives at `data/routine.sqlite3` and is seeded with demo data on first run (set `AUTO_SEED=false` to skip).

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Where Ollama listens |
| `OLLAMA_MODEL` | `llama3.1:8b` | Default model (also editable in Settings) |
| `APP_TIMEZONE` | `Asia/Kathmandu` | IANA timezone for all scheduling |
| `AUTO_SEED` | `true` | Seed demo data into an empty database |
| `DJANGO_URL` | `http://127.0.0.1:8000` | Where Next.js proxies `/api/*` |
| `DJANGO_PORT` | `8000` | Port for the Django API |
| `DJANGO_SECRET_KEY` / `DJANGO_DEBUG` | dev defaults | Set these before deploying anywhere shared |

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Django + Next.js together (dev) |
| `npm run dev:web` / `dev:api` | Run only one half |
| `npm run build` / `npm start` | Production build, then Django + `next start` |
| `npm run setup:backend` | Create `backend/.venv` and install requirements |
| `npm run manage -- <cmd>` | Any Django command, e.g. `createsuperuser` |
| `npm run db:migrate` / `seed` / `reset` | Apply migrations, seed demo data, wipe and reseed |
| `npm test` / `npm run test:api` / `npm run test:all` | Vitest (UI), pytest (backend), both |
| `npm run lint` / `npm run typecheck` | ESLint and TypeScript |

## PostgreSQL and bulk import

SQLite is the default so `npm run dev` works with zero setup. To use PostgreSQL instead:

1. **Start a database.** With Docker: `docker compose up -d` (creates database `ye`, user `ye`, password `ye_password` on port 5432). Without Docker, create it yourself:
   ```sql
   CREATE USER ye WITH PASSWORD 'ye_password';
   CREATE DATABASE ye OWNER ye;
   ```
2. **Install the driver.** `npm run setup:backend` (installs `psycopg[binary]` from `backend/requirements.txt`).
3. **Point ye at it.** In `.env.local`:
   ```
   DATABASE_URL=postgres://ye:ye_password@127.0.0.1:5432/ye
   ```
   (add `?sslmode=require` for a hosted database).
4. **Create the tables.** `npm run db:migrate`, then `npm run dev`. The first start seeds demo data (`AUTO_SEED=0` to skip it).
5. **Move existing SQLite data (optional).** Before step 3: `npm run manage -- dumpdata planner --indent 1 -o data.json`. After steps 3 and 4 (use `AUTO_SEED=0`): `npm run manage -- loaddata data.json`.
6. **Verify.** `npm run manage -- dbshell` then `select count(*) from tasks;`. Run the suite against it with `DATABASE_URL=... npm run test:api`.

### Uploading data from the UI

Open **Import** (command palette `Ctrl K` > Import data, or the Import button on Tasks, or Settings). Pick what you are importing, download the CSV template, fill it in (Excel or Sheets are fine), then drop the file or paste rows.

1. **Preview** validates every row with the same rules as the forms and shows what will be added, duplicates and per-row problems. Nothing is saved yet.
2. **Import** writes everything in one database transaction using `bulk_create` (500 rows per INSERT batch). About 5,000 tasks with subtasks take around a second on PostgreSQL.

| Kind | Required columns | Duplicate rule |
|---|---|---|
| Tasks | title | same title + due date is skipped |
| Events | title, start | same title + start is skipped |
| Courses | name | same code (or name) is skipped; `slots` create the weekly class events |
| Assessments | course, title, due | same course + title is skipped; weights per module cannot exceed 100% |
| Work logs | date, summary | one per day, an existing date is updated |

Dates are `YYYY-MM-DD` or `YYYY-MM-DD HH:MM` in your timezone (a date alone means 23:59 for deadlines, 09:00 for starts). Lists use `;`. JSON is a list of objects with the same column names. Tick **Only import if every row is valid** for all-or-nothing. The limit is 20,000 rows per upload (`IMPORT_MAX_ROWS`).

API: `POST /api/import/<kind>` with `{format: "csv"|"json", content, dryRun, onlyIfAllValid}`, and `GET /api/import/template/<kind>`. Loading a bigger file straight from the shell: `curl -X POST localhost:3000/api/import/tasks -H 'Content-Type: application/json' -d @body.json`.

## Backend layout (`backend/`)

```
config/            settings (Jazzmin, env loading), urls
planner/models.py  Course, Assessment, Event, Task, Subtask, WorkLog, AiPlan, Settings
planner/data.py    CRUD services          planner/dashboard.py  dashboard numbers
planner/scheduler.py, recurrence.py       deterministic scheduling and recurring events
planner/ollama.py, prompts.py, schemas.py local model client, prompts, request + AI JSON schemas
planner/views.py, urls.py                 the /api/* endpoints
tests/             pytest suite with a fake Ollama server
```

The API shapes and validation messages are the same ones the UI forms use, so the React forms show server errors inline.

## How the AI works

- The AI only **proposes**. Plans, parsed tasks and subtask breakdowns open in a preview, and nothing is saved until you confirm.
- Structured calls send a JSON schema to Ollama, validate the reply with Zod and retry once with the error appended.
- The model works in local dates and times with short task aliases (T1, T2…). The code converts to UTC and maps aliases back.
- A deterministic repair step (`backend/planner/scheduler.py`) then fixes anything the model got wrong: clashes with fixed events, blocks outside your working window, over-long blocks, missing breaks and time budgets.
- Routes: `/api/ai/health`, `plan-day`, `plan-week`, `replan`, `parse-task`, `breakdown`, `weekly-review`, `briefing`, `chat` (streaming) and `accept-plan`.

## Switching models

Pull another model (`ollama pull qwen2.5:7b`) and change it in **Settings**, or set `OLLAMA_MODEL`. Models that support structured outputs work best.

## Keyboard shortcuts

`⌘/Ctrl K` opens the command palette. The palette lists the other shortcuts.

## Troubleshooting

- **"Ollama is offline"**: run `ollama serve` and check `OLLAMA_BASE_URL`. AI buttons stay disabled, with a tooltip, until it responds. The rest of the app works without it.
- **"Model not found"**: run `ollama pull <model>` for the model named in Settings.
- **Slow replies**: use a smaller model, close other heavy apps, or retry. Requests time out rather than hang.
- **Odd or invalid plans**: the repair step corrects most issues. Use Replan with a note about what to change.
- **Reset everything**: `npm run reset`.
- **"The backend isn't answering"**: run `npm run setup:backend` once, then `npm run dev`.

`/design` is a development-only token and component gallery and returns 404 in production.
