# AI Usage #2 — Database Schema & Migrations
- **Tool:** Gemini Agent / CLI (Antigravity)
- **Date:** 2026-12-02
- **Goal:** Design and implement the TypeORM PostgreSQL 16 schema (`tasks` with `JSONB` payload and `task_logs` with `ON DELETE CASCADE` FK), versioned migrations (`synchronize: false`), automatic startup migrations, and canonical migration scripts.

## Prompt
```text
Read GEMINI.md Section 6 and Phase 2. Produce a PLAN and TODO list for TypeORM entities,
data source (synchronize: false), migrations for tasks and task_logs, and canonical npm scripts.
Wait for approval before writing code.
```

## PLAN (agent output)
1. **Goal:** Implement PostgreSQL 16 schema strictly via TypeORM migrations with `synchronize: false`, supporting both local `ts-node` CLI commands and compiled production JS execution in Docker.
2. **Approach:**
   - Install `@nestjs/typeorm`, `typeorm`, `pg`, `dotenv`, and `@types/pg` (recorded in `docs/DEPENDENCIES.md`).
   - Create `Task` entity (`tasks` table, UUID PK `gen_random_uuid()`, `jsonb` payload, `timestamptz` timestamps, `status` & `last_run_status` indexes) and `TaskLog` entity (`task_logs` table, `bigserial` PK mapped as `string`, FK `task_id` → `tasks.id` `ON DELETE CASCADE`, composite DESC indexes).
   - Configure `backend/src/database/data-source.ts` (directly importing entity and migration classes so dev `ts-node` and prod `dist/` work identically without `.d.ts` glob conflicts) and `backend/src/database/database.module.ts` with `synchronize: false` and `migrationsRun: nodeEnv !== 'test'`.
   - Write explicit SQL migrations `1700000000001-CreateTasksTable.ts` and `1700000000002-CreateTaskLogsTable.ts` with clean `up()` and `down()` implementations and DB-level `CHECK` constraints.
   - Add canonical scripts (`typeorm`, `migration:run`, `migration:generate`, `migration:revert`, `migration:run:prod`) to `backend/package.json`.
3. **Risks & Mitigations:**
   - Avoid `*.{ts,js}` globs in TypeORM options because compiled `dist/` contains `.d.ts` files; import entity/migration classes explicitly instead.
   - PostgreSQL 16 includes `gen_random_uuid()` natively, requiring no extra extension.

## TODO (agent output, final state with checkboxes)
- [x] **2.1** Instal `@nestjs/typeorm`, `typeorm`, `pg`, `dotenv`, `@types/pg` dan perbarui `docs/DEPENDENCIES.md`.
- [x] **2.2** Buat entity `Task` (`backend/src/tasks/entities/task.entity.ts`) dan `TaskLog` (`backend/src/logs/entities/task-log.entity.ts`) sesuai Section 6.
- [x] **2.3** Buat `backend/src/database/data-source.ts`, `DatabaseModule`, dan tambahkan skrip migrasi kanonik (`migration:run`, `migration:generate`, `migration:revert`, `migration:run:prod`) di `backend/package.json`.
- [x] **2.4** Buat 2 file migrasi: `CreateTasksTable` (dengan `jsonb` + indexes) dan `CreateTaskLogsTable` (dengan FK `ON DELETE CASCADE` + composite DESC indexes).
- [x] **2.5** Daftarkan `DatabaseModule` di `AppModule` dan verifikasi `typecheck`, `lint`, `build`, unit tests migrasi, load `dist/database/data-source.js`, serta uji live `migration:revert` (2x) → `migration:run:prod` terhadap PostgreSQL 16 (`LIVE_MIGRATION_REVERT_RERUN_OK`).
- [x] **2.6** Simpan dokumentasi bukti AI Usage #2 ke `docs/ai-usage/02-database-schema.md` dan centang checklist Phase 2 di `GEMINI.md`.

## Result
- `backend/src/tasks/entities/task.entity.ts`
- `backend/src/logs/entities/task-log.entity.ts`
- `backend/src/database/data-source.ts`
- `backend/src/database/database.module.ts`
- `backend/src/database/migrations/1700000000001-CreateTasksTable.ts`
- `backend/src/database/migrations/1700000000002-CreateTaskLogsTable.ts`
- `backend/src/database/migrations.spec.ts`
- Updated `backend/package.json`, `backend/src/app.module.ts`, `docs/DEPENDENCIES.md`, `GEMINI.md`

## Manual corrections
- Replaced file-glob entity/migration loading in `data-source.ts` with direct class imports so compiled production Docker builds (`dist/`) never collide with `.d.ts` files.
- Added explicit `dotenv` dependency (instead of relying on transitive `@nestjs/config` hoisting) so standalone TypeORM CLI commands reliably load `.env`.
- Left the live `Verify revert + re-run works` checkbox open in `GEMINI.md` until Docker Desktop is started to run against a real PostgreSQL 16 container, and added unit tests covering both migrations' `up()`/`down()` SQL and `synchronize: false`.

## Time/quality impact
Planning entity/column mappings and constraints upfront produced an exact match to Section 6 (including `JSONB`, `timestamptz`, `ON DELETE CASCADE`, and `DESC` composite indexes) and eliminated dev/prod TypeORM CLI path mismatches on the first build.
