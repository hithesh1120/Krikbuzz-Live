# Architecture — Krikbuzz Live

## 1. Boundaries & Data Flow

- **`shared/`** contains zero I/O: pure cricket scoring rules, prediction bucket math, Zod validation schemas, and TypeScript wire/domain types.
- **`server/`** owns persistence (`pg`), coordination (`ioredis`), HTTP (`fastify`), native WebSockets (`ws`), authentication (`bcryptjs` + HS256 JWT), simulator execution, and AI provider adapters (`@google/genai` / Groq).
- **`web/`** is a strict React 19 SPA using TanStack Query for snapshots/mutations and the native WebSocket API for real-time updates.

## 2. Database Schema (`server/migrations/001_init.sql`)

PostgreSQL is the single source of truth:
- `users`: UUID PK, unique email, `password_hash`, `role IN ('fan','admin')`.
- `matches`: string PK (`demo` for the continuous exhibition match), `max_overs`, `current_cycle`, `current_innings`, monotonic `BIGINT next_seq`, and `state_json` (`JSONB`).
- `players`: fictional squads tied to `matches`.
- `balls`: immutable delivery log with `UNIQUE(match_id, seq)` across all innings and cycles.
- `predictions`: `UNIQUE(user_id, match_id, cycle_number, innings, over_number)`.
- `prediction_scores`: idempotent ledger with `UNIQUE(prediction_id)` preventing double-scoring on retries or restarts.
- `chat_messages`: stores **accepted** messages only (`moderation_status = 'accepted'`).
- `commentary_cache`: keyed by structured delivery signature (e.g., `LEGAL|r4|e0|w0|fh0`).
- `innings_summaries`: `UNIQUE(match_id, cycle_number, innings)` + check constraint requiring exactly 3 highlights.
- `outbox_events`: transactional outbox guaranteeing committed ball events are retried if Redis publication transiently fails.

## 3. Delivery Transaction & Outbox Pattern (`server/src/simulator/deliveryService.ts`)

1. Lock the `matches` row with `SELECT ... FROM matches WHERE id = $1 FOR UPDATE`.
2. Compute the new state via pure `shared/src/cricket/engine.ts` (`applyDelivery`).
3. Allocate global `seq = next_seq` (never resets across innings, cycles, or restarts).
4. Insert `balls`, optionally insert `innings_summaries`, handle zero-gap innings/cycle rollover, update `matches`, and insert `outbox_events` **inside one transaction**.
5. **Commit first**, then attempt immediate `bus.publish(...)` and mark `outbox_events.published_at`.
6. Background `outboxWorker.ts` polls unpublished events using `FOR UPDATE SKIP LOCKED` every 1.5s.
7. Post-commit hooks (`onBallCommitted`, `onOverCompleted`, `onInningsCompleted`) run asynchronously so AI calls and prediction scoring **never delay live ball broadcast**.

## 4. Simulator Leader Lock (`server/src/simulator/leaderLock.ts`)

- Acquires `krikbuzz:sim:leader:demo` with atomic `SET key token NX PX 10000`.
- Renews every `3s` and releases on shutdown using **Lua compare-and-set scripts** verifying `GET key == token`.
- An old leader whose lease expired can never renew or delete the new leader's lock, and immediately stops ticking on renewal failure.

## 5. Gap-Free WebSocket Replay (`server/src/realtime/wsHub.ts`)

Buffer-then-drain algorithm:
1. Validate `matchId` (must exist) and optional non-negative `since`.
2. When `since` is provided, register the socket in `replaying` state **immediately before** querying PostgreSQL.
3. Incoming live `ball` events are appended to a bounded per-client buffer (`256` events).
4. Page PostgreSQL (`seq > since` across **all cycles**, never filtering by `current_cycle`) in ascending order, tracking `lastSentSeq`.
5. Synchronously sort & drain buffered live events strictly `> lastSentSeq`; if a gap is detected, fetch missing rows from PostgreSQL first.
6. With **zero `await`** between the empty-buffer check and state transition, switch `session.mode = 'live'`.
7. Slow clients exceeding `256` queued replay items or `1 MiB` `bufferedAmount` are closed with retryable code `1013`.
8. Heartbeat pings run every `25s` and terminate unresponsive sockets.

## 6. Prediction Locking & Scoring (`server/src/predictions/service.ts`)

- Both `submitPrediction` and `bowlDelivery` lock the `matches` row `FOR UPDATE`, eliminating races with the first ball of an over.
- Any persisted delivery (including `WD`/`NB`) locks that `(cycle, innings, over)`.
- Scoring uses `INSERT INTO prediction_scores ... ON CONFLICT (prediction_id) DO NOTHING RETURNING id` before updating `predictions.status = 'scored'`.
- Incomplete innings-ending predictions are voided idempotently with `0` points.

## 7. Chat Rate Limiting & Moderation (`server/src/chat/`)

- Atomic Redis sorted-set + Lua sliding-window limiter (`rateLimiter.ts`): 5 messages / rolling 10s across all API instances; returns `429` + `Retry-After`.
- Pipeline (`moderation.ts`): fast EN/HI/TE normalized token-bounded local filter (`localFilter.ts`) → optional Zod-validated LLM classifier (`<message>...</message>` untrusted data wrapper) → honest `fallback` if AI is unavailable. Rejected messages return `422` and are never persisted or broadcast.

## 8. AI System (`server/src/ai/`)

- **Provider adapter (`provider.ts`):** `@google/genai` primary, optional Groq secondary, timeout, circuit breaker (3 failures → 30s open), UTC daily call limit.
- **Commentary (`commentary.ts`):** Async, cache-keyed by delivery signature, deduplicated in-flight, rejects >24 words or invented digits, broadcasts separate `type: "commentary"` referencing `seq`.
- **Ask the Match (`ask.ts`):** LLM classifies intent ONLY (or deterministic keyword router fallback); Zod validates fixed 15-intent schema; application computes exact numbers from PostgreSQL; prompt injection & unsupported topics refused cleanly.
- **Innings summaries (`inningsSummary.ts`):** Computes exact 3 highlights deterministically; optional AI wording polish rejected if any output number is not in the computed facts.
