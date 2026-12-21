# Krikbuzz Live

A real-time, mobile-first simulated cricket match centre built for **AccioJob India AI Open 2026 — Full Stack Developer (Build Track)**.

> **Three-line summary:** Krikbuzz Live is a real-time cricket match centre powered by PostgreSQL, Redis Pub/Sub, and native WebSockets with gap-free buffer-then-drain replay across match cycles. Fans watch an always-running fictional 5-over simulated demo match (`demo`), make race-safe over predictions for a live leaderboard, chat with atomic rate limiting and multilingual moderation, and query **Ask the Match** grounded strictly in persisted database statistics. AI features use `@google/genai` (or optional Groq) with caching, daily quotas, circuit breakers, and honest deterministic fallbacks so live scores never stall.

---

## Architecture Overview

```mermaid
flowchart LR
  Web["React 19 + Vite + Native WS"] -->|"/api/* (REST)"| API["Fastify 5 API (Node 24)"]
  Web -->|"/ws?matchId=demo&since=seq"| WS["Native ws Hub"]
  API -->|"FOR UPDATE Tx + Outbox"| PG["PostgreSQL 17"]
  API -->|"Pub/Sub + Leader Lock + Sliding Window"| Redis["Redis 7"]
  Redis -->|"Room fan-out"| WS
  API -.->|"Async (never blocks ball)"| AI["Gemini / Groq Adapter + Cache"]
```

For full transaction, replay, leader-lock, moderation, and scaling details see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [DECISIONS.md](DECISIONS.md), and [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md).

---

## Tech Stack

- **Frontend (`web/`):** React `19.3`, TypeScript (strict), Vite `8.4`, Tailwind CSS `4.3`, TanStack Query `5`, React Router `8`, Lucide React, native browser WebSocket API (no Socket.IO)
- **Backend (`server/`):** Node.js `24` (engines `>=22.12`), Fastify `5.12`, TypeScript (strict), `ws`, Zod v4, `pg`, `ioredis`, `bcryptjs`, `jsonwebtoken`, `@google/genai`
- **Shared (`shared/`):** Pure deterministic cricket scoring engine, prediction rules, shared types, and Zod schemas
- **Infrastructure:** PostgreSQL `17`, Redis `7`, Nginx reverse proxy with WebSocket upgrade support, Docker Compose multi-instance setup (`api-1`, `api-2`)

---

## Repository Layout

```text
Krikbuzz/
  shared/src/
    types/              # Domain & API contracts
    cricket/            # Pure cricket engine, outcomes, commentary templates, predictions
    validation/         # Shared Zod v4 schemas
  server/
    migrations/         # 001_init.sql (versioned PostgreSQL schema)
    src/
      config/           # Zod env loader & redacted Pino logger config
      database/         # pg Pool, tx helper, advisory-locked migration runner
      auth/             # bcryptjs, JWT, Bearer/cookie CSRF guard, admin bootstrap
      matches/          # Fictional DCB vs MRM seed, snapshot & ball history APIs
      simulator/        # Transactional bowlDelivery(), Redis Lua leader lease, runner, admin route
      realtime/         # Redis Pub/Sub bus (+ local fallback), outbox worker, /ws hub
      predictions/      # FOR UPDATE locking, idempotent ledger scoring, voiding
      leaderboard/      # Authoritative aggregation & tie-breaking
      chat/             # Atomic Redis sliding-window limiter, EN/HI/TE local + AI moderation
      ai/               # Gemini/Groq adapter, async commentary cache, grounded Ask, innings summaries
    tests/              # Unit, contract, race, 2-instance WS, moderation, and 32 Ask tests
  web/src/              # Mobile-first Match Centre UI (dark/light themes, 6 tabs, Admin drawer)
  scripts/
    verify_live.ts      # Contract smoke verifier (--base-url)
    loadtest.ts         # 50-client WS latency & reconnect verifier (--base-url)
  nginx/nginx.conf      # Reverse proxy with /ws upgrade headers
  docker-compose.yml    # Postgres 17 + Redis 7 + api-1 + api-2 + Nginx
  Dockerfile            # Multi-stage Node 24 Alpine image
```

---

## Local Setup & Commands

### Prerequisites

- Node.js `>= 22.12` (tested on `v24.12.0`) and `npm` `11.x`
- Docker + Docker Compose v2 (for PostgreSQL `17` & Redis `7`), or managed `DATABASE_URL` / `REDIS_URL`

### 1. Configure Environment

```bash
cp .env.example .env
# Edit .env with a strong JWT_SECRET (>= 32 chars in production), DATABASE_URL, and optional REDIS_URL / GEMINI_API_KEY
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
node server/dist/index.js
```

Open **http://localhost:3000** (same-origin Fastify serves both the built React app, `/api/*`, and `/ws`).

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

## Mandatory API & WebSocket Contract

| Endpoint | Purpose | Key Status Codes |
| --- | --- | --- |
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

---

## Testing & Verification

Run all unit and live integration tests (with `DATABASE_URL` and `REDIS_URL` set):

```bash
npm run typecheck
npm run build
npm test
```

Latest verified local test totals:
- `@krikbuzz/shared`: **11/11 passed** (cricket rules, free hit, WD/NB/B/LB, overs, prediction scoring)
- `@krikbuzz/server`: **48/48 passed** (env, JWT/bcrypt, health, auth/match contracts, Redis leader lease & TTL failover, 2-instance Redis WS fan-out & concurrent replay race, prediction concurrency & idempotency, chat 422/429 & EN/HI/TE filter, commentary cache, innings summary number guard, 32 Ask the Match tests)
- `@krikbuzz/web`: **1/1 passed** (`wsClient` backoff/jitter)

