# Open-Source Dependencies

This document tracks every open-source library used across the monorepo (`backend/` and `frontend/`) and its purpose. It feeds the "Open-source libraries used" section in `README.md`.

## Backend (`backend/`)

### Runtime
| Package | Purpose |
|---|---|
| `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express` | Modular TypeScript backend framework (DI, routing, guards, filters, pipes) |
| `@nestjs/config` | Environment variable loading and fail-fast startup validation |
| `@nestjs/typeorm`, `typeorm`, `pg` | PostgreSQL ORM and versioned database migrations (`synchronize: false`) |
| `@nestjs/bullmq`, `bullmq` | Persistent Redis-backed job scheduler, worker queue, and retry engine |
| `axios` | HTTP client for delivering Discord webhook payloads |
| `dotenv` | Loads `.env` for standalone TypeORM CLI migration commands |
| `@nestjs/throttler` | Basic API rate limiting |
| `class-validator`, `class-transformer` | DTO and environment validation with whitelist enforcement |
| `cron-parser` | 5-field cron expression validation and `next_run_at` calculation with IANA timezones |
| `ioredis` | Redis client for readiness health checks and distributed locks |
| `nestjs-pino`, `pino`, `pino-http` | Structured JSON logging with request IDs and header redaction |
| `helmet` | Security HTTP headers |
| `reflect-metadata`, `rxjs` | NestJS core runtime dependencies |

### Development & Tooling
| Package | Purpose |
|---|---|
| `typescript`, `ts-node`, `ts-jest`, `tsconfig-paths` | TypeScript compilation and test execution |
| `@nestjs/cli`, `@nestjs/schematics`, `@nestjs/testing` | NestJS build tooling and testing utilities |
| `jest`, `supertest`, `@types/jest`, `@types/supertest`, `@types/pg` | Unit/HTTP testing and PostgreSQL TypeScript definitions |
| `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-config-prettier`, `prettier` | Linting and code formatting |
| `pino-pretty` | Human-readable log formatting in local development |

## Frontend (`frontend/`)

### Runtime
| Package | Purpose |
|---|---|
| `next`, `react`, `react-dom` | Full-stack React framework (App Router, Server Components, BFF Route Handlers, standalone Docker output) |
| `@tanstack/react-query` | Client-side data fetching, caching, and mutation state management |
| `react-hook-form`, `@hookform/resolvers`, `zod` | Form state management and schema validation |
| `lucide-react` | Clean SVG icon set |
| `recharts` | Dashboard execution charts (24h / 7d) |
| `sonner` | Accessible toast notifications |
| `cronstrue` | Human-readable cron schedule preview |
| `date-fns` | Date formatting and manipulation |
| `clsx`, `tailwind-merge` | Conditional Tailwind CSS class composition |
| `server-only` | Enforces server-only module boundaries for BFF/cookie helpers |

### Development & Tooling
| Package | Purpose |
|---|---|
| `tailwindcss`, `@tailwindcss/postcss`, `postcss` | Utility-first styling |
| `typescript`, `@types/node`, `@types/react`, `@types/react-dom` | TypeScript strict type checking |
| `eslint`, `eslint-config-next`, `eslint-config-prettier`, `@eslint/eslintrc`, `prettier` | Linting and code formatting |
