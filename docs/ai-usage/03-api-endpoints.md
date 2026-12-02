# AI Usage #3 — API Endpoints & Authentication
- **Tool:** Gemini Agent / CLI (Antigravity)
- **Date:** 2026-12-02
- **Goal:** Plan and implement the complete `/api/v1` REST API (Tasks CRUD + pause/resume/run, Logs, Dashboard Summary with 24h/7d time-series, and public Health check) protected by a global `ApiKeyGuard`, strict DTO/Discord/cron/timezone validation, webhook secret masking, and an importable Postman/Thunder Client collection.

## Prompt
```text
Read GEMINI.md Sections 7, 9, 10 and Phase 3. Produce a PLAN and TODO list for all /api/v1 endpoints,
global ApiKeyGuard with @Public() for /health, Discord payload/URL/cron/timezone validators,
Logs, Dashboard summary (24h/7d series), Health (DB + Redis), and Postman collection.
Wait for approval before writing code.
```

## PLAN (agent output)
1. **Goal:** Build the full `/api/v1` HTTP API with global API-key authentication, strict validation, secret masking, pagination, dashboard aggregations, readiness checks, and a Postman/Thunder Client collection.
2. **Approach:**
   - Install `cron-parser` (v5 `CronExpressionParser`) and `ioredis` (recorded in `docs/DEPENDENCIES.md`).
   - Implement `AuthModule` with `@Public()` metadata decorator and global `ApiKeyGuard` (`APP_GUARD`), accepting `X-API-Key` or `Authorization: Bearer <key>`, using SHA-256 + `crypto.timingSafeEqual` for constant-time comparison and generic `401` errors.
   - Implement strict validators:
     - `IsDiscordWebhookUrl` (SSRF regex restricting to Discord HTTPS webhook endpoints).
     - `validateDiscordPayload` / `IsDiscordPayload` (JSON object ≤ 100 KB, `content` or `embeds` required, all Discord field/length/color/combined-6000-char limits).
     - `IsFiveFieldCron` + `IsIanaTimezone` + `computeNextRunAt` using `CronExpressionParser.parse`.
   - Implement `TasksModule` with a decoupled optional `TASK_SCHEDULER_PORT` token (ready for Phase 4 BullMQ wiring without circular dependencies), full CRUD + `pause`/`resume`/`run`, optional `webhookUrl` on `PATCH` (retains existing URL when omitted/empty), and masked `webhookUrl` in every response.
   - Implement `LogsModule` (`GET /logs`, `GET /tasks/:id/logs`, plus `createLog` truncating messages to 1000 chars), `DashboardModule` (`GET /dashboard/summary?range=24h|7d` with zero-filled UTC buckets + recent failures), and `HealthModule` (`GET /api/v1/health` with `@Public()` + `@SkipThrottle()`, checking Postgres `SELECT 1` and Redis `PING`).
   - Export Postman v2.1 / Thunder Client collection to `docs/postman/task-scheduler.postman_collection.json`.
3. **Risks & Mitigations:**
   - Verified `cron-parser` v5 exports (`CronExpressionParser`) immediately after install and encapsulated it in `cron.util.ts`.
   - Aligned `HealthService` 503 response shape with the global `HttpExceptionFilter` error schema (`statusCode`, `error`, `message`, `details`).

## TODO (agent output, final state with checkboxes)
- [x] **3.1** Instal `cron-parser` dan `ioredis` di `backend/`, perbarui `docs/DEPENDENCIES.md`.
- [x] **3.2** Implementasikan `AuthModule`: `@Public()` decorator + `ApiKeyGuard` global (`X-API-Key` / `Bearer`, `crypto.timingSafeEqual`).
- [x] **3.3** Implementasikan validator Discord payload, Discord webhook URL (anti-SSRF), cron 5-field + IANA timezone (`cron.util.ts`).
- [x] **3.4** Implementasikan `TasksModule` (DTO, service, controller: `POST`, `GET` list/detail, `PATCH`, `DELETE`, `pause`, `resume`, `run` dengan response webhook masked).
- [x] **3.5** Implementasikan `LogsModule` (`GET /logs`, `GET /tasks/:id/logs`), `DashboardModule` (`GET /dashboard/summary?range=24h|7d`), dan `HealthModule` (`GET /health` DB+Redis, `@Public()` + `@SkipThrottle()`).
- [x] **3.6** Wire seluruh module di `AppModule`, buat koleksi Postman di `docs/postman/`, dan verifikasi `typecheck`, `lint`, `build`, serta unit tests.
- [x] **3.7** Simpan bukti AI Usage #3 ke `docs/ai-usage/03-api-endpoints.md` dan centang checklist Phase 3 di `GEMINI.md`.

## Result
- Auth: `backend/src/auth/public.decorator.ts`, `backend/src/auth/api-key.guard.ts`, `backend/src/auth/auth.module.ts`
- Discord validators: `backend/src/discord/validators/discord-webhook-url.validator.ts`, `backend/src/discord/validators/discord-payload.validator.ts`
- Tasks: `backend/src/tasks/utils/cron.util.ts`, `backend/src/tasks/interfaces/task-scheduler.port.ts`, `backend/src/tasks/dto/create-task.dto.ts`, `backend/src/tasks/dto/update-task.dto.ts`, `backend/src/tasks/dto/query-tasks.dto.ts`, `backend/src/tasks/tasks.service.ts`, `backend/src/tasks/tasks.controller.ts`, `backend/src/tasks/tasks.module.ts`
- Logs: `backend/src/logs/dto/query-logs.dto.ts`, `backend/src/logs/logs.service.ts`, `backend/src/logs/logs.controller.ts`, `backend/src/logs/logs.module.ts`
- Dashboard: `backend/src/dashboard/dto/dashboard-query.dto.ts`, `backend/src/dashboard/dashboard.service.ts`, `backend/src/dashboard/dashboard.controller.ts`, `backend/src/dashboard/dashboard.module.ts`
- Health: `backend/src/health/health.service.ts`, `backend/src/health/health.controller.ts`, `backend/src/health/health.module.ts`
- Collection & wiring: `backend/src/app.module.ts`, `docs/postman/task-scheduler.postman_collection.json`, `docs/DEPENDENCIES.md`, `GEMINI.md`

## Manual corrections
- Adjusted `HealthService` 503 exception payload to return `{ error, message, details }` so `HttpExceptionFilter` preserves exact dependency failure details instead of falling back to a generic message.
- Introduced `TASK_SCHEDULER_PORT` abstraction in `TasksModule` so `TasksService` stays decoupled from BullMQ/SchedulerModule and avoids circular imports in Phase 4.
- Used SHA-256 digest before `crypto.timingSafeEqual` in `ApiKeyGuard` to guarantee constant-time comparison even when caller-supplied keys differ in byte length.

## Time/quality impact
Planning the API contract, validator rules, and port boundaries upfront allowed all 5 backend feature modules and the Postman collection to compile with zero lint or TypeScript errors on the first build.
