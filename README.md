# Krikbuzz Live

A real-time, mobile-first simulated cricket match centre built for **AccioJob India AI Open 2026 — Full Stack Developer (Build Track)**.

- **Live Website:** https://krikbuzz-live-u0qq.onrender.com
- **Health Check:** https://krikbuzz-live-u0qq.onrender.com/api/health (`{"status":"ok"}`)
- **Repository:** https://github.com/hithesh1120/Krikbuzz-Live

> **Three-line summary:** Krikbuzz Live is a real-time cricket match centre powered by PostgreSQL, native WebSockets (`ws`), and optional Redis Pub/Sub with gap-free buffer-then-drain replay across match cycles. Fans watch an always-running fictional 5-over simulated demo match (`demo`), submit race-safe over predictions for a live leaderboard, chat with atomic rate limiting and multilingual moderation (plus admin delete/clear controls), and query **Ask the Match** grounded strictly in persisted database statistics. AI features use `@google/genai` (or optional Groq) with caching, daily quotas, circuit breakers, and deterministic fallbacks so live scores never stall.

---

## Architecture Overview

```mermaid
flowchart LR
  Web["React 19 + Vite + Native WS"] -->|"/api/* (REST)"| API["Fastify 5 API (Node 24)"]
  Web -->|"/ws?matchId=demo&since=seq"| WS["Native ws Hub"]
  API -->|"FOR UPDATE Tx + Outbox"| PG["PostgreSQL 17 (Neon)"]
  API -->|"Single-instance: Local Bus\nMulti-instance: Redis 7"| Bus["Event Bus / Pub-Sub"]
  Bus -->|"Room fan-out"| WS
  API -.->|"Async (never blocks ball)"| AI["Gemini / Groq Adapter + Cache"]
```

For full system design, ER data model, concurrency guarantees, and trade-offs, see [ARCHITECTURE.md](ARCHITECTURE.md), [docs/DECISIONS.md](docs/DECISIONS.md), and [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md).

---

## Tech Stack

- **Frontend (`frontend/`):** React `19.3`, TypeScript (strict), Vite `8.4`, Tailwind CSS `4.3`, TanStack Query `5`, React Router `8`, Lucide React, native browser WebSocket API (no Socket.IO), Canvas 2D intro overlay (`CricketRiftIntro`), PWA manifest + Service Worker
- **Backend (`backend/`):** Node.js `24` (engines `>=22.12`), Fastify `5.12`, TypeScript (strict), `ws`, Zod v4, `pg`, `ioredis`, `bcryptjs`, `jsonwebtoken`, `@google/genai`
- **Shared (`shared/`):** Pure deterministic cricket scoring engine, prediction rules, broadcast commentary templates, shared types, and Zod schemas
- **Production Hosting:** **Render** (Free Docker Web Service, Singapore) + **Neon** (Free Serverless PostgreSQL 17, `ap-southeast-1`)
- **Multi-Instance / Local Infra:** Docker Compose (`postgres:17-alpine`, `redis:7-alpine`, `api-1`, `api-2`, `nginx:1.27-alpine`)

---

## Repository Layout

```text
Krikbuzz-Live/
  shared/src/
    types/              # Domain & API contracts
    cricket/            # Pure cricket engine, outcomes, commentary templates, predictions
    validation/         # Shared Zod v4 schemas
  backend/
    migrations/         # 001_init.sql (versioned PostgreSQL schema)
    src/
      config/           # Zod env loader & redacted Pino logger
      database/         # pg Pool (auto SSL for remote DB), tx helper, advisory-locked migrations
      auth/             # bcryptjs, JWT, Bearer/cookie CSRF guard, admin bootstrap
      matches/          # Fictional DCB vs MRM seed, snapshot & ball history APIs
      simulator/        # Transactional bowlDelivery(), Redis Lua leader lease, runner, pause/resume
      realtime/         # Redis Pub/Sub bus (+ local fallback), outbox worker, /ws hub
      predictions/      # FOR UPDATE locking, idempotent ledger scoring, voiding
      leaderboard/      # Authoritative aggregation & tie-breaking
      chat/             # Atomic sliding-window limiter, EN/HI/TE filter, admin delete/clear
      ai/               # Gemini/Groq adapter, async commentary cache, Ask (39 intents), summaries
      push/             # Web Push / browser alert subscription routes
    tests/              # 49 unit, contract, race, 2-instance WS, moderation & 32 Ask tests
  frontend/
    public/             # manifest.webmanifest, sw.js, icon.svg (PWA)
    src/                # Match Centre UI, dark/light themes, 9 sections, Admin drawer, Canvas intro
    tests/              # wsClient backoff/jitter tests
  scripts/
    verify_live.ts      # Contract smoke verifier (--base-url)
    loadtest.ts         # 50-client WS latency & reconnect verifier (--base-url)
  nginx/nginx.conf      # Reverse proxy with /ws upgrade headers
  docker-compose.yml    # Postgres 17 + Redis 7 + api-1 + api-2 + Nginx
  Dockerfile            # Multi-stage Node 24 Alpine image
  .env.example          # Safe environment variable template
  ARCHITECTURE.md       # System diagram, data model & trade-offs
```

