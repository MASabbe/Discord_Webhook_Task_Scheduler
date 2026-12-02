# Discord Webhook Task Scheduler

A full-stack web application for creating, managing, and monitoring cron-scheduled tasks that deliver JSON webhook payloads to Discord channels — built with **Next.js (App Router)**, **NestJS**, **TypeORM + PostgreSQL 16**, and **BullMQ + Redis 7**.

---

## 1. Project Overview & Architecture

### Key Capabilities
- **Task Management:** Create, list, filter, search, update, pause, resume, delete, and manually trigger (`Run Now`) scheduled tasks.
- **Persistent Cron Scheduling:** Each active task maps to a BullMQ Job Scheduler in Redis with full IANA timezone support and automatic boot reconciliation.
- **Resilient Delivery & Retries:** Sends stored Discord `JSONB` payloads verbatim with configurable per-task `maxRetry` (0–10), exponential backoff (`retry_delay_seconds × 2^retryCount`, capped at `RETRY_MAX_DELAY_SECONDS`), HTTP `429 retry_after` minimum delay enforcement, and Redis-backed overlap locks.
- **Audit Logs & Dashboard:** Every attempt writes a `task_logs` row (`success`, `retrying`, or `failed`), powering the Dashboard KPI cards, 24h/7d execution chart, recent failures feed, and global log viewer.
- **Defense-in-Depth Security:** Global constant-time `ApiKeyGuard`, SSRF-hardened Discord webhook URL validation, masked webhook responses/logs, and a Next.js BFF proxy with an `httpOnly` cookie so browser JS never sees the API key.

### System Architecture

```mermaid
flowchart LR
  Browser["Browser (Next.js UI)"]
  BFF["Next.js Server (App Router + BFF Proxy)"]
  API["NestJS Backend (/api/v1 + BullMQ Worker)"]
  PG[("PostgreSQL 16\n(tasks, task_logs)")]
  Redis[("Redis 7\n(BullMQ + Task Locks)")]
  Discord["Discord Webhook API"]

  Browser -- "Same-origin + httpOnly cookie" --> BFF
  BFF -- "X-API-Key (internal network)" --> API
  API <--> PG
  API <--> Redis
  API -- "POST JSON payload (as-is)" --> Discord
```

---

## 2. Run Locally

### Prerequisites
- **Node.js** `>= 22` and **npm**
- **Docker** (for local PostgreSQL 16 and Redis 7 containers)

### Step-by-Step Setup

1. **Create environment files:**
   ```bash
   cp .env.example .env
   ```
   For local development (running backend/frontend outside Docker), update `.env` so `NODE_ENV=development`, `POSTGRES_HOST=localhost`, `REDIS_HOST=localhost`, and `BACKEND_INTERNAL_URL=http://localhost:3001`.
   Also create `frontend/.env.local`:
   ```dotenv
   BACKEND_INTERNAL_URL=http://localhost:3001
   COOKIE_SECURE=false
   ```

2. **Start PostgreSQL 16 and Redis 7 (bound to `127.0.0.1` only):**
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis
   ```

3. **Install dependencies:**
   > Note: Do not export `NODE_ENV=production` in your shell before running `npm install`, so `devDependencies` are installed.
   ```bash
   cd backend && npm install
   cd ../frontend && npm install
   ```

4. **Run database migrations:**
   ```bash
   cd backend && npm run migration:run
   ```

5. **Start Backend and Frontend dev servers (in two terminals):**
   ```bash
   # Terminal 1 — Backend (http://localhost:3001/api/v1)
   cd backend && npm run start:dev

   # Terminal 2 — Frontend (http://localhost:3000)
   cd frontend && npm run dev
   ```

6. Open **http://localhost:3000**, sign in using the `API_KEY` from `.env`.

---

## 3. Run with Docker

Run the entire stack (`postgres`, `redis`, `backend`, `frontend`) with a single command:

```bash
cp .env.example .env
docker compose up --build
```

| Service | Default URL / Exposure | Notes |
|---|---|---|
| **Frontend (Next.js standalone)** | `http://localhost:3000` | Sign in with `API_KEY` from `.env` (default in `.env.example`: `change-me-to-a-long-random-string`) |
| **Backend (NestJS API + Worker)** | `http://localhost:3001/api/v1` | Automatically runs TypeORM migrations on startup and reconciles BullMQ schedules |
| **PostgreSQL 16** | Internal Docker network only | Not exposed publicly; persisted in named volume `postgres_data` |
| **Redis 7** | Internal Docker network only | AOF enabled; persisted in named volume `redis_data` |

