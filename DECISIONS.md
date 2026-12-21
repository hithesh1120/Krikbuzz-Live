# Architectural & Specification Decisions — Krikbuzz Live

> Status: **Phase 1 draft (pending user approval before implementation).**

This document records ambiguities, conflicts, and technical trade-offs resolved during planning. If the official competition portal or automated evaluator contract contradicts any decision below, the official contract takes precedence and this file will be updated.

---

## D-01: Competition Deadline & Submission Rules Discrepancy

- **Conflict:** `SPEC.md` cites **Sunday, 27 December 2026, 11:59 PM IST** as the working deadline. The publicly indexed AccioJob India AI Open 2026 page lists **December 26, 2026, 11:59 PM IST** for Round 2 submission, with the live deployment required to stay active until **January 31, 2027**, and requires a **fresh repository created after Round 2 unlocks on December 21**.
- **Resolution:** Plan delivery to finish **before Saturday, 26 December 2026, 11:59 PM IST** (24-hour safety margin). User must verify the exact deadline and automated evaluator contract in the logged-in competition portal before Phase 2 starts.
- **Repository action:** `c:\Users\hithe\OneDrive\Desktop\Krikbuzz` currently has **no `.git` directory** and falls under a parent Git repo at `C:\Users\hithe`. Initialize a dedicated repo (`git init`) inside `Krikbuzz` upon Phase 1 approval so commits are isolated and clean for submission.

## D-02: Backend Framework — Fastify vs Express.js

- **Conflict:** The existing `readme.txt` lists **Express.js**; `SPEC.md` Section 2 specifies **Fastify** consistently.
- **Decision (proposed):** Use **Fastify (`5.12.x`)** per `SPEC.md`. Fastify has lower overhead for high-frequency ball broadcasts, built-in structured Pino logging with redaction support, TypeScript-first ergonomics, and clean native HTTP server access for `ws` WebSocket upgrades on the same port.
- **Action needed:** Confirm Fastify over Express.js during Phase 1 approval; `README.md` will reflect the actual framework used.

## D-03: Password Hashing — `bcryptjs` vs `argon2`

- **Options:** `argon2` (`0.45.x`, native C++ addon) vs `bcryptjs` (`3.0.x`, pure JS).
- **Decision (proposed):** Use **`bcryptjs` (cost factor 10–12)** or **`argon2`**. Wait—let's default to **`bcryptjs` (cost 10)** for Phase 2 reliability on Windows and minimal Docker images without native build-toolchain risk, OR verify `argon2` prebuilt binaries on Node 24 Windows + Alpine Linux. `bcryptjs` works identically everywhere, requires zero native compilation, and satisfies `SPEC.md` ("bcrypt or Argon2id. Choose one implementation and document it"). Document this trade-off clearly in `README.md` and `docs/WALKTHROUGH.md`.

## D-04: Demo Match Format & Overs

- **Decision (proposed):** Configure the `demo` match with `DEMO_MAX_OVERS=5` (5 overs per innings, 30 legal balls per innings), clearly labelled **"Simulated Demo · 5-Over Exhibition"** (never called T20). The shared cricket engine enforces standard bowling rules (no consecutive overs; `max_overs_per_bowler = Math.ceil(maxOvers / 5)` for short formats and `4` for 20-over matches).
- **Rationale:** At `BALL_INTERVAL_MS=2500`, a 5-over innings lasts ~75–90 seconds, allowing evaluators to observe live over completion, prediction locking/scoring, innings summaries, and cycle rollover within a 3-minute check.

## D-05: Global Sequence (`seq`) Semantics

- **Decision:** Maintain a monotonically increasing `next_seq` counter on the `matches` row (`BIGINT`), locked with `SELECT ... FOR UPDATE` inside the delivery transaction. Allocate `seq` strictly ascending across all innings, cycles, and restarts; never reset it. Enforce `UNIQUE(match_id, seq)` on `balls`.
- **Replay rule:** `GET /api/matches/:id/balls?since=<seq>` and `/ws?matchId=<id>&since=<seq>` filter strictly by `match_id = $1 AND seq > $2` across **all cycles**—never filtering by `current_cycle`.

## D-06: Prediction Locking & Target Selection

- **Decision:** Predictions target the next unstarted over determined strictly on the server:
  - While over `N` of innings 1 is in progress (`N < max_overs`), target is `(innings: 1, over: N + 1)`.
  - While the final over (`max_overs`) of innings 1 is in progress, target is `(innings: 2, over: 1)` provided innings 2 has not started.
  - While over `N` of innings 2 is in progress (`N < max_overs`), target is `(innings: 2, over: N + 1)`.
  - Before over 1 ball 1 of an innings is bowled, `(innings, over: 1)` is open.