---

## Test Logins & Roles

No real passwords are committed to Git.

- **Guest (no login):** Watch live scores, scorecard, overs, stats, squads, leaderboard, chat history, and query **Ask the Match**.
- **Fan (`role: "fan"`):** Open **Sign in → Sign up** on the live site (or locally) and create any account with your own email & password (min 6 chars). Public signup **always forces `role = 'fan'`** — any client-supplied role is ignored. Unlocks over predictions, personal rank/history, and live fan chat.
- **Admin (`role: "admin"`):** Created/promoted only at server startup via environment variables:
  - `ADMIN_EMAIL` *(real email address)*
  - `ADMIN_PASSWORD` *(must be **≥ 12 characters** when `NODE_ENV=production`)*
  - `ADMIN_NAME` *(display name, defaults to `Match Admin`)*
  - Unlocks the amber **`ADMIN`** navbar pill (manual ball presets + **Pause / Resume** auto-simulation) and **Live Chat moderation** (delete individual messages + clear match chat in real time).

---

## Feature Status

| Feature | Status | Notes |
| :--- | :---: | :--- |
| Live scoreboard & ball-by-ball feed (native `ws`) | Done | Gap-free `seq` buffer-then-drain replay across match cycles |
| Always-running T5 demo simulator (`DCB vs MRM`) | Done | Transactional `FOR UPDATE`, outbox, Redis leader lock / local fallback |
| Scorecard, Overs, Stats (`RunWorm` + `Manhattan`), Squads | Done | Responsive desktop (`1280px+`) & mobile (`360px+`), dark/light themes |
| Auth & RBAC (`fan` / `admin`) | Done | bcryptjs, HS256 JWT, Bearer + cookie CSRF Origin check |
| Over predictions (`0-5`, `6-10`, `11+`) & leaderboard | Done | Race-safe locking, idempotent `prediction_scores` ledger |
| Realtime fan chat + EN/HI/TE moderation + rate limit | Done | 5 msgs / 10s (`429`), abuse filter (`422`), live broadcast |
| Admin chat moderation (delete message / clear chat) | Done | `DELETE` endpoints guarded by `requireAdmin` + `chat_deleted` / `chat_cleared` WS sync |
| Admin simulator controls (custom ball + Pause/Resume) | Done | `POST /simulate`, `GET /simulator/status`, `POST /simulator/{pause,resume}` |
| Ask the Match (DB-grounded assistant + Voice Ask) | Done | 39 intents + player lookup + cricket rules + refusal guards; Web Speech mic & TTS toggle |
| Async commentary & innings summaries | Done | Cache-keyed, 24-word & number-verified guards; honest `Live Feed` / `AI Commentary` badge |
| PWA install & offline scorecard cache | Done | `manifest.webmanifest` + network-first `sw.js` |
| Wicket alerts (Push API / browser Notifications) | Done | `/api/push/*` routes; browser `Notification` fallback when VAPID keys are unset |
| Live public cloud deployment | Done | Deployed on Render (Docker) + Neon (PostgreSQL 17) |
| Live LLM provider key (`GEMINI_API_KEY` / `GROQ_API_KEY`) | Optional | Unset by default in `.env` / Render; deterministic fallbacks active |
| Batter's-eye 3D pitch & glass-shatter intro | Done | Single canvas, `pointer-events-none`, `prefers-reduced-motion` skip, clean unmount |

---

## Local Setup & Commands

### Prerequisites

- Node.js `>= 22.12` (tested on `v24.12.0`) and `npm` `11.x`
- Docker + Docker Compose v2 (for PostgreSQL `17` & Redis `7`), or managed `DATABASE_URL` / `REDIS_URL`

### 1. Configure Environment (`.env.example`)

```bash
cp .env.example .env
# Edit .env with a strong JWT_SECRET (>= 32 chars in production), DATABASE_URL,
# and optional REDIS_URL / ADMIN_EMAIL / ADMIN_PASSWORD / GEMINI_API_KEY
```

### 2. Start PostgreSQL & Redis

```bash
docker compose up -d postgres redis
```

### 3. Install, Migrate, Build & Run

```bash
npm install
npm run migrate
npm run build
node backend/dist/index.js
```

Open **http://localhost:3000** (same-origin Fastify serves the built React app, `/api/*`, and `/ws`).