### Stop or Reset
```bash
# Stop containers (keep volumes/data)
docker compose down

# Stop containers and wipe database + Redis volumes
docker compose down -v
```

---

## 4. API Endpoints & Authentication

Base path: **`/api/v1`** (JSON only).

### Authentication
All endpoints **except** `GET /api/v1/health` require a valid API key matching `API_KEY` via either header:
- `X-API-Key: <API_KEY>`
- `Authorization: Bearer <API_KEY>`

Missing or invalid keys return `401 Unauthorized`.

### Endpoint Reference

| Method | Path | Auth | Status | Description |
|---|---|---|---|---|
| `GET` | `/api/v1/health` | Public | `200` / `503` | Liveness & readiness probe (checks Postgres + Redis, exempt from throttling) |
| `POST` | `/api/v1/tasks` | Required | `201` | Create scheduled task (validates 5-field cron, IANA timezone, Discord URL, payload) |
| `GET` | `/api/v1/tasks` | Required | `200` | Paginated task list (`page`, `limit`, `status`, `lastRunStatus`, `search`) |
| `GET` | `/api/v1/tasks/:id` | Required | `200` | Get single task (webhook URL token is masked) |
| `PATCH` | `/api/v1/tasks/:id` | Required | `200` | Partial update & re-sync BullMQ schedule (omitting `webhookUrl` keeps existing URL) |
| `DELETE` | `/api/v1/tasks/:id` | Required | `204` | Delete task, remove BullMQ scheduler, cascade-delete logs |
| `POST` | `/api/v1/tasks/:id/pause` | Required | `200` | Pause task (`status=paused`, clears `nextRunAt`, removes scheduler) |
| `POST` | `/api/v1/tasks/:id/resume` | Required | `200` | Resume task (`status=active`, recomputes `nextRunAt`, syncs scheduler) |
| `POST` | `/api/v1/tasks/:id/run` | Required | `202` / `409` | Queue immediate one-off execution (`409 Conflict` if task is paused) |
| `GET` | `/api/v1/tasks/:id/logs` | Required | `200` | Paginated execution logs for one task (`page`, `limit`, `status`) |
| `GET` | `/api/v1/logs` | Required | `200` | Global execution logs (`page`, `limit`, `taskId`, `status`, `from`, `to`) |
| `GET` | `/api/v1/dashboard/summary` | Required | `200` | Aggregated KPI counts, `executionsSeries` (`?range=24h\|7d`), and recent failures |

### Postman / Thunder Client Collection
Import [docs/postman/task-scheduler.postman_collection.json](docs/postman/task-scheduler.postman_collection.json) directly into Postman or Thunder Client. Configure the collection variables (`baseUrl`, `apiKey`, `taskId`) and send requests immediately.

---

## 5. Run Unit Tests

All unit tests run completely offline with mocked repositories, queues, Redis locks, and HTTP clients (no real DB, Redis, or Discord network calls):

```bash
# Run all backend unit tests
cd backend && npm test

# Run with coverage report
cd backend && npm run test:cov

# Lint and type-check both packages
cd backend && npm run lint && npm run typecheck
cd frontend && npm run lint && npm run typecheck
```