- **Concurrency:** Both `POST /api/matches/:id/predictions` and delivery insertion acquire `FOR UPDATE` on the `matches` row. An over locks atomically the moment its first delivery (legal **or** illegal) is persisted.

## D-07: Authentication & Session Handling

- **Decision:** Dual-friendly Bearer JWT authentication:
  - `POST /api/auth/signup` and `POST /api/auth/login` return `{ token, user }` (JWT signed with HS256, secret from `JWT_SECRET`, default expiry `7d`).
  - Backend accepts `Authorization: Bearer <token>` on all protected routes (full compatibility with automated API evaluators) **and** optionally sets an `HttpOnly; SameSite=Lax; Secure` cookie (in production) with Origin/CSRF check for cookie-authenticated mutations.
  - Public signup **always** forces `role = 'fan'`, ignoring any client-supplied role.
  - Admin account is seeded idempotently from `ADMIN_EMAIL` / `ADMIN_PASSWORD` only if both are set and `ADMIN_PASSWORD` meets strength rules (skipped safely with a warning if absent/weak).

## D-08: Local Environment Constraints (Windows, No Docker/Postgres/Redis Installed)

- **Observation:** Local machine has **Node.js `v24.12.0`**, **npm `11.6.0`**, **Git `2.51.0`**. It does **not** currently have `docker`, `redis-server`, or runnable PostgreSQL binaries (`C:\Program Files\PostgreSQL\18` contains leftover `data`/PostGIS files without `postgres.exe` or `psql.exe`).
- **Resolution:**
  - Still author a complete `Dockerfile`, `docker-compose.yml` (Postgres + Redis 7 + Nginx + 2 API replicas), and `nginx/` config for reproducible multi-instance execution and judges.
  - For running tests and local dev on this machine during Phases 2–10, we will need either:
    1. A managed PostgreSQL URL (e.g., Neon / Supabase / Railway) + optional managed Redis URL (e.g., Upstash / Redis Cloud), **or**
    2. Installing PostgreSQL (and Docker Desktop) locally.
  - We will never fake PostgreSQL with in-memory arrays. Redis has a documented single-instance in-process fallback for local dev only; production multi-instance mode requires Redis.

## D-09: AI Provider Adapter & Model Selection

- **SDK:** Google's official `@google/genai` (`3.12.x`, requires Node >= 22 — compatible with local Node 24) as primary adapter, plus an optional Groq adapter (`groq-sdk` or OpenAI-compatible `fetch`) enabled via `AI_PROVIDER=groq`.
- **Models:** Read strictly from env (`GEMINI_MODEL`, `GROQ_MODEL`) with safe defaults configurable at deploy time (e.g., `gemini-3.5-flash-lite` or `gemini-3.8-flash` for low-latency structured tasks—exact quota availability to be verified with the user's API key).
- **Quota & Fallback:** Daily call counter (`AI_DAILY_CALL_LIMIT`), per-call timeout (`AI_TIMEOUT_MS`), bounded retry with `Retry-After` handling, circuit breaker, structured Zod validation, commentary cache keyed by structured delivery signature, and deterministic fallbacks clearly labelled `template` / `fallback` (never misrepresented as LLM output).

## D-10: Dependency Versioning Strategy

- **Verified npm versions (checked 2026-12-21 via `npm view`):**
  - `fastify@5.12.10`
  - `@google/genai@3.12.0` (`node >= 22`)
  - `react@19.3.1`
  - `vite@8.4.4` (`node ^20.19.0 || >= 22.12.0`)
  - `tailwindcss@4.3.5` + `@tailwindcss/vite@4.3.5`
  - `pg@8.23.1`
  - `ws@8.23.4`
  - `zod@4.6.7`
  - `ioredis@6.2.0`
  - `@tanstack/react-query@5.108.9`
  - `react-router@8.5.5`
  - `lucide-react@1.94.0`
  - `vitest@5.1.2`
  - `bcryptjs@3.0.3`
- **Zod v4 note:** Validate request payloads and AI outputs directly with `zod` (`safeParse`) in thin helpers rather than coupling Fastify to third-party type-provider plugins that may lag Zod v4.

## D-11: Workspace Package Manager

- **Observation:** `npm` (`11.6.0`) is installed; `pnpm` is not installed.
- **Decision:** Use **npm workspaces** (`shared`, `server`, `web`) with a single root `package-lock.json` for deterministic installs and zero extra global tooling.

## D-12: Fictional Teams & Original Branding

- **Decision:** Use 100% fictional team names and players for `demo` (e.g., **Deccan Blaze (`DCB`)** vs **Marina Mariners (`MRM`)** with invented squads of 11 players each). No real player names, franchise trademarks, or board logos. Clear badge: **"Simulated Demo Match"**.