For frontend HMR development alongside the API:

```bash
npm run dev:server   # Terminal 1 (http://localhost:3000)
npm run dev:web      # Terminal 2 (http://localhost:5173, proxies /api and /ws)
```

### 4. Multi-Instance Docker Stack (Nginx + 2 API Replicas)

```bash
docker compose up --build
# Served at http://localhost:8080 behind Nginx
```

---

## Environment Variables (`.env.example`)

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `DATABASE_URL` | Yes (prod) | PostgreSQL connection string (SSL auto-enabled for remote hosts) |
| `JWT_SECRET` | Yes (prod) | Signing secret (`>= 32` chars required in `NODE_ENV=production`) |
| `ALLOWED_ORIGINS` | Yes (prod) | Comma-separated exact origins for CORS/CSRF (no trailing slash) |
| `PORT` / `HOST` | No | Server bind address (defaults `3000` / `0.0.0.0`) |
| `TRUST_PROXY` | Prod | Set `true` behind Render/Nginx reverse proxy |
| `REDIS_URL` | Multi-inst | Leave empty on single-instance free tier (uses local bus) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | No | Optional idempotent admin bootstrap (password `>= 12` chars in prod) |
| `SIMULATOR_ENABLED` / `BALL_INTERVAL_MS` / `DEMO_MAX_OVERS` | No | Demo match simulator controls (defaults `true`, `2500`, `5`) |
| `AI_PROVIDER` / `GEMINI_API_KEY` / `GROQ_API_KEY` | No | Optional LLM adapter (`gemini` / `groq` / `none`) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | No | Optional Web Push keys (falls back to browser Notifications when unset) |

---

## API & WebSocket Contract

### Mandatory Contract (Kept Exact)

| Endpoint | Purpose | Key Status Codes |
| :--- | --- | --- |
| `GET /api/health` | Exact `{ "status": "ok" }` health check | `200` |
| `POST /api/auth/signup` | Public fan signup (`role` forced to `fan`) | `201`, `400`, `409` |
| `POST /api/auth/login` | Email/password login returning `{ token, user }` | `200`, `401` |
| `GET /api/auth/me` | Current authenticated user | `200`, `401` |
| `POST /api/auth/logout` | Clears session cookie | `200` |
| `GET /api/matches` | Lists matches including `demo` | `200` |
| `GET /api/matches/:id` | Snapshot with `lastSeq`, scorecard, recent balls, summaries | `200`, `404` |
| `GET /api/matches/:id/balls?since=<seq>` | Persisted balls across **all cycles** (`seq > since` asc) | `200`, `400`, `404` |
| `WS /ws?matchId=<id>&since=<seq>` | Public live feed + buffer-then-drain replay (`type:"ball"`, `seq`) | `400`/`404` reject |
| `POST /api/matches/:id/predictions` | Predict next open over (`0-5`, `6-10`, `11+`) | `201`, `400`, `401`, `409` |
| `GET /api/matches/:id/leaderboard` | Authoritative prediction leaderboard | `200`, `404` |
| `GET /api/matches/:id/chat?limit=50` | Latest accepted chat messages chronologically | `200`, `404` |
| `POST /api/matches/:id/chat` | Rate-limited (5/10s), moderated chat | `201`, `400`, `401`, `422`, `429` |
| `POST /api/matches/:id/ask` | DB-grounded Ask the Match assistant | `200`, `400`, `404`, `429` |
| `POST /api/matches/:id/simulate` | Admin-only bowl 1 delivery (empty body supported) | `200`, `401`, `403`, `404` |
| `GET /api/ai/status` | Safe non-secret AI adapter & quota status | `200` |

### Additional Implemented Endpoints

| Endpoint | Purpose | Key Status Codes |
| :--- | --- | --- |
| `DELETE /api/matches/:id/chat/:messageId` | Admin-only delete message + WS `chat_deleted` | `200`, `401`, `403`, `404` |
| `DELETE /api/matches/:id/chat` | Admin-only clear match chat + WS `chat_cleared` | `200`, `401`, `403`, `404` |
| `GET /api/matches/:id/simulator/status` | Admin-only auto-simulator status | `200`, `401`, `403` |
| `POST /api/matches/:id/simulator/pause` | Admin-only pause auto-simulator | `200`, `401`, `403` |
| `POST /api/matches/:id/simulator/resume` | Admin-only resume auto-simulator | `200`, `401`, `403` |
| `GET /api/matches/:id/predictions/state` | Open prediction window, crowd counts, own picks | `200`, `404` |
| `GET /api/matches/:id/predictions/me` | Authenticated user's predictions & current state | `200`, `401`, `404` |
| `GET /api/push/status` / `POST` / `DELETE /api/push/subscribe` | Wicket alert subscription endpoints | `200`, `201`, `400` |