Current test suite summary: **14 test suites, 85 passing tests** covering Task CRUD (service + HTTP controller/validation), `ApiKeyGuard` (`supertest`), `SchedulerService`, `TaskExecutionProcessor`, exponential backoff & `429 retry_after`, mocked `DiscordService`, Discord payload/URL/cron/timezone validators, `LogsService`, `DashboardService`, `HealthService`, `TaskLockService`, and TypeORM migrations (**80–100% statement coverage** across all services, guards, processors, and validators).

---

## 6. Database & Migrations

TypeORM runs strictly with `synchronize: false`. All schema changes live under `backend/src/database/migrations/`:
- `1700000000001-CreateTasksTable.ts` — `tasks` table (`uuid` PK `gen_random_uuid()`, `jsonb` payload, `timestamptz`, indexes on `status` and `last_run_status`).
- `1700000000002-CreateTaskLogsTable.ts` — `task_logs` table (`bigserial` PK, FK `task_id` → `tasks.id` `ON DELETE CASCADE`, composite `DESC` indexes on `(task_id, created_at DESC)` and `(status, created_at DESC)`).

```bash
# Apply pending migrations
cd backend && npm run migration:run

# Generate a new migration from entity changes
cd backend && npm run migration:generate -- src/database/migrations/<MigrationName>

# Revert the most recent migration
cd backend && npm run migration:revert
```

In Docker / non-test environments, `DatabaseModule` automatically runs pending migrations on container boot (`migrationsRun: true`), and `npm run migration:run:prod` is also available against compiled `dist/`.

---

## 7. AI-Assisted Development

This project followed a strict **PLAN → TODO → Approval → Verify** workflow documented across 4 graded evidence logs under `docs/ai-usage/`:

| # | Phase | Evidence File | Highlights |
|---|---|---|---|
| 1 | Initial Project Setup | [docs/ai-usage/01-project-setup.md](docs/ai-usage/01-project-setup.md) | Monorepo scaffold, strict TS, fail-fast env validation, Pino redaction, Next.js standalone build |
| 2 | Database Schema & Migrations | [docs/ai-usage/02-database-schema.md](docs/ai-usage/02-database-schema.md) | TypeORM entities, `synchronize: false`, explicit SQL migrations, dev/prod `data-source.ts` |
| 3 | API Endpoints & Auth | [docs/ai-usage/03-api-endpoints.md](docs/ai-usage/03-api-endpoints.md) | Global `ApiKeyGuard`, SSRF & Discord payload validators, 12 endpoints, Postman collection |
| 4 | Unit Test Generation | [docs/ai-usage/04-unit-tests.md](docs/ai-usage/04-unit-tests.md) | 14 suites / 85 tests, 80–100% coverage on core modules; caught NestJS v11 vs v12 ESM mismatch |

### Sample PLAN / TODO Excerpt (Phase 5 — Unit Tests)
```markdown
## PLAN (agent output)
1. Goal: Achieve >= 80% coverage on services, guards, processors, and validators using deterministic, isolated Jest + Supertest suites with all I/O mocked.
2. Test Matrix:
   - api-key.guard.spec.ts: X-API-Key, Bearer token, missing/wrong key (401), @Public() bypass
   - discord.service.spec.ts: mocked Axios 204 (exact body assertion), 4xx, 5xx, 429 retry_after, timeout, network error
   - tasks.service.spec.ts & tasks.controller.spec.ts: CRUD, filters, pause/resume, manual run 202/409, DTO validation
   - scheduler.service.spec.ts & task-execution.processor.spec.ts: boot reconciliation, overlap lock, retrying -> failed -> success

## TODO (final state)
- [x] 5.1 Auth guard + Discord/cron/timezone validator tests
- [x] 5.2 Mocked DiscordService HTTP tests
- [x] 5.3 Tasks service + controller supertest suites
- [x] 5.4 Scheduler, backoff, lock, and processor tests
- [x] 5.5 Logs, Dashboard, and Health tests + npm run test:cov (>= 80% verified)
```

---

## 8. Open-Source Libraries Used

Mirrors [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md):

