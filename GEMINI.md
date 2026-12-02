# GEMINI.md — Project Harness

> Context file for **Gemini CLI**. Source: *Insignia Technical Test – Full Stack Developer (R&D), v1.0*.
> Read this file fully before doing anything. It is the single source of truth for scope, stack, conventions, and workflow.
> Where the original brief left a choice open, a decision is made below (marked **DECISION**). Change a decision only by editing this file first.

---

## 0. Agent Contract (read first)

1. **PLAN before code.** For every phase in [Section 13](#13-phased-roadmap--todos), produce a `PLAN` and a `TODO` list *before* writing code. Wait for approval of the plan, then execute the TODO items one by one.
2. **Log AI usage as you go.** Each phase's PLAN/TODO output is saved to `docs/ai-usage/` (see [Section 12](#12-ai-workflow-plantodo-protocol)). This is a graded deliverable.
3. **Small, verifiable steps.** After each TODO item: run lint, type-check, and the relevant tests. Tick the checkbox only when it passes.
4. **No manual SQL.** The database schema is created *only* through migrations in backend code.
5. **No secrets in git.** Only `.env.example` is committed. Never log full webhook URLs or the API key.
6. **No new dependency** outside the approved list in [Section 2](#2-tech-stack) without recording it in `docs/DEPENDENCIES.md` (this feeds the README library list).
7. **Never run destructive commands** (`rm -rf` outside build dirs, `docker system prune`, `DROP DATABASE`, `git push --force`) without explicit confirmation.
8. When requirements conflict or are ambiguous, **ask once, state your assumption, and continue.**

---

## 1. Mission & Scope

Build a **full-stack web application** that lets users **create, manage, and monitor scheduled tasks** that send messages to a **Discord channel via Discord Webhooks**.

The system must have a frontend, a backend, and a database, and be runnable with a single command:

```bash
docker compose up --build
```

**In scope:** task CRUD, cron scheduling, Discord webhook delivery, per-task retry, execution logs, dashboard, API-key auth, migrations, unit tests, Docker, README.

**Out of scope (do not build):** multi-user accounts/roles, OAuth, non-Discord destinations, billing, email notifications.

---

## 2. Tech Stack

| Layer | **DECISION** | Notes |
|---|---|---|
| Monorepo | Single repo with `backend/` and `frontend/` | Allowed by brief |
| Frontend | **Next.js (App Router) + React + TypeScript** | Latest stable Next.js; `output: 'standalone'` for Docker |
| UI | Tailwind CSS, `lucide-react`, `recharts`, `sonner` (toasts) | Dribbble-inspired, clean, responsive |
| Frontend data/forms | TanStack Query, `react-hook-form` + `zod`, `cronstrue`, `date-fns` | Routing is handled by the Next.js App Router |
| Frontend ↔ Backend | **BFF proxy** via Next.js Route Handlers | Browser never sees the API key (see Section 10) |
| Backend | **NestJS + TypeScript** | Modular structure |
| ORM / Migrations | **TypeORM** with migration files in `backend/src/database/migrations` | `synchronize` MUST be `false` |
| Database | **PostgreSQL 16** | `payload` stored as `JSONB` |
| Queue / Scheduler | **BullMQ + Redis 7** (repeatable job schedulers) | Persistent, resilient across restarts |
| HTTP client | `axios` | Easy to mock in tests |
| Validation | `class-validator`, `class-transformer`, `cron-parser` | |
| Logging | `nestjs-pino` (or Nest `Logger` with JSON output) | Structured logs + request id |
| Testing | **Jest** (+ `supertest` for auth/middleware), Vitest optional on frontend | |
| Containers | Docker, Docker Compose (multi-stage builds, Next.js standalone output) | |

---

## 3. Repository Layout

```
.
├── GEMINI.md
├── README.md
├── .env.example
├── docker-compose.yml
├── docs/
│   ├── ai-usage/                 # PLAN/TODO evidence (graded)
│   │   ├── 01-project-setup.md
│   │   ├── 02-database-schema.md
│   │   ├── 03-api-endpoints.md
│   │   └── 04-unit-tests.md
│   ├── DEPENDENCIES.md           # every OSS library + purpose
│   └── postman/                  # Postman / Thunder Client collection
├── backend/
│   ├── Dockerfile
│   ├── src/
│   │   ├── main.ts
│   │   ├── app.module.ts
│   │   ├── config/               # env loading + validation
│   │   ├── common/               # filters, guards, interceptors, utils
│   │   ├── database/
│   │   │   ├── data-source.ts
│   │   │   └── migrations/
│   │   ├── auth/                 # ApiKeyGuard
│   │   ├── tasks/                # controller, service, entity, dto
│   │   ├── logs/                 # task_logs entity, service, controller
│   │   ├── scheduler/            # queue registration, worker/processor
│   │   ├── discord/              # webhook client + payload validation
│   │   ├── dashboard/            # summary endpoint
│   │   └── health/
│   └── test/                     # e2e / middleware tests
└── frontend/                      # Next.js (App Router)
    ├── Dockerfile
    ├── next.config.ts             # output: 'standalone'
    └── src/
        ├── app/
        │   ├── login/             # Login page
        │   ├── (app)/             # Authenticated layout (sidebar + topbar)
        │   │   ├── page.tsx       # Dashboard
        │   │   ├── tasks/         # list, new, [id] (detail + logs), [id]/edit
        │   │   └── logs/          # Global log viewer
        │   └── api/
        │       ├── auth/          # login / logout Route Handlers (set/clear httpOnly cookie)
        │       └── v1/[...path]/  # BFF proxy → backend (injects X-API-Key)
        ├── components/
        ├── hooks/
        ├── lib/                   # api client, formatters, validators, server-only helpers
        └── types/
```

---

## 4. Canonical Commands (keep these names stable)

| Purpose | Command |
|---|---|
| Run everything in Docker | `docker compose up --build` |
| Backend dev server | `cd backend && npm run start:dev` |
| Run migrations | `cd backend && npm run migration:run` |
| Generate migration | `cd backend && npm run migration:generate -- src/database/migrations/<Name>` |
| Revert last migration | `cd backend && npm run migration:revert` |
| Backend unit tests | `cd backend && npm test` |
| Backend coverage | `cd backend && npm run test:cov` |
| Lint / type-check | `npm run lint` / `npm run typecheck` (in each package) |
| Frontend dev server | `cd frontend && npm run dev` |
| Frontend production build | `cd frontend && npm run build && npm start` |

---

## 5. Environment Variables (`.env.example`)

Provide a complete `.env.example` with safe placeholder values:

```dotenv
# --- App ---
NODE_ENV=production
BACKEND_PORT=3001
FRONTEND_PORT=3000
LOG_LEVEL=info

# --- Security ---
API_KEY=change-me-to-a-long-random-string

# --- PostgreSQL ---
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=task_scheduler
POSTGRES_HOST=postgres
POSTGRES_PORT=5432

# --- Redis ---
REDIS_HOST=redis
REDIS_PORT=6379

# --- Discord / Execution ---
DISCORD_REQUEST_TIMEOUT_MS=10000
RETRY_MAX_DELAY_SECONDS=3600

# --- Frontend (Next.js, server-side only; never put secrets in NEXT_PUBLIC_*) ---
# Docker: http://backend:3001 | Local dev: http://localhost:3001
BACKEND_INTERNAL_URL=http://backend:3001
# Set to true when the app is served over HTTPS
COOKIE_SECURE=false
```

`BACKEND_INTERNAL_URL` and `COOKIE_SECURE` are read by the Next.js server at **runtime**. For local frontend dev, put them in `frontend/.env.local`.

The backend must **validate env on boot** and fail fast with a clear message if anything required is missing.

---

## 6. Database Design

All schema changes live in migrations. Use `timestamptz` (UTC) for every timestamp and UUID primary keys for `tasks`.

### 6.1 `tasks`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | `gen_random_uuid()` |
| `name` | `varchar(120)` NOT NULL | |
| `description` | `text` NULL | |
| `schedule` | `varchar(100)` NOT NULL | Standard 5-field cron expression |
| `timezone` | `varchar(64)` NOT NULL DEFAULT `'UTC'` | IANA timezone |
| `webhook_url` | `text` NOT NULL | Treat as a secret |
| `payload` | `jsonb` NOT NULL | Discord webhook body |
| `max_retry` | `int` NOT NULL DEFAULT `3` | Range 0–10 |
| `retry_delay_seconds` | `int` NOT NULL DEFAULT `30` | Base for exponential backoff |
| `status` | `varchar(16)` NOT NULL DEFAULT `'active'` | `active` \| `paused` |
| `last_run_status` | `varchar(16)` NULL | `success` \| `failed` \| `null` (never ran) |
| `last_run_at` | `timestamptz` NULL | |
| `next_run_at` | `timestamptz` NULL | Informational |
| `created_at` / `updated_at` | `timestamptz` NOT NULL | Auto-managed |

Indexes: `(status)`, `(last_run_status)`.

### 6.2 `task_logs`

| Column | Type | Notes |
|---|---|---|
| `id` | `bigserial` PK | |
| `task_id` | `uuid` NOT NULL FK → `tasks.id` **ON DELETE CASCADE** | |
| `executed_at` | `timestamptz` NOT NULL | Execution time of the attempt |
| `status` | `varchar(16)` NOT NULL | `success` \| `failed` \| `retrying` |
| `retry_count` | `int` NOT NULL DEFAULT `0` | `0` = first attempt |
| `http_status` | `int` NULL | Discord response status |
| `duration_ms` | `int` NULL | |
| `message` | `text` NOT NULL | Human-readable result / error (truncate to 1000 chars) |
| `created_at` | `timestamptz` NOT NULL | |

Indexes: `(task_id, created_at DESC)`, `(status, created_at DESC)`.

**Log status semantics (one row per attempt):**
- Attempt succeeded → `success`
- Attempt failed and retries remain → `retrying`
- Attempt failed and no retries remain → `failed`

---

## 7. API Contract

Base path: `/api/v1`. JSON only. All routes require authentication **except** `GET /health`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Public liveness/readiness at `/api/v1/health` (DB + Redis, `@Public()` + `@SkipThrottle()`) — used by Docker healthchecks |
| `POST` | `/tasks` | Create task (validates cron, webhook URL, payload) |
| `GET` | `/tasks` | List tasks (`page`, `limit`, `status`, `lastRunStatus`, `search`) |
| `GET` | `/tasks/:id` | Get one task |
| `PATCH` | `/tasks/:id` | Partial update; re-syncs scheduler |
| `DELETE` | `/tasks/:id` | Delete task; removes scheduler entry; logs cascade |
| `POST` | `/tasks/:id/pause` | Set `status=paused`, remove schedule |
| `POST` | `/tasks/:id/resume` | Set `status=active`, re-register schedule |
| `POST` | `/tasks/:id/run` | Manual "run now" → `202 Accepted` (`409 Conflict` if task is `paused`) |
| `GET` | `/tasks/:id/logs` | Logs for one task (paginated, filter by `status`) |
| `GET` | `/logs` | Global log viewer (`page`, `limit`, `taskId`, `status`, `from`, `to`) |
| `GET` | `/dashboard/summary` | Aggregated counts (see below) |

**Conventions**
- Paginated response: `{ "data": [...], "meta": { "page": 1, "limit": 20, "total": 134 } }`
- Error response: `{ "statusCode": 400, "error": "Bad Request", "message": "…", "details": [...] }`
- Use correct status codes: `201` create, `202` async trigger, `204` delete, `401` missing/invalid key, `404`, `422`/`400` validation.

**`GET /dashboard/summary?range=24h|7d` response** (**DECISION:** `range` defaults to `24h`; returns hourly buckets for `24h` and daily buckets for `7d` to power the Dashboard chart)
```json
{
  "totalTasks": 12,
  "activeTasks": 9,
  "pausedTasks": 3,
  "failedTasks": 2,
  "executionsLast24h": { "success": 140, "failed": 6, "retrying": 4 },
  "executionsSeries": [ { "bucket": "2026-01-01T10:00:00Z", "success": 12, "failed": 1, "retrying": 1 } ],
  "successRate": 0.96,
  "recentFailures": [ { "taskId": "…", "taskName": "…", "message": "…", "executedAt": "…" } ]
}
```
`failedTasks` = tasks whose `last_run_status = 'failed'`.

A Postman / Thunder Client collection covering every endpoint is stored in `docs/postman/`.

---

## 8. Scheduler, Execution & Retry Spec

### 8.1 Scheduling
- Each **active** task has exactly one repeatable job scheduler in BullMQ, keyed by the task ID, using the task's `schedule` (cron) and `timezone`.
- **On boot:** reconcile — register every `active` task, remove schedulers for tasks that are paused/deleted.
- **On create / update / pause / resume / delete:** update the scheduler immediately, in the same request flow.
- Scheduling logic lives in a `SchedulerService` that is **separate** from the job processor, so both are unit-testable.
- Never run the same task concurrently; use a Redis lock per `taskId` held only during an active execution attempt (released in `finally` before retry backoff) — if a previous attempt is still running, skip and log it.
- Keep `next_run_at` updated via `cron-parser` on create, update, resume, and after execution; set to `null` when paused.
- Graceful shutdown: finish in-flight jobs, close queue and DB connections.

### 8.2 Execution (per attempt)
1. Load the task from DB. If missing or `paused`, abort silently (log at debug).
2. `POST` the stored `payload` **as-is** to `webhook_url` (`Content-Type: application/json`), timeout `DISCORD_REQUEST_TIMEOUT_MS`.
3. Treat any `2xx` as success.
4. Write a `task_logs` row for **every attempt** (status, `retry_count`, `http_status`, `duration_ms`, `message`).
5. Update `tasks.last_run_status`, `last_run_at`, `next_run_at` after the final outcome of an execution.

### 8.3 Retry mechanism
- Total attempts = `max_retry + 1`. `max_retry = 0` means no retries.
- Failure = network error, timeout, or non-2xx response. **All failures are retried** (keep behavior predictable and testable).
- Backoff: exponential — `retry_delay_seconds × 2^(retryCount)`, capped at `RETRY_MAX_DELAY_SECONDS`.
- If Discord returns `429`, honor `retry_after` as the **minimum** delay for the next attempt.
- Retry state must survive a backend restart (guaranteed by BullMQ persistence).
- After the final failed attempt: log `failed`, set `last_run_status = 'failed'`. A later successful run resets it to `success`.

---

## 9. Discord Payload Rules

The `payload` column is `JSONB` and must follow the **Discord Webhook API** format. Example:

```json
{
  "content": "Task executed successfully!",
  "username": "Task Bot",
  "embeds": [
    {
      "title": "Task Completed",
      "description": "Task #123 has been completed",
      "color": 3066993
    }
  ]
}
```

Validate on create/update (reject with `400` and a precise message):

- At least one of `content` or `embeds` is present.
- `content` ≤ 2000 chars; `username` ≤ 80 chars.
- `embeds` ≤ 10 items; per embed: `title` ≤ 256, `description` ≤ 4096, `fields` ≤ 25 (`name` ≤ 256, `value` ≤ 1024), `footer.text` ≤ 2048, `author.name` ≤ 256; `color` is an integer `0–16777215`.
- Combined embed text ≤ 6000 chars.
- Payload is a JSON object (not array/string) and ≤ 100 KB.

**Webhook URL validation (SSRF protection):** only allow HTTPS URLs matching
`^https://(?:(?:ptb|canary)\.)?discord(?:app)?\.com/api(?:/v\d+)?/webhooks/\d+/[\w-]+$`.
Never allow arbitrary hosts, `localhost`, or private IP ranges. Mask the URL (`…/webhooks/123/••••`) in logs, `GET /tasks`, and `GET /tasks/:id` (**DECISION:** on `PATCH /tasks/:id`, omitting `webhookUrl` keeps the stored URL unchanged so edits never leak or overwrite secrets). Validate `timezone` as a valid IANA timezone.

*Stretch (only after everything else is done):* placeholder rendering such as `{{task.name}}` / `{{run.timestamp}}`. If implemented, it must be a pure, unit-tested function, and payloads without placeholders must be sent byte-for-byte as stored.

---

## 10. Security

- **API authentication (mandatory):** `ApiKeyGuard` applied **globally**; only `/health` is exempt (explicit `@Public()` decorator).
- Accept the key via `X-API-Key` header or `Authorization: Bearer <key>`. Compare with `crypto.timingSafeEqual`. Return `401` without leaking which part failed.
- The key comes from the `API_KEY` env var on the backend. **Never bake it into the frontend bundle** and never expose it via `NEXT_PUBLIC_*`.
- **Frontend auth (BFF pattern):** the Login page sends the user-entered key to `POST /api/auth/login` (Next.js Route Handler). It verifies the key against the backend (e.g., `GET /dashboard/summary`) and, on success, stores it in an **httpOnly, SameSite=Strict cookie** (`Secure` when `COOKIE_SECURE=true`). The BFF proxy at `/api/v1/[...path]` reads the cookie and injects `X-API-Key` when forwarding to the backend, so client-side JS never touches the key. `POST /api/auth/logout` clears the cookie.
- Protect all app pages with Next.js route protection (middleware/proxy file, depending on the Next.js version in use): no cookie → redirect to `/login`. Any `401` from the backend → clear cookie and redirect to `/login`.
- The backend **still enforces the API key itself** on every route; the frontend gate is a convenience, not the security boundary.
- Add `helmet`, restrictive CORS (browser traffic is same-origin through the Next.js proxy, so cross-origin can be denied by default), and basic rate limiting (`@nestjs/throttler`).
- Validate every DTO with a whitelist (`forbidNonWhitelisted: true`).
- Run containers as non-root; do not expose Postgres/Redis ports publicly in the compose file.

---

## 11. Frontend Spec

**Design direction:** modern, clean, Dribbble-inspired SaaS dashboard — left sidebar (collapses to a drawer on mobile), card-based layout, soft shadows, rounded corners, generous spacing, consistent status colors, optional dark mode. Fully responsive (mobile → desktop).

| Page / Section | Requirements |
|---|---|
| **Login** | API key input → `POST /api/auth/login`; verified against the backend, then stored in an httpOnly cookie; clear error on `401` |
| **Dashboard** | Cards: total / active / failed tasks, success rate; chart of executions (24h/7d); recent failures list |
| **Task List** | Table/cards with status indicator badge (Active = green, Paused = gray, Failed = red, Never run = neutral), last/next run, search + filters, pause/resume/run-now/edit/delete actions, pagination |
| **Create / Edit Task Form** | Name, description, cron schedule (with presets + human-readable preview via `cronstrue`), timezone, webhook URL, JSON payload editor with live validation, **Discord-style message preview**, max retry, retry delay, active toggle. Inline validation errors |
| **Task Detail + Log Viewer** | Task info + its execution logs |
| **Global Log Viewer** | Filter by task / status / date range, paginated, expandable message, retry count visible |

UX rules: loading skeletons, empty states, error states, toast feedback, confirm dialog on delete, keyboard-accessible controls, no layout shift.

**Next.js architecture rules**
- Use the **App Router**; shared authenticated shell in the `(app)` route group; `loading.tsx` / `error.tsx` / `not-found.tsx` where useful.
- Server Components for static shells and layouts; Client Components (`"use client"`) only for interactive parts (forms, filters, charts, tables with actions).
- Client-side data fetching goes through **TanStack Query** against `/api/v1/*` (the BFF proxy). Any server-side fetch uses a `server-only` helper that reads the auth cookie.
- The BFF proxy forwards method, query string, and JSON body; passes through backend status codes and error bodies; never forwards the cookie to the backend; sets a sane timeout.
- Only non-secret config may use `NEXT_PUBLIC_*`. The backend URL is server-side only (`BACKEND_INTERNAL_URL`).

---

## 12. AI Workflow (PLAN/TODO Protocol)

The brief **requires** using a CLI coding agent (Gemini CLI) with visible **PLAN** and **TODO** usage, and at least **3 documented instances**. We document **4 mandatory + 1 optional**:

| # | Phase | Evidence file |
|---|---|---|
| 1 | Initial project setup | `docs/ai-usage/01-project-setup.md` |
| 2 | Database schema design | `docs/ai-usage/02-database-schema.md` |
| 3 | API endpoint planning | `docs/ai-usage/03-api-endpoints.md` |
| 4 | Unit test generation | `docs/ai-usage/04-unit-tests.md` |
| 5 *(optional)* | Code review / refactor | `docs/ai-usage/05-review-refactor.md` |

**Protocol for every phase**
1. Ask the agent to enter planning mode and produce a **PLAN** (goals, approach, files to touch, risks) — no code yet.
2. Convert it into a **TODO** checklist (small, verifiable items).
3. Get approval → execute items sequentially, ticking them off.
4. Save the evidence file using this template:

```markdown
# AI Usage #<n> — <Phase name>
- **Tool:** Gemini CLI (<version>)
- **Date:** YYYY-MM-DD
- **Goal:** <one sentence>

## Prompt
<exact prompt used>

## PLAN (agent output)
<paste>

## TODO (agent output, final state with checkboxes)
- [x] …

## Result
<what was generated / changed, with file paths>

## Manual corrections
<what a human fixed or rejected, and why>

## Time/quality impact
<one or two sentences on speed or quality gained>
```

5. Summarize all instances in the README section **"AI-Assisted Development"**, linking to each evidence file (include screenshots or terminal excerpts of the PLAN/TODO output).

---

## 13. Phased Roadmap & TODOs

Update the checkboxes as work completes. Each phase has **exit criteria** that must hold before moving on.

### Phase 1 — Initial Project Setup *(AI usage #1)*
- [x] Scaffold monorepo (`backend/`, `frontend/`, `docs/`), `.gitignore`, `.editorconfig`
- [x] NestJS app with config module + env validation, global validation pipe, exception filter, pino logger
- [x] Next.js (App Router) + TypeScript + Tailwind scaffold, `output: 'standalone'`, base layout, API client skeleton
- [x] ESLint + Prettier in both packages
- [x] `.env.example`, `docs/DEPENDENCIES.md` started
- [x] Draft `docker-compose.yml` with `postgres` and `redis`

**Exit:** both apps start locally; lint and type-check pass.

### Phase 2 — Database Schema & Migrations *(AI usage #2)*
- [x] TypeORM data source (`synchronize: false`) + migration scripts in `package.json`
- [x] Entities `Task`, `TaskLog`
- [x] Migration: create `tasks` (with `jsonb` payload) and indexes
- [x] Migration: create `task_logs` with FK cascade and indexes
- [x] Migrations run automatically on container start
- [x] Verify revert + re-run works

**Exit:** fresh database + `migration:run` produces the exact schema in Section 6.

### Phase 3 — API & Auth *(AI usage #3)*
- [x] Plan all endpoints in Section 7 (write the plan first)
- [x] `ApiKeyGuard` (global) + `@Public()` for `/health`
- [x] Tasks module: DTOs, validators (cron, Discord URL, payload), service, controller (full CRUD + pause/resume)
- [x] Logs module + `/logs` and `/tasks/:id/logs`
- [x] Dashboard summary endpoint
- [x] Health endpoint (DB + Redis)
- [x] Postman / Thunder Client collection in `docs/postman/`

**Exit:** every endpoint works manually; unauthenticated calls return `401`.

### Phase 4 — Scheduler, Discord Client & Retry
- [x] `DiscordService` (POST payload, timeout, response parsing, `429` handling)
- [x] `SchedulerService` (register/update/remove per task, boot reconciliation)
- [x] Job processor implementing Section 8.2 and 8.3, one log row per attempt
- [x] `POST /tasks/:id/run` manual trigger
- [x] Overlap protection + graceful shutdown

**Exit:** a task with `* * * * *` fires every minute; a bad webhook retries `max_retry` times with backoff and ends in `failed`.

### Phase 5 — Unit Tests *(AI usage #4)*
Generate initial tests with the CLI agent, then review and fix by hand. **Minimum coverage required by the brief:**
- [x] **Task CRUD** — service + controller (create, list/filter, get, update, delete, pause/resume, not-found, validation errors)
- [x] **Scheduler execution logic** — registration/removal, boot reconciliation, job processing flow, skip when paused/missing
- [x] **Retry mechanism** — attempts = `max_retry + 1`, backoff calculation, `429` `retry_after`, status transitions `retrying → failed`, recovery to `success`
- [x] **API auth middleware/guard** — valid header, Bearer token, missing key, wrong key, `@Public()` bypass
- [x] **Discord webhook handling (mocked)** — success `204`, `4xx`, `5xx`, timeout, network error; assert request body equals stored payload
- [x] Payload + URL validators (valid and invalid cases)
- [x] Coverage report via `npm run test:cov` (target ≥ 80% on services/guards/processors)

**Exit:** `npm test` is green with no real network or DB calls in unit tests.

### Phase 6 — Frontend
- [x] Login page + auth Route Handlers (httpOnly cookie), route protection, BFF proxy `app/api/v1/[...path]` (`401` → redirect to login)
- [x] Dashboard page with summary cards + chart
- [x] Task list with status indicators, filters, actions
- [x] Create/Edit form with cron preview, JSON validation, Discord preview
- [x] Task detail + log viewer; global log viewer
- [x] Responsive pass (≤ 375px, tablet, desktop), loading/empty/error states

**Exit:** full flow works end-to-end in the browser: create task → it fires → log appears in UI.

### Phase 7 — Docker, Docs & Final QA
- [x] Backend and frontend multi-stage Dockerfiles (non-root, small images; frontend uses Next.js standalone output)
- [x] `docker-compose.yml`: `postgres`, `redis`, `backend`, `frontend`; healthchecks; `depends_on: condition: service_healthy`; named volumes
- [x] Frontend container runs the Next.js standalone server (`node server.js`); `/api/v1/*` is proxied server-side to `BACKEND_INTERNAL_URL`
- [x] README complete (see Section 14)
- [x] Clean-clone test: `cp .env.example .env && docker compose up --build` works with no other steps
- [ ] *(Bonus, optional)* Deploy on a personal server with DNS + HTTPS (e.g., Caddy or Traefik) and put the URL in README

**Exit:** the Definition of Done in Section 16 is fully checked.

---

## 14. Documentation Deliverables (`README.md`)

The README must contain, in this order:

1. Project overview + architecture diagram (Mermaid is fine)
2. **Run locally** (prerequisites, env setup, migrations, start backend/frontend)
3. **Run with Docker** (single command, ports, default URLs, how to stop/reset)
4. **API endpoints list** (table) + link to the Postman / Thunder Client collection + auth instructions
5. **Run unit tests** (+ coverage command)
6. **Database & migrations** (how to run, generate, revert)
7. **AI-Assisted Development** — steps showing Gemini CLI usage with PLAN/TODO outputs for setup, schema, API planning, and test generation (≥ 3 instances, link to `docs/ai-usage/*`)
8. **Open-source libraries used** (name + purpose; mirrors `docs/DEPENDENCIES.md`)
9. Design decisions & trade-offs (why BullMQ, retry strategy, why a Next.js BFF proxy with an httpOnly cookie, security choices)
10. Known limitations / future work

---

## 15. Coding Standards

- **TypeScript strict mode** in both packages; no `any` without a justifying comment.
- **Next.js conventions:** keep Server/Client Component boundaries explicit; colocate route-specific components; share types between forms (`zod`) and API DTOs where practical; no secrets in client code.
- **Modular and clean:** one responsibility per class; controllers are thin, services hold logic, DTOs validate input.
- **Error handling:** domain errors → proper HTTP exceptions; a global filter formats all errors; never swallow exceptions silently.
- **Logging:** structured JSON logs; include `taskId`, `attempt`, `durationMs`; **never** log webhook URLs (masked) or the API key.
- **Config:** all configuration via env; no hard-coded secrets or hosts.
- **Naming:** `camelCase` in code, `snake_case` in DB columns (map explicitly in entities).
- **Time:** store UTC; format to the user's locale only in the UI.
- **Commits:** Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`), small and focused.
- **Tests:** deterministic, isolated, mock all I/O (Discord, Redis, DB) in unit tests; use fake timers for backoff logic.

---

## 16. Definition of Done (mirrors the evaluation criteria)

**Functionality**
- [x] Schedulers execute tasks at the defined schedule (verified with a real cron run)
- [x] Retry works as specified and is configurable per task
- [x] Discord payload is sent exactly as stored in the DB
- [x] Logs persist in DB and are viewable in the UI
- [x] Dashboard shows total / active / failed tasks

**Security**
- [x] All endpoints except `/health` reject unauthenticated requests with `401`
- [x] Webhook URL restricted to Discord hosts; secrets never logged or committed
- [x] API key is never exposed to browser JS (httpOnly cookie + server-side BFF proxy)

**Database**
- [x] Schema created only via migrations; `tasks` and `task_logs` match Section 6

**Code Quality**
- [x] Modular structure, proper error handling and logging, lint + type-check clean

**Testing**
- [x] CRUD, scheduler, retry, auth guard, and mocked Discord handling are all covered and green

**AI Tool Utilization**
- [x] ≥ 3 documented Gemini CLI instances with PLAN + TODO (setup, schema, API planning, tests)

**Deployment**
- [x] `docker compose up --build` from a clean clone runs the whole stack with minimal setup

**Deliverables**
- [x] Source code in Git, migrations included, `.env.example` present
- [x] README complete per Section 14; Postman / Thunder Client collection included
- [x] Open-source libraries listed in documentation

---

## 17. Hard Don'ts

- Do **not** use `synchronize: true` or hand-written SQL outside migrations.
- Do **not** expose any endpoint publicly except `/health`.
- Do **not** call the real Discord API in unit tests.
- Do **not** commit `.env`, API keys, or real webhook URLs.
- Do **not** put the API key or backend URL in `NEXT_PUBLIC_*` variables or any client bundle.
- Do **not** modify the stored payload before sending it (outside the optional stretch feature).
- Do **not** skip writing the PLAN/TODO evidence — it is graded.