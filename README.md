# MServe Lead Manager

Full-stack role-aware lead, booking, and agent-performance platform for **MServe Home** and **MServe Business**.

## Repository Structure

```text
lead-manager/
├── frontend/             # React 19 + Vite + Tailwind v4 + Zustand UI
├── backend/              # NestJS 11 + Prisma ORM + Redis (ioredis) API
├── docker-compose.yml    # PostgreSQL 16 (port 5433) + Redis 7 (port 6380)
└── package.json          # Root convenience scripts
```

## Quick Start

### 1. Start PostgreSQL & Redis

```bash
npm run db:up
```

- **PostgreSQL**: `localhost:5433` (`postgres` / `postgrespassword`, database `lead_manager`)
- **Redis**: `localhost:6380`

### 2. Push Schema & Seed Data (already initialized)

```bash
npm --prefix backend run prisma:push
npm --prefix backend run prisma:seed
```

### 3. Run Backend & Frontend

In two terminals from the root directory:

```bash
# Terminal 1 — NestJS API on http://localhost:3000/api
npm run dev:backend

# Terminal 2 — Vite Dev Server on http://localhost:5173 (proxies /api -> :3000)
npm run dev:frontend
```

## Key API Endpoints (`/api`)

- `GET /api/health` — Checks live PostgreSQL & Redis connectivity
- `GET /api/bootstrap` — Returns full hydrated dataset (cached in Redis under `lead_manager:bootstrap_state` and invalidated automatically on mutations)
- `GET /api/leads`, `POST /api/leads`, `PATCH /api/leads/:id`
- `POST /api/leads/bulk-status`, `POST /api/leads/bulk-assign`, `POST /api/leads/bulk-delete`
- `POST /api/leads/:id/remarks`
- `POST /api/followups`, `POST /api/followups/:id/complete`, `PATCH /api/followups/:id/snooze`
- `POST /api/bookings`, `PATCH /api/bookings/:id`
- `POST /api/marketing-spend`, `DELETE /api/marketing-spend/:id`
- `POST /api/users`, `PATCH /api/users/:id/toggle-active`
- `POST /api/taxonomy/:kind`, `PATCH /api/taxonomy/:kind/:id/toggle`
- `PATCH /api/statuses/:id`
- `POST /api/imports`
- `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`
- `POST /api/demo/reset` — Re-seeds PostgreSQL with deterministic demo data and clears Redis cache

## Authentication Note

Authentication is intentionally bypassed for now as requested — use the **View as** role switcher in the top-right bar to switch between **Manager / Admin**, **Agent**, and **Marketing** accounts backed by PostgreSQL.