### Backend (`backend/`)
- **Core & API:** `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/config`, `@nestjs/throttler`, `reflect-metadata`, `rxjs`
- **Database & Migrations:** `@nestjs/typeorm`, `typeorm`, `pg`, `dotenv`
- **Queue, Scheduler & HTTP:** `@nestjs/bullmq`, `bullmq`, `ioredis`, `axios`, `cron-parser`
- **Validation, Security & Logging:** `class-validator`, `class-transformer`, `helmet`, `nestjs-pino`, `pino`, `pino-http`, `pino-pretty`
- **Testing & Tooling:** `jest`, `ts-jest`, `supertest`, `@nestjs/testing`, `typescript`, `eslint`, `prettier`

### Frontend (`frontend/`)
- **Framework & Styling:** `next`, `react`, `react-dom`, `tailwindcss`, `@tailwindcss/postcss`, `clsx`, `tailwind-merge`
- **Data, Forms & Validation:** `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `zod`, `server-only`
- **UI & Formatting:** `lucide-react`, `recharts`, `sonner`, `cronstrue`, `date-fns`
- **Tooling:** `typescript`, `eslint`, `eslint-config-next`, `@eslint/eslintrc`, `prettier`

---

## 9. Design Decisions & Trade-offs

- **BullMQ + Redis over in-process cron (`node-cron`):** In-process timers lose retry state on crashes and duplicate jobs across multiple replicas. BullMQ Job Schedulers persist schedules and delayed retries in Redis, survive restarts, and reconcile cleanly on boot.
- **Custom BullMQ Backoff Strategy for Discord `429`:** Rather than manual `setTimeout` sleeps (which block workers and don't survive restarts), failed attempts throw a `TaskExecutionRetryableError` carrying the computed delay (`max(min(base × 2^retryCount, maxDelay), retry_after)`), delegating delayed re-execution natively to BullMQ.
- **Redis Overlap Lock Held Per Active Attempt:** A `SET NX PX` lock per `taskId` prevents concurrent executions of the same task while releasing in `finally` before retry backoff starts, so delayed retries are never blocked by their own lock.
- **Next.js BFF Proxy + `httpOnly` Cookie:** The API key is never baked into client bundles or exposed via `NEXT_PUBLIC_*`. `/api/auth/login` verifies the key server-side and stores it in an `httpOnly, SameSite=Strict` cookie; `/api/v1/[...path]` reads that cookie server-side and injects `X-API-Key` while stripping cookies before forwarding to NestJS.
- **Webhook Masking & Optional `PATCH` Field:** Webhook tokens are always masked (`…/webhooks/<id>/••••`) in logs and API responses (`GET /tasks`, `GET /tasks/:id`). On `PATCH /tasks/:id`, omitting or leaving `webhookUrl` blank preserves the stored URL so routine edits never expose or overwrite secrets.
- **Zero-Filled Dashboard Series:** `GET /dashboard/summary?range=24h|7d` aggregates logs with PostgreSQL `date_trunc` in UTC and zero-fills missing buckets so Recharts renders continuous timelines without extra client queries.

---

## 10. Known Limitations & Future Work

- **Single-Tenant API Key Auth:** Designed per brief for single-operator usage with one shared `API_KEY`. Multi-user RBAC / OAuth2 is intentionally out of scope.
- **Webhook URL Storage at Rest:** Webhook URLs are masked in all logs and responses and validated against Discord hosts, but stored as plaintext `text` in PostgreSQL; envelope encryption (AES-256-GCM with a KMS/env key) is a natural production hardening step.
- **Dynamic Payload Placeholders:** Optional template variables (e.g., `{{task.name}}`, `{{run.timestamp}}`) are deferred so stored payloads are guaranteed to be sent byte-for-byte as stored.
- **Frontend Component Tests:** Backend has comprehensive Jest + Supertest coverage (85 tests); adding Vitest/Playwright E2E tests for frontend forms and BFF proxy flows is a straightforward next step.