---

## Testing & Verification

```bash
npm run typecheck
npm run build
npm test
```

Latest verified test totals (**61/61 passed**):
- `@krikbuzz/shared`: **11/11 passed** (cricket rules, free hit, WD/NB/B/LB, overs, prediction scoring)
- `@krikbuzz/server` (`backend/`): **49/49 passed** (env, JWT/bcrypt, health, auth/match contracts, Redis leader lease & TTL failover, 2-instance Redis WS fan-out & concurrent replay race, prediction concurrency & idempotency, chat 422/429 + EN/HI/TE filter + admin delete/clear WS RBAC, commentary cache, innings summary number guard, 32 Ask the Match tests)
- `@krikbuzz/web` (`frontend/`): **1/1 passed** (`wsClient` backoff/jitter)

Smoke & 50-client load scripts:

```bash
npx tsx scripts/verify_live.ts --base-url https://krikbuzz-live-u0qq.onrender.com
npx tsx scripts/loadtest.ts --base-url http://127.0.0.1:3000 --clients 50 --duration-ms 14000 --disconnect-count 10
```

Previous local single-host load test (Windows `node v24.12.0` + WSL2 Docker `postgres:17-alpine`, `redis:7-alpine`, 50 clients, 10 disconnected & reconnected mid-stream):
- **Duplicates:** `0` | **Out-of-order:** `0` | **Gaps:** `0` | **Clients behind:** `0`
- **Fan-out spread:** `p50=1ms`, `p95=3ms`, `p99=4ms`, `max=4ms`
- **E2E (`createdAt` → client recv):** `p50=0ms`, `p95=156ms`, `p99=157ms`, `max=157ms`

Live cloud verification (`https://krikbuzz-live-u0qq.onrender.com`, desktop `1280×800` & mobile `360×780`):
- `GET /api/health` → `{"status":"ok"}`, `wss://` connected (`LIVE · #seq` advancing smoothly across matches), **0 console errors**, **0 HTTP 4xx/5xx**, **0 horizontal overflow at 360px**.

---

## Known Limitations

- **Render free-tier spin-down:** Free web service sleeps after ~15 minutes of inactivity; the next visitor waits ~30–50 seconds for cold start.
- **Neon free-tier compute cap:** 100 CU-hours/month with scale-to-zero; do not attach a 24/7 uptime pinger.
- **Single-instance in-memory bus on Render:** `REDIS_URL` is intentionally omitted on the free deployment to avoid burning through serverless Redis command quotas. Multi-instance Redis Pub/Sub is implemented and tested locally via Docker Compose / Vitest.
- **AI provider live key:** No `GEMINI_API_KEY` / `GROQ_API_KEY` is configured in production yet, so commentary, moderation, Ask, and summaries run honest deterministic fallback paths.
- **Web Push VAPID keys:** Unset in production; wicket alerts use browser `Notification` API when permission is granted.

---

## AI Usage Log

This project was built collaboratively with **Antigravity** (AI coding assistant). All generated code was verified via strict TypeScript checks, Vitest integration tests, real Docker builds, and live browser QA.

| Phase / Area | How AI Assisted | How It Was Verified |
| :--- | :--- | :--- |
| Architecture & Core Stack | Designed workspace boundaries (`shared`/`backend`/`frontend`), PostgreSQL schema, `FOR UPDATE` delivery tx, outbox worker, leader lock, and WS buffer-then-drain replay | `npm run typecheck`, `npm test` (61/61), `loadtest.ts` (0 gaps/dups) |
| UX Polish & State Bugs | Rebalanced hero scoreboard, dark/light ball pill palette, sticky right panel, fixed stale prediction feedback, clean bowler `W/R (O)` format, removed developer jargon & double scrollbars | Browser QA across `1280×800` Light/Dark and `360×780` mobile |
| Intro Animation | Built single-canvas batter's-eye 3D pitch & glass-shatter intro (`CricketRiftIntro.tsx`) with `prefers-reduced-motion` skip and clean unmount | Frame-by-frame desktop & `360px` browser verification |
| Ask the Match & Admin Moderation | Expanded `ask.ts` to 39 intents + flexible player lookup + cricket rules while keeping refusal guards; added admin chat delete/clear (`DELETE` + WS sync) and simulator pause/resume | `phase8.ai.test.ts` (32+ Ask cases), `phase7.chat.test.ts` (RBAC + WS sync), live API checks |
| Render + Neon Deployment | Aligned `package.json`, `Dockerfile`, and `app.ts` to `backend/`/`frontend/`; added `.dockerignore`; fixed Alpine `npm/cli#4828` build error | Full `node:24-alpine` Docker build + live QA on `https://krikbuzz-live-u0qq.onrender.com` |
