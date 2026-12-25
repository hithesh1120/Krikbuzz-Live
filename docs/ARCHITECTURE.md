# Architecture — Krikbuzz Live

> Full document maintained identically at [../ARCHITECTURE.md](../ARCHITECTURE.md).

## 1. System Diagram

```mermaid
flowchart LR
  User["Browser / Mobile PWA\n(React 19 + TanStack Query + Native WS)"]
  GH["GitHub (main)"]
  subgraph Render["Render Free Web Service (Docker · node:24-alpine)"]
    API["Fastify 5 REST API\n(Auth · Matches · Predictions · Chat · Ask · Push)"]
    WS["Native ws Hub\n(Buffer-then-Drain Replay)"]
    SIM["Demo T5 Simulator\n(Leader Lease · Pause/Resume)"]
    BUS["Realtime Bus\n(Local in-memory OR Redis Pub/Sub)"]
    OUT["Outbox Worker\n(SKIP LOCKED retry)"]
  end
  PG["Neon PostgreSQL 17\n(Single Source of Truth · SSL)"]
  AI["Optional AI Adapter\n(Gemini / Groq + Cache + Circuit Breaker)"]

  GH -->|"Auto-deploy on push"| Render
  User <-->|"HTTPS /api/* + SPA"| API
  User <-->|"WSS /ws?matchId=demo&since=seq"| WS
  API -->|"FOR UPDATE Tx"| PG
  SIM -->|"Transactional bowlDelivery()"| PG
  OUT -->|"Poll unpublished events"| PG
  API --> BUS
  SIM --> BUS
  OUT --> BUS
  BUS -->|"Room fan-out"| WS
  API -.->|"Async (never blocks ball)"| AI
```

---

## 2. Workspace Boundaries

- **`shared/`** contains zero I/O: pure cricket scoring rules, prediction bucket math, broadcast commentary templates, Zod v4 validation schemas, and TypeScript wire/domain types.
- **`backend/`** owns persistence (`pg`), coordination (`ioredis` / local bus), HTTP (`fastify`), native WebSockets (`ws`), authentication (`bcryptjs` + HS256 JWT), simulator execution, chat moderation, push routes, and AI provider adapters (`@google/genai` / Groq).
- **`frontend/`** is a strict React 19 SPA using TanStack Query for snapshots/mutations, the native browser WebSocket API for real-time updates, PWA manifest + Service Worker (`sw.js`), Web Speech API Voice Ask, and the Canvas 2D intro overlay (`CricketRiftIntro`).

---

## 3. Data Model (`backend/migrations/001_init.sql`)

PostgreSQL is the single authoritative source of truth across 10 versioned tables:

| Table | Purpose | Key Constraints / Indexes |
| :--- | :--- | :--- |
| `users` | Fan and admin accounts | `UUID PK`, `UNIQUE(email)`, `password_hash`, `role IN ('fan','admin')` |
| `matches` | Match metadata & live JSON state | `TEXT PK` (`demo`), `current_cycle`, `current_innings`, monotonic `BIGINT next_seq`, `state_json JSONB` |
| `players` | Fictional 22-player squads (`DCB` & `MRM`) | `FK match_id`, `role IN ('batter','bowler','all_rounder','wicket_keeper')` |
| `balls` | Immutable delivery log across all cycles | `UNIQUE(match_id, seq)`, `idx_balls_match_cycle_innings_over` |
| `predictions` | User over predictions (`0-5`, `6-10`, `11+`) | `UNIQUE(user_id, match_id, cycle_number, innings, over_number)` |
| `prediction_scores` | Idempotent scoring ledger | `UNIQUE(prediction_id)` prevents double-scoring on retries |
| `chat_messages` | Accepted fan chat messages only | `CHECK (moderation_status = 'accepted')`, `idx_chat_messages_match_time` |
| `commentary_cache` | Reusable AI commentary lines | `PRIMARY KEY (signature)` e.g. `LEGAL|r4|e0|w0|fh0` |
| `innings_summaries` | End-of-innings recaps | `UNIQUE(match_id, cycle_number, innings)`, `CHECK` exactly 3 highlights |
| `outbox_events` | Transactional outbox for event delivery | `UNIQUE(event_id)`, partial index `WHERE published_at IS NULL` |

*(Migrations run automatically on startup under `pg_advisory_lock` in `backend/src/database/migrate.ts`.)*

---

## 4. Core Engineering Flows

### Delivery Transaction & Outbox Pattern (`backend/src/simulator/deliveryService.ts`)
1. Lock the `matches` row with `SELECT ... FROM matches WHERE id = $1 FOR UPDATE`.
2. Compute the new state via pure `shared/src/cricket/engine.ts` (`applyDelivery`).
3. Allocate global `seq = next_seq` (never resets across innings, cycles, or restarts).
4. Insert `balls`, optionally insert `innings_summaries`, handle zero-gap innings/cycle rollover, update `matches`, and insert `outbox_events` **inside one transaction**.
5. **Commit first**, then publish immediately on `bus` and mark `outbox_events.published_at`.
6. Background `outboxWorker.ts` polls unpublished events using `FOR UPDATE SKIP LOCKED` every `1.5s`.
7. Post-commit hooks (`onBallCommitted`, `onOverCompleted`, `onInningsCompleted`) run asynchronously so AI calls and prediction scoring **never delay live ball broadcast**.

### Simulator Leader Lock (`backend/src/simulator/leaderLock.ts`)
- Acquires `krikbuzz:sim:leader:demo` with atomic `SET key token NX PX 10000` (or local single-instance mode when `REDIS_URL` is unset).
- Renews every `3s` and releases on shutdown using **Lua compare-and-set scripts** verifying `GET key == token`.
- Supports admin-only **Pause / Resume** controls via `backend/src/simulator/routes.ts`.