Run live smoke & 50-client load tests against any running deployment:

```bash
npx tsx scripts/verify_live.ts --base-url http://127.0.0.1:3000
npx tsx scripts/loadtest.ts --base-url http://127.0.0.1:3000 --clients 50 --duration-ms 14000 --disconnect-count 10
```

Measured locally on Windows (`node v24.12.0`) + WSL2 Docker (`postgres:17-alpine`, `redis:7-alpine`):
- `verify_live.ts`: **11/11 passed**
- `loadtest.ts` (50 clients, 10 disconnected & reconnected mid-stream, 6 balls `seq 36..41`):
  - **Duplicates:** `0` | **Out-of-order:** `0` | **Gaps:** `0` | **Clients behind:** `0`
  - **Fan-out spread:** `p50=1ms`, `p95=3ms`, `p99=4ms`, `max=4ms`
  - **E2E (`createdAt` → client recv):** `p50=0ms`, `p95=156ms`, `p99=157ms`, `max=157ms`

*(Note: local single-host measurements only — not live internet/cloud deployment measurements.)*

---

## Known Limitations & Honest Status

- **Live cloud deployment:** Not yet deployed to a public HTTPS/WSS host; production config (`Dockerfile`, `docker-compose.yml`, `nginx/nginx.conf`, `.env.example`) is ready.
- **AI provider live key:** No `GEMINI_API_KEY` / `GROQ_API_KEY` is configured in this local `.env`, so live LLM responses were tested via deterministic fallback paths and stubbed provider adapters. Commentary, moderation, Ask, and summaries clearly label their source (`template`, `fallback`, `rule-classified`).
- **Docker full-stack run:** `postgres` and `redis` containers were run and verified via Docker Compose inside WSL2; the `api-1`/`api-2`/`nginx` Docker image build has not yet been executed locally.
- **Optional bonuses (PWA, Web Push, Voice Ask):** Deferred until mandatory public deployment verification passes.
- **AI tool disclosure:** This project was built collaboratively with an AI coding assistant (`Antigravity`) following the architecture and phased review process in `SPEC.md` and `DECISIONS.md`.

Krikbuzz Live is a modern, mobile-first, AI-powered real-time cricket match centre designed to bring cricket fans closer to every moment of the game.

The platform delivers continuously updating live scorecards, ball-by-ball commentary, real-time match events, interactive fan predictions, leaderboards, and live fan conversations through a responsive web application.

Unlike traditional score-checking applications, Krikbuzz Live combines real-time communication technology with AI-powered cricket insights to create an interactive match-watching experience.

## Core Features

- **Live Cricket Scoreboard:** Continuously updated runs, wickets, overs, run rate, batting statistics and bowling information.
- **Real-Time Ball-by-Ball Feed:** Instant delivery updates powered by native WebSockets.
- **Automatic Match Simulation:** An always-running demo cricket match that generates realistic delivery events.
- **Reliable Reconnection:** Sequence-based event tracking and replay so users can recover missed deliveries after network interruptions.
- **User Authentication:** Secure signup, login and role-based access control for fans and administrators.
- **AI Cricket Commentary:** Automatically generated contextual commentary for individual deliveries.
- **Fan Predictions:** Predict the runs scored in the upcoming over using three scoring categories: 0–5, 6–10 and 11+.
- **Live Leaderboard:** Points-based rankings calculated from prediction accuracy.
- **Realtime Fan Chat:** Interactive match-based conversations with rate limiting and AI-powered moderation.
- **Ask the Match:** An AI assistant that answers cricket-related questions using stored match statistics and refuses unsupported answers.
- **Responsive Experience:** Designed for mobile phones, tablets and desktop screens.

## Technology Stack

The intended architecture uses:

**Frontend**
- React
- TypeScript
- Vite
- React Router
- TanStack Query
- Native WebSocket API
- Responsive CSS

**Backend**
- Node.js
- Express.js
- TypeScript
- PostgreSQL
- Native WebSockets using the `ws` library
- JWT authentication
- Zod validation

**AI Integration**
- Google Gemini API
- AI-generated cricket commentary
- Data-grounded match question answering
- AI-powered chat moderation

**Infrastructure**
- PostgreSQL for persistent storage
- Redis Pub/Sub for optional multi-instance scaling
- Git and GitHub for version control
- Persistent hosting with WebSocket support

## Architecture

Krikbuzz Live follows a modular full-stack architecture consisting of a React frontend, REST API, PostgreSQL database, real-time WebSocket communication layer and AI service integrations.

The backend acts as the authoritative source for match events, scoring, predictions, user access and leaderboard calculations.

Every cricket delivery is stored with a unique increasing sequence number before being broadcast to connected clients. Reconnecting clients use their last received sequence number to retrieve missed deliveries in the correct order.

AI processing runs asynchronously wherever possible to prevent external AI service latency from delaying live match updates.

## Project Goal

The goal is to create a reliable, scalable and interactive cricket experience that combines real-time engineering, full-stack development, persistent data management and practical AI integration.

This project is being developed as part of **AccioJob India AI Open 2026 – Full Stack Developer, Build Track**.

## Important

Document implemented features, actual installation instructions, API endpoints, environment variables, tests and deployment details based on the real project source code.

Clearly identify incomplete features and avoid claiming that unverified functionality or performance targets have been achieved.