### Gap-Free WebSocket Replay (`backend/src/realtime/wsHub.ts`)
1. Validate `matchId` (must exist) and optional non-negative `since`.
2. Register socket in `replaying` state **immediately before** querying PostgreSQL.
3. Buffer incoming live `ball` events per client (bounded at `256` items).
4. Page PostgreSQL (`seq > since` across **all cycles**) ascending, tracking `lastSentSeq`.
5. Sort & drain buffered live events strictly `> lastSentSeq`; if a gap appears, fetch missing rows from PostgreSQL first.
6. Transition `session.mode = 'live'` synchronously with **zero `await`** after checking an empty buffer.
7. Disconnect slow clients exceeding `256` queued items or `1 MiB` `bufferedAmount` with retryable code `1013`.
8. Run `25s` ping/pong heartbeats to reap dead connections.

### Prediction Locking & Scoring (`backend/src/predictions/service.ts`)
- Both `submitPrediction` and `bowlDelivery` lock `matches` `FOR UPDATE`, eliminating races with the first ball of an over.
- Any persisted delivery (including `WD`/`NB`) locks that `(cycle, innings, over)`.
- Scoring uses `INSERT INTO prediction_scores ... ON CONFLICT (prediction_id) DO NOTHING RETURNING id` before updating `predictions.status = 'scored'`.
- Incomplete innings-ending predictions are voided idempotently with `0` points.

### Chat Rate Limiting, Moderation & Admin Controls (`backend/src/chat/`)
- Sliding-window limiter (`rateLimiter.ts`): 5 messages / rolling 10s across all instances (Redis sorted-set + Lua, with single-instance fallback); returns `429` + `Retry-After`.
- Moderation pipeline (`moderation.ts`): normalized EN/HI/TE local filter → optional Zod-validated LLM classifier (`<message>...</message>` untrusted wrapper) → honest `fallback`. Rejected messages return `422` and are never persisted or broadcast.
- Admin moderation (`routes.ts`, `service.ts`): `DELETE /api/matches/:id/chat/:messageId` and `DELETE /api/matches/:id/chat` guarded by `requireAdmin`, emitting real-time `chat_deleted` / `chat_cleared` events over `bus` so every connected browser updates instantly.

### AI System (`backend/src/ai/`)
- **Provider adapter (`provider.ts`):** `@google/genai` primary, optional Groq secondary, timeout, circuit breaker (3 failures → 30s open), UTC daily call limit.
- **Commentary (`commentary.ts`):** Async, cache-keyed by delivery signature, deduplicated in-flight, rejects >24 words or invented digits, broadcasts separate `type: "commentary"` referencing `seq`.
- **Ask the Match (`ask.ts`):** Fixed **39-intent** Zod schema (LLM intent classification when available, rich deterministic rule router + player-name matching fallback). Application computes every number directly from PostgreSQL; prompt injections and unsupported topics (`who will win`, weather, off-topic trivia) are refused cleanly.
- **Innings summaries (`inningsSummary.ts`):** Computes exact 3 highlights deterministically; optional AI wording polish is rejected if any output number is absent from computed facts.

---

## 5. Key Trade-Offs

| Decision | Chosen Approach | Alternative Considered | Trade-Off & Why |
| :--- | :--- | :--- | :--- |
| **Free Hosting Stack** | Render Free Docker (single origin) + Neon Free Postgres | Vercel serverless / Render Free Postgres | Vercel cannot hold persistent native `ws` sockets or a continuous simulator; Render Free Postgres expires after 30 days. Render + Neon stays free indefinitely with zero CORS complexity. |
| **Event Bus on Free Tier** | Leave `REDIS_URL` unset on Render (in-memory bus); use Redis Pub/Sub in Docker Compose / multi-instance | Upstash Free Redis on Render | A 2.5s simulator + outbox exceeds Upstash's 500k commands/month cap within days. Using the local bus on a single Render instance costs \$0, while Redis Pub/Sub remains wired & tested for horizontal scaling. |
| **Idle Behavior** | Accept Render 15-min spin-down (~30–50s cold start) & Neon scale-to-zero | 24/7 uptime pinger | Keeps Neon well within its 100 CU-hours/month free tier; a 24/7 pinger would exhaust free compute before month-end. |
| **Native `ws` vs Socket.IO** | Native `ws` + custom `seq` buffer-then-drain replay | Socket.IO | Lighter protocol, full control over replay ordering and backpressure, zero extra client bundle weight, exact match to the required WebSocket contract. |
| **AI Reliability** | Async commentary + deterministic fallbacks + strict number verification | Blocking LLM call per ball | Scores never stall when AI keys are absent, slow, or rate-limited; zero hallucinated numbers can enter stats, summaries, or commentary. |
| **Docker Install Strategy** | `npm install --no-audit --no-fund` in `Dockerfile` | `npm ci` | Avoids `npm/cli#4828` cross-platform optional native binding failures (`rolldown`, `lightningcss`, `esbuild`) when lockfiles originate on Windows and build on Linux Alpine. |
| **Push Alerts Without VAPID** | `/api/push/*` routes + in-memory subscription store + browser `Notification` fallback | Mandatory VAPID + DB migration | Keeps wicket alerts working out of the box without requiring extra env setup or breaking existing migrations. |
| **Admin Bootstrap** | Seeded only via `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars (`>= 12` chars in prod) | Public role field or hardcoded demo admin password | Prevents privilege escalation and committed credentials while keeping admin testing reproducible. |
