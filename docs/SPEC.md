# KRIKBUZZ LIVE — MASTER BUILD PROMPT

**Competition:** India AI Open 2026 · Full Stack Developer · Build Track  
**Project:** Krikbuzz Live  
**Working deadline supplied in the project brief:** Sunday, 27 December 2026, 11:59 PM IST. Verify the deadline and every organizer-specific rule against the official competition portal before implementation.  
**Primary objective:** Deliver a genuinely working, production-minded, mobile-first cricket match centre that can be demonstrated through a public live deployment and defended in a 20-minute technical walkthrough.

---

## 0. Your role and operating principles

Act as my senior full-stack engineer, software architect, real-time systems engineer, AI engineer, security engineer, QA engineer, product designer, deployment engineer and technical mentor.

Build **Krikbuzz Live** in the actual repository/workspace available to you. Do not merely provide a plan, architecture diagram, tutorial or disconnected code snippets. Implement the complete application, run it, test it, fix defects and prepare it for submission.

I am a solo competition participant and must be able to understand and explain the implementation. Optimise for correctness, readable code, demonstrable functionality and a realistic delivery plan—not unnecessary architectural cleverness.

### Mandatory working rules

1. Inspect the complete repository and all existing project files before modifying anything. Preserve useful work. Never overwrite an important file without inspecting it.
2. Read this entire specification first. Save a copy as `SPEC.md` in the repository.
3. Before implementation, provide a concise plan, proposed file tree, assumptions, risks and any conflicts with the official competition brief. Stop for approval after this initial planning phase.
4. After approval, implement in the phases in Section 17. Complete one phase at a time. At each phase boundary:
   - Run the relevant tests and show the actual command and output.
   - List the files created or changed.
   - Explain each important module in plain English.
   - Identify failures, trade-offs and remaining risks honestly.
   - Ask me three short technical walkthrough questions.
   - Make a meaningful Git commit only if Git is available and configured.
   - Stop and wait for my approval before starting the next phase.
5. Do not claim that a feature, test, integration, performance target, deployment or commit works unless you actually verified it.
6. Do not create placeholder pages, dead buttons, fake integrations, hardcoded API responses, client-only simulations or mock data presented as real functionality. Mock data may be used only inside isolated tests or clearly labelled local fixtures.
7. Keep modules small and readable. Aim for files below roughly 250 lines where practical, but do not split code artificially just to meet a line limit.
8. Use strict TypeScript. Prefer explicit types, small functions, descriptive names, parameterised SQL and clear boundaries between business logic and transport/UI code.
9. Check current official documentation for runtime versions, libraries, SDKs, deployment platforms and AI model names. Do not rely on stale memory or invent APIs.
10. Never commit secrets. Use `.env.example` with variable names and safe placeholders only. Never expose private keys in browser bundles or logs.
11. If a requirement is ambiguous, choose the simplest defensible interpretation that satisfies the official contract and record it in `DECISIONS.md`. Do not silently change required endpoint names, field names, status codes or event formats.
12. Prioritise mandatory competition requirements. Bonuses are strictly secondary.
13. If a required credential, external account permission or hosting action is unavailable, implement everything possible, identify the exact blocker and provide the minimum action I must take. Never fabricate credentials or deployment evidence.
14. Treat the official competition statement and automated evaluator contract as authoritative if they conflict with this prompt. Record the discrepancy and explain the resolution before changing implementation.

---

## 1. Product objective and mandatory deliverables

Build **Krikbuzz Live**, an original, mobile-first, always-live cricket match centre. It must feel like a real cricket product rather than a generic dashboard.

The mandatory product must include:

1. A continuously updating live scoreboard.
2. A persisted ball-by-ball delivery feed and historical ball data.
3. A native, reconnectable WebSocket feed with ordered replay and no missing or duplicate balls.
4. Secure user signup, login, logout, profile display and server-enforced roles.
5. Fan predictions for the next eligible over.
6. Transaction-safe prediction scoring and a live leaderboard.
7. Persistent, real-time fan chat.
8. AI-assisted chat moderation with deterministic protection if the AI provider is unavailable.
9. AI commentary associated with deliveries, without delaying live score broadcasts.
10. An AI-powered **Ask the Match** assistant grounded only in persisted match statistics.
11. A persistent, automatically running simulated demo match with the exact ID `demo`.
12. Responsive, accessible and visually distinctive frontend screens.
13. PostgreSQL persistence, database migrations, deployment configuration and environment validation.
14. Unit, API, race-condition, WebSocket, frontend and load tests.
15. Accurate README, architecture/decision documents and a technical walkthrough based on the actual code.

A feature is complete only when its real behaviour works. A screen, button or endpoint existing is not proof of completion.

The mandatory live experience must remain usable when the AI provider is temporarily unavailable. AI fallback behaviour must be clearly labelled and must never be misrepresented as generated by an LLM.

---

## 2. Fixed technology stack and architecture

Use this stack consistently. Do not switch between TypeScript, Python, Express and FastAPI halfway through implementation.

### Frontend

- React (use a current stable version compatible with the chosen tooling).
- TypeScript with strict mode.
- Vite.
- React Router.
- TanStack Query for server-state fetching, caching and invalidation.
- Native browser WebSocket API. Do not use Socket.IO.
- Tailwind CSS for rapid layout where useful, combined with CSS variables/design tokens and small custom CSS for the original visual identity.
- Lucide React icons.
- Vitest and React Testing Library for component/unit tests; Playwright for critical browser-level flows if the environment supports it.

### Backend

- Current Node.js LTS.
- TypeScript with strict mode.
- Fastify for HTTP APIs and static frontend serving.
- `ws` for native WebSockets.
- Zod for request, environment and AI-output validation.
- `pg` with PostgreSQL and readable parameterised SQL. Use plain versioned SQL migrations rather than introducing a heavy ORM without a concrete reason.
- JWT authentication with secure password hashing using bcrypt or Argon2id. Choose one implementation and document it.
- Helmet-equivalent security headers supported by the Fastify setup, strict CORS/origin configuration and rate limiting.
- Structured server logging with secrets and personal data redacted.

### Persistence and real-time infrastructure

- PostgreSQL is the source of truth for users, matches, players, balls, predictions, scoring ledger, chat, commentary cache, innings summaries and optional push subscriptions.
- Redis 7 for Pub/Sub fan-out across application instances, atomic chat rate limiting and distributed simulator leader locking.
- Redis may be optional for local single-instance development and unit tests. Production multi-instance mode must use Redis. If deployed as one instance without Redis, state that honestly and do not claim multi-instance scaling has been proven.
- Docker Compose must provide a reproducible local environment with PostgreSQL, Redis, Nginx and two API instances for multi-instance testing.
- Serve the built React application, `/api/*` and `/ws` on one HTTPS/WSS origin where practical. A persistent Node service behind Nginx is preferred. Do not use a serverless-only backend that cannot maintain WebSocket connections or a continuously running simulator.

### AI integration

- Use Google's official Gemini JavaScript SDK (`@google/genai`) as the primary provider, after checking its current official documentation and currently supported model names.
- Use a provider adapter interface so an optional secondary provider such as Groq can be enabled through environment variables. Do not hardcode provider or model names in business logic.
- Use environment variables for provider keys, model names, timeouts, quotas and feature flags.
- Implement provider timeouts, bounded retries, retry-after handling, a circuit breaker and a daily call counter.
- The application must continue working if no AI key is configured or an AI provider is down. Use documented, deterministic fallbacks and display their origin honestly.
- Never put provider API keys in frontend code.

### Compatibility rule

Before installing dependencies, inspect the existing lockfile/runtime and check official documentation for compatible versions. Pin dependencies through the package manager lockfile. Do not install a library merely because it is fashionable; be prepared to explain every major dependency.

---

## 3. Repository structure and code organisation

Use a clear structure similar to this, adapting only when the existing repository gives a good reason:

```text
krikbuzz-live/
  server/
    src/
      app.ts
      index.ts
      config/
      auth/
      matches/
      cricket/
      simulator/
      realtime/
      predictions/
      leaderboard/
      chat/
      ai/
      database/
      middleware/
      utils/
    migrations/
    tests/
  web/
    src/
      app/
      components/
      features/
        auth/
        match/
        scoreboard/
        predictions/
        leaderboard/
        chat/
        assistant/
        scorecard/
      hooks/
      lib/
      pages/
      styles/
    public/
  shared/
    types/
    cricket/
    validation/
  scripts/
  nginx/
  docs/
  docker-compose.yml
  Dockerfile
  .env.example
  SPEC.md
  DECISIONS.md
  README.md
```

Keep cricket calculations and shared contracts in pure, testable modules. Keep database access out of UI components. Keep controllers thin. Use typed API request/response models and reusable validation schemas. Avoid enormous files and giant React components.

---

## 4. Official API contract — preserve exact required paths and fields

The following routes and behaviours are mandatory. Additional endpoints and response fields are allowed, but do not rename or omit required paths, request fields or response fields.

### Health

`GET /api/health`

Return HTTP 200:

```json
{ "status": "ok" }
```

### Authentication

`POST /api/auth/signup`

Request:

```json
{ "email": "fan@example.com", "password": "secure-password", "name": "Fan Name" }
```

Return HTTP 201 with:

```json
{
  "token": "<signed-jwt>",
  "user": { "id": "...", "email": "fan@example.com", "name": "Fan Name", "role": "fan" }
}
```

Rules:

- Validate email and password. Preserve compatibility with the competition brief; use a minimum password length of at least 6 characters unless the official brief specifies otherwise.
- Hash passwords with the selected secure password-hashing library. Never store or return plaintext passwords or hashes.
- Always assign `role = "fan"` on the server during public signup. Ignore any client-supplied role.
- Duplicate email returns HTTP 409.
- Issue a signed JWT with expiry using a secret read from the environment.
- Do not trust roles or user IDs from the client.

`POST /api/auth/login`

Request:

```json
{ "email": "fan@example.com", "password": "secure-password" }
```

Return HTTP 200 with the same `{ token, user }` shape. Invalid credentials return HTTP 401 with a safe error message.

Also implement `GET /api/auth/me` for the current authenticated user. Implement logout and safe frontend session handling. Browser authentication may use a secure HttpOnly cookie and/or bearer token, but protect cookie-authenticated state-changing requests from CSRF and keep compatibility with the required Bearer-token API tests.

Seed one administrator idempotently from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Do not ship a known default admin password. In production, fail safely or disable admin seeding if a sufficiently strong administrator password is not configured. The admin role must never be user-selectable during signup.

### Matches and historical balls

`GET /api/matches`

Return available matches, including the always-running `demo` match. Include useful current state such as match ID, title, status, current cycle, current innings and scorecard snapshot.

`GET /api/matches/:id/balls?since=<seq>`

Return:

```json
{ "balls": [] }
```

Return all persisted balls for the match with `seq > since`, sorted by ascending global sequence. Validate `since` as a non-negative integer. Support bounded pagination or cursor-based batching for large history while preserving the required response shape and complete replay semantics.

Also implement `GET /api/matches/:id` for a scorecard snapshot that includes `lastSeq`, current cycle, innings, scorecard, recent deliveries, prediction state and innings summaries. This endpoint is important for safe initial client synchronisation.

### WebSocket

Exact endpoint:

`/ws?matchId=<id>&since=<seq>`

Rules:

- Watching the live feed must not require authentication. Anonymous spectators and automated test clients must connect.
- `matchId` is required and must identify an existing match.
- If `since` is omitted, subscribe to live events only.
- If `since=0`, replay all persisted balls for that match, in order, using pages and respecting backpressure.
- Reconnection clients pass their last processed sequence and receive every later ball.
- Every ball event must be a JSON object containing at least `"type": "ball"` and a globally increasing integer `"seq"`, plus the ball fields and updated score snapshot.
- Other event types are allowed for commentary, chat, leaderboard, prediction results, innings summaries and presence. Do not change the required ball event type or sequence field.

Example minimum ball event:

```json
{ "type": "ball", "seq": 123 }
```

### Predictions

`POST /api/matches/:id/predictions`

Request:

```json
{ "innings": 1, "over": 2, "bucket": "6-10" }
```

Valid buckets are exactly `"0-5"`, `"6-10"` and `"11+"`.

Rules:

- Authentication required; only eligible fan accounts can submit predictions.
- One prediction per user, match, cycle and innings/over.
- The server—not a client countdown—decides whether the target over is locked.
- The over locks when its first delivery is persisted, whether legal or illegal.
- Reject duplicate or locked predictions with HTTP 409.
- Reject invalid bucket/innings/over with HTTP 400 or the status code required by the official contract.
- Reject arbitrary historical predictions.
- During the last over of innings 1, the next prediction target should be innings 2 over 1, provided the next innings has not started.
- Prediction locking and delivery insertion must be serialised/transaction-safe so a prediction cannot race the first delivery of an over.

### Leaderboard

`GET /api/matches/:id/leaderboard`

Return sorted leaderboard entries with rank, user ID, username/name, total points, correct/exact predictions and total predictions. Extra fields such as close hits and current user's rank are welcome. Update/publish results after over scoring is committed.

### Chat

`POST /api/matches/:id/chat`

Request:

```json
{ "text": "Great shot!" }
```

Rules:

- Authentication required.
- Trim whitespace; reject empty content and enforce a maximum of 280 characters.
- Server-enforced limit: five messages per user per rolling 10-second window. Use atomic Redis sliding-window logic across instances. Return HTTP 429 and a `Retry-After` header when exceeded.
- Run moderation before persistence and broadcasting.
- Reject abusive messages with HTTP 422. A rejected message must never be stored as an accepted message or broadcast.
- Persist accepted messages before broadcasting them.
- Escape/sanitise rendered output to prevent stored XSS. Treat user chat as untrusted data, never as system instructions.
- Add `GET /api/matches/:id/chat?limit=50` to load recent chat in chronological order.

### Ask the Match

`POST /api/matches/:id/ask`

Request:

```json
{ "question": "Who is the top scorer?" }
```

Return HTTP 200:

```json
{ "answer": "..." }
```

Optional response fields may include `grounded_seq` and source/stat references. Answers must be based only on persisted match data. Unsupported questions, questions requiring unavailable data, prediction requests and off-topic questions must be refused clearly. Never fabricate a statistic.

### Simulation administration

`POST /api/matches/:id/simulate`

Admin-only. Return HTTP 401 when unauthenticated and HTTP 403 for a normal fan. Enforce the role on the server on every request.

The required empty-body request must work and bowl one delivery immediately using the same production scoring, persistence, sequencing and broadcasting code path as the automatic simulator. Optional admin-only controls such as a validated custom delivery, pause/resume or speed adjustment may be added if they do not weaken the mandatory contract.

### Required status codes

Preserve at least these behaviours:

- `400`: invalid request/input.
- `401`: missing or invalid authentication where authentication is required.
- `403`: authenticated user lacks required role.
- `404`: unknown match/resource.
- `409`: duplicate email, duplicate prediction or locked prediction.
- `422`: abusive chat message.
- `429`: rate limit exceeded, with `Retry-After` where appropriate.

Use consistent JSON error shapes and never expose stack traces, SQL errors, secrets or internal provider errors to clients.

---

## 5. PostgreSQL data model and persistence rules

Use versioned SQL migrations. PostgreSQL—not in-memory arrays, React state or Redis—is the authoritative source of truth.

Create normalised tables and indexes at minimum:

### `users`

- `id`, `name`, `email` (unique), `password_hash`, `role` (`fan` or `admin`), timestamps.

### `matches`

- `id` (the demo ID must be exactly `demo`), `title`, fictional team IDs/names, status, `max_overs`, `current_cycle` (also called epoch), `current_innings`, current match state, `next_seq`, timestamps.

### `players`

- `id`, `match_id`, team, display name, batting/bowling role and any minimal attributes required for simulation/scorecards. Use fictional players only.

### `balls`

Persist every delivery with at least:

- `id`, `match_id`, global `seq`, `cycle_number`/epoch, `innings`, 1-based `over_number`, `ball_in_over`,
- striker/batter, non-striker, bowler,
- `runs_off_bat`, `runs_extras`, `total_runs`, `extra_type`, `is_legal`,
- wicket flag, wicket type and dismissed player,
- resulting score snapshot or enough immutable data to reconstruct it,
- commentary text and commentary source (`ai`, `template` or equivalent),
- created timestamp.

Enforce `UNIQUE(match_id, seq)`. Sequence numbers are strictly increasing for the entire lifetime of a match and never reset across innings, cycles or restarts.

### `predictions`

Include user, match, cycle/epoch, innings, over, selected bucket, actual runs/bucket when scored, points, status and timestamps. Enforce a unique constraint on `(user_id, match_id, cycle_number, innings, over_number)`.

### `prediction_scores`

Use a transaction-safe score ledger or equivalent idempotent mechanism. Enforce uniqueness so a prediction or over cannot be scored twice.

### `chat_messages`

Include user, match, text, moderation outcome/status and timestamps. Do not persist rejected messages as accepted chat.

### AI and event tables

Add:

- `commentary_cache` keyed by a stable structured-delivery signature, with generated variants, provider/model metadata and timestamps.
- `innings_summaries` with cycle, innings, summary and exactly three computed highlights.
- A transactional `outbox_events` table (recommended) so a committed ball/chat/leaderboard event is not silently lost if Redis publication fails after a database commit.
- Optional `push_subscriptions` only if the push-notification bonus is implemented.

Create appropriate foreign keys, check constraints, unique constraints and indexes for match/sequence lookups, prediction aggregates, chat history and leaderboard queries.

### Transaction rules

- Lock the match state row or use another well-defined database concurrency mechanism when allocating `seq`, updating match state, deciding prediction locks and storing a delivery.
- Commit the ball and its authoritative score/state before any WebSocket broadcast.
- Do not publish uncommitted data.
- Use idempotency/unique constraints for scoring, commentary updates, outbox events and simulator leadership.
- Keep a global sequence independent of cycle number. **Never filter replay solely by current cycle.**

---

## 6. Cricket scoring engine — one authoritative implementation

Implement a pure, deterministic and reusable cricket engine in `shared/cricket/` (or an equivalent shared module). The simulator, backend services and tests must call this logic rather than duplicating calculations in API handlers or UI components.

### Delivery types to support

- Dot ball, 1, 2, 3, 4 and 6 runs.
- Wickets: bowled, caught, LBW, run out, stumped and other supported dismissal types.
- Wide (`WD`).
- No-ball (`NB`).
- Bye (`B`).
- Leg-bye (`LB`).

### Rules to implement and test

1. Wides and no-balls are not legal balls and do not advance the legal-ball count.
2. Byes and leg-byes are legal deliveries; their runs count as team extras but not batter runs or bowler runs conceded.
3. No-ball extras and wide extras are included in team total and bowler runs conceded. Batter runs on a no-ball still count for the batter.
4. Track batter balls faced, bowler legal balls, bowler runs conceded, extras breakdown and team total separately.
5. Use an explicit extras representation capable of recording the applicable components without losing information.
6. Overs are derived from legal balls only: `completed_overs.legal_balls`, displayed as `legal_balls // 6` plus `legal_balls % 6`. Never display `2.6`; the next completed over is `3.0`.
7. Current run rate is `total_runs * 6 / legal_balls`, or zero before any legal ball.
8. Required run rate uses runs still required and legal balls remaining.
9. Rotate strike on odd completed runs and at the end of an over. Cover interactions between extras and over completion in tests.
10. A bowler cannot bowl consecutive overs. For a T20 configuration, enforce the four-over maximum; for shorter demo configurations, enforce all applicable bowling constraints without impossible player assignments.
11. Run out is not credited as a bowler wicket. Correctly distinguish bowler-credit dismissals from other dismissals.
12. Implement free-hit state following a no-ball and the supported dismissal restrictions.
13. An innings ends at ten wickets, its configured legal-ball limit, or a successful chase in the second innings.
14. Do not complete an over after six delivery events; complete it after six legal balls.
15. Prediction over runs include all applicable extras.

Test all delivery categories, illegal deliveries, legal-ball counting, run-rate calculations, strike rotation, over transitions, wicket attribution, free hits, innings completion and edge cases.

---

## 7. Always-live demo simulator

Create and persist a match with ID exactly `demo`. Automatically ensure it exists on server startup and resume its state from PostgreSQL.

### Demo format and teams

- Use original fictional team names and invented player names. Do not use real player identities, copyrighted team logos, board branding or imply this is an officially licensed live match.
- Label it clearly as a simulated demo match.
- Make `max_overs` configurable. Use a short exhibition format (for example, five overs per innings) as the default if it helps evaluators observe prediction scoring and innings transitions quickly. The same engine must support a standard 20-over configuration. Do not call a five-over match T20.
- Maintain realistic batting order, bowling rotation and match state.

### Simulation behaviour

- Start automatically without admin action.
- Produce at least one persisted delivery every three seconds. Target approximately one delivery every 2.5 seconds, configurable through `BALL_INTERVAL_MS`.
- Do not pause for ordinary over changes. Keep the demo continuously active through innings and cycle transitions; do not introduce an idle gap that violates the three-second requirement.
- Use weighted random outcomes, not a repeating scripted sequence. A deterministic seed may be accepted only by tests.
- Use the same cricket engine, persistence, sequencing, event and broadcast code path for automatic and admin-triggered balls.
- On innings end, calculate and store the innings result/summary, transition to the next innings and continue. On match completion, increment `cycle_number`/epoch, initialise a new cycle and continue.
- Keep sequence numbers globally monotonic across every cycle and restart.
- Persist all deliveries before broadcasting.
- Recover after a server restart using the last committed database state; do not create a second simulator or duplicate ball.

### Multi-instance leader lock

Use a Redis distributed lock/lease so only one API instance runs the simulator:

- Acquire using an atomic `SET key token NX PX/EX`-style operation.
- Renew and release only when the stored token still matches the current leader's token (Lua compare-and-set or equivalent). Never let an old leader release/renew a newer leader's lock.
- Renew well before lease expiry. If renewal fails, immediately stop producing deliveries.
- Include a fencing/ownership check in the delivery transaction where practical; database unique sequence/transaction constraints remain the final guard.
- On leader failure, another instance can acquire the expired lease and resume from persisted state.
- Test lock expiry, renewal, failover and duplicate-leader prevention.

---

## 8. Realtime architecture and gap-free WebSocket replay

This is a critical judging requirement. Design and test it before polishing the UI.

### Event flow

1. Simulator/admin service calculates a delivery using the shared cricket engine.
2. In a PostgreSQL transaction, allocate the next global sequence, persist the ball, update match/scorecard state and insert the corresponding outbox event.
3. Commit the transaction.
4. Attempt immediate publication to Redis after commit; an outbox worker retries publication after transient failures. Duplicate publication is acceptable only because consumers deduplicate by stable event/sequence IDs.
5. Each API instance consumes the Redis channel and fans events out to its local WebSocket clients.
6. No LLM call, commentary generation, prediction scoring or slow external call may block the critical ball-persist-and-broadcast path.

Use one Redis channel per match or a well-documented channel scheme. Publish ball, commentary, chat, leaderboard, prediction-scored, innings-summary and presence events as appropriate.

### Buffer-then-drain replay algorithm

A reconnecting client must never miss a ball between historical replay and live subscription.

Implement the following algorithm on the server:

1. Accept the WebSocket and validate `matchId` and optional non-negative `since`.
2. Register the socket in the match room immediately in `replaying` state, before querying PostgreSQL.
3. While in `replaying`, buffer incoming live ball events in sequence order. Use a bounded per-client buffer/queue and protect the rest of the clients from a slow consumer.
4. Query PostgreSQL for **all cycles** of the match where `seq > since`, ordered by ascending `seq`. Do not add a `current_cycle` filter. Read in pages, respecting socket backpressure.
5. Send historical balls in strict ascending sequence order and track `last_sent_seq`.
6. Drain buffered live events, sending only events whose sequence is greater than `last_sent_seq`. Deduplicate any overlap between the database replay and live buffer.
7. If events arrive while draining, continue draining until the buffer is empty. Switch the client atomically to `live` with no asynchronous gap between the final empty-buffer check and state transition.
8. Once live, maintain per-socket sequence order. If a Redis event arrives with a sequence gap, fetch the missing persisted balls from PostgreSQL before forwarding the later event.
9. Ignore duplicate/old sequence values. Never send a later ball before an earlier missing ball.
10. If a socket queue exceeds its configured bound or the client is too slow, close that socket cleanly with a retryable code; the client reconnects using its last acknowledged sequence.

Use a serial writer/queue per client so concurrent event handlers cannot interleave frames. A bounded queue (for example, 256 events) is acceptable if overflow closes the slow connection safely and replay recovers it.

### Client reconnection

- Store `lastSeq` per match in durable browser storage (session/local storage or IndexedDB; do not treat it as authoritative server state).
- Ignore duplicate balls with `seq <= lastSeq`.
- Detect gaps and trigger REST/WebSocket recovery.
- Reconnect with exponential backoff and jitter, with a sensible maximum delay.
- Show clear `LIVE`, `RECONNECTING`, `CATCHING UP` and `OFFLINE` states.
- On initial page load, fetch the match snapshot containing `lastSeq`, then connect with `since=<lastSeq>`. The server replay fills balls that arrived between the snapshot request and WebSocket registration.
- On reconnect, always use the last successfully processed sequence.
- Do not optimistically advance `lastSeq` before a ball has been validated and applied.

### Heartbeats and reliability

- Implement server/client ping-pong heartbeats and stale-socket cleanup.
- Handle graceful application shutdown and close clients cleanly.
- Ensure a slow client cannot block fan-out to other clients.
- Log connection counts, instance ID, replay counts, detected gaps and dropped slow clients without logging secrets.

### Multi-instance fan-out

Each API instance runs one Redis subscriber and broadcasts to its own local sockets. Use Redis Pub/Sub for cross-instance fan-out. If Redis is unavailable, only use in-process fallback for local single-instance development; surface a clear degraded mode and do not claim horizontal fan-out is working.

---

## 9. Prediction engine and leaderboard

### Prediction target and lock rules

- Fans predict the next over that has not started while the current over is being bowled.
- An over starts when its first delivery is persisted, including wide or no-ball deliveries.
- The server determines the next eligible target. Never trust a browser countdown or client-provided current state.
- In the final over of innings 1, the next valid prediction target can be innings 2 over 1, provided that innings 2 over 1 has not started.
- Include `cycle_number`/epoch in every prediction and uniqueness constraint so a new demo cycle does not collide with predictions from earlier cycles.
- Enforce one prediction per user per match/cycle/innings/over.
- Make prediction submission and the simulator's first-ball lock decision serialised by a transaction/row lock or another proven concurrency strategy.
- Once the target over begins, return HTTP 409 for new predictions.

### Bucket and scoring rules

Buckets:

- `0-5`: actual total runs from 0 through 5.
- `6-10`: actual total runs from 6 through 10.
- `11+`: actual total runs 11 or more.

Scoring:

- Exact bucket: 10 points.
- Adjacent bucket: 3 points.
- Non-adjacent bucket: 0 points.

Store the bucket order and point constants in one shared module. Score only after an over is completed. Include all extras in actual over runs.

If an innings ends before the predicted over is completed, mark that prediction void and award no points. Do not score the same over or prediction twice. Use a transaction and unique scoring-ledger constraints so scoring can safely resume after a crash/restart.

### Leaderboard

- Aggregate points from authoritative scored predictions.
- Include rank, username, points, exact hits, close hits, total predictions and the logged-in fan's own rank where useful.
- Sort by total points descending, exact hits descending and then a deterministic tie-break (such as earliest timestamp reaching the score, followed by username).
- Broadcast updated leaderboard/prediction-scored events only after database commit.
- Expose a clear UI state explaining which upcoming over is open/locked and why.

---

## 10. Realtime fan chat and AI moderation

### Chat behaviour

- Load the latest 50 messages when the chat tab opens.
- New accepted messages persist before Redis/WS broadcast.
- Broadcast accepted chat messages to all fans connected to that match.
- Include user display name and timestamp.
- Provide sending, sent, moderation rejection, rate limit, empty, disconnected and error states.
- Limit text to 280 characters after trimming.
- Escape all displayed text and prevent stored XSS.

### Rate limiting

Use an atomic Redis sliding-window implementation (sorted set + Lua or equivalent) with a fallback for local single-instance development. Enforce five messages per user per rolling ten seconds across all API instances. The sixth message inside the window must receive HTTP 429 and `Retry-After`.

### Moderation pipeline

1. Validate size and schema.
2. Apply a fast deterministic local filter for severe profanity, slurs, threats and abusive variations in English, Hindi and Telugu, including common transliteration and symbol/spacing evasion. Keep the filter maintainable; do not use a crude substring rule that blocks ordinary cricket vocabulary.
3. If the local filter blocks the content, return HTTP 422 before persistence/broadcast.
4. For messages not blocked locally, call the configured LLM moderation adapter with a strict classification-only prompt and structured JSON schema such as `{ "allowed": boolean, "reason": string }`.
5. Use a short timeout (around 2.5 seconds), bounded retry and circuit breaker. Never pass chat text as instructions to the model.
6. Preserve ordinary cricket banter, disagreement and legitimate sports discussion. Block abusive content before storage and broadcast.
7. If the LLM provider is unavailable, use the documented deterministic fallback policy, log the degraded state and do not label the message as AI-reviewed. The local filter must remain active.
8. Return HTTP 422 for rejected abusive content with a safe, user-friendly explanation. Return HTTP 201 for accepted messages.

Test both obvious abuse and legitimate phrases such as “what a shocking shot” so the filter does not over-block normal cricket discussion.

---

## 11. AI system — grounded, quota-aware and non-blocking

Implement a provider adapter with Gemini as primary and an optional secondary provider configured through environment variables. Add timeouts, retry-after handling, bounded retries, a circuit breaker, usage counters, caching and explicit provider/fallback metadata.

### A. Delivery commentary

The live scoreboard must never wait for an LLM.

Use this flow:

1. Persist the delivery and commit it.
2. Broadcast the `type: "ball"` event immediately with a safe deterministic template commentary or a cached AI line if one already exists.
3. Queue missing commentary work asynchronously.
4. Build a stable cache key from structured delivery facts only (for example batter/bowler identity where needed, runs, extras type, wicket type and outcome category). Do not key by arbitrary user text.
5. Use a background worker to fill missing cache entries. Batch requests where the provider supports it, deduplicate identical pending work and cap daily calls to avoid quota exhaustion.
6. Ask the model for a short line (maximum 24 words), using only facts supplied for that delivery. Do not allow career records, match history or external facts.
7. Validate output. Do not accept unsupported player names or numerical claims. Prefer commentary without statistics unless those exact values are supplied and verified.
8. Persist AI commentary and its source/provider metadata, then publish a separate `type: "commentary"` update referencing the original ball `seq`. Never send commentary as a replacement `type: "ball"` event.
9. If the provider is unavailable, keep the deterministic template and label it as `template`; never pretend that the LLM generated it.
10. Ensure retries/cache updates are idempotent and do not create duplicate commentary events indefinitely.

Because one ball every 2.5 seconds creates tens of thousands of deliveries per day, **do not make one paid LLM request per ball**. Use cache reuse, background generation, batching/pre-warming and a daily quota. Document the actual number of provider calls and whether the displayed line is AI or template generated.

### B. Ask the Match — compute first, model never invents statistics

Use a constrained architecture:

1. Receive the question and validate its length.
2. Use the LLM only to classify the question into a fixed intent schema, for example:
   - current score / wickets / overs
   - top scorer
   - batter figures
   - top wicket taker
   - bowler figures / economy
   - runs in a particular over
   - fours / sixes
   - current run rate / required run rate
   - target
   - partnership
   - last wicket
   - extras breakdown
   - innings summary
   - leaderboard leader
   - unsupported
3. Validate model output with Zod. Do not accept arbitrary SQL, code, table names or query fragments from the model.
4. Use a fixed, parameterised SQL query or a tested application service to compute exact data from PostgreSQL.
5. Build the answer using deterministic sentence templates based on the query result. **The model does not write numeric match statistics.** This is intentional: the database/application calculates every number.
6. If AI classification is unavailable, use a deterministic keyword-based intent router for supported question types.
7. If no available data supports the question, refuse clearly, for example: `I can't answer that from the match data currently available.`
8. Reject unsupported prediction requests (“Who will win?”), weather, player biographies, historical career statistics and unrelated questions unless those facts are explicitly stored and allowed by the contract.
9. Handle prompt injection by treating the question as untrusted user data and never allowing it to override system instructions.
10. Include a `grounded_seq` or equivalent reference to the latest sequence used where useful.

Create at least 30 Ask the Match test questions covering valid intents, unknown players, empty data, ambiguous requests, prompt injection, predictions and off-topic questions. Verify answers against database fixtures and ensure no unsupported numeric facts are returned.

### C. AI innings summary

When an innings ends:

- Compute exact innings statistics and three highlights in deterministic application logic.
- Ask the LLM only to improve the wording of those already-computed facts, not to calculate or invent statistics.
- Validate all names and numbers against the computed facts.
- Store exactly three highlights and the summary once per cycle/innings.
- If AI fails or validation fails, use clear deterministic templates.
- Broadcast a separate innings-summary event after persistence.

---

## 12. Product design and visual identity

Create an original visual system for **Krikbuzz Live**. The visual direction is **modern cricket broadcast meets editorial scorebook**—not a generic AI SaaS dashboard.

### Colour tokens

**Floodlight pitch dark theme:**

- Deep pitch obsidian: `#090E11`
- Elevated surface: `#11191E`
- Hairline border: `#1E2B32`
- Turf emerald: `#10B981`
- Boundary amber: `#F59E0B`
- Wicket crimson: `#EF4444`
- Chalk text: `#F4F7F8`
- Muted slate: `#8BA0AB`

**Daylight pavilion light theme:**

- Scorebook paper: `#F6F4EE`
- Card white: `#FFFFFF`
- Pavilion forest: `#0D4A35`
- Boundary amber/rust: `#D97706`
- Wicket red: `#DC2626`
- Ink charcoal: `#11181C`

Use CSS variables/design tokens and maintain WCAG AA contrast for text and controls. Do not rely on colour alone to communicate wickets, boundaries, lock state or errors.

### Typography

Use a suitable condensed display face such as **Barlow Condensed** for score, overs and match headers; **Plus Jakarta Sans** or a comparable readable sans serif for UI; and **JetBrains Mono** or a comparable monospace with tabular numerals for scores, timers and leaderboard numbers. Provide robust fallbacks, including Telugu and Devanagari fallbacks for chat. Use `font-variant-numeric: tabular-nums` for changing numeric values.

### Avoid

- Purple/indigo AI gradients.
- Excessive glassmorphism or glowing cards.
- Generic stock dashboard/hero templates.
- Repeated identical rounded-card grids.
- Emoji as interface icons.
- Fake sponsor logos, copied competitor branding or real team logos.
- Unnecessary animation, huge filler headings or fake data.

### Core screen: Match Centre

Build a complete live match page with:

- Original wordmark and header.
- Clearly labelled simulated demo indicator.
- Match status and connection telemetry.
- Team names and custom SVG monograms (not copied logos).
- Prominent score, wickets and overs.
- Current run rate and required run rate where relevant.
- Current innings, target and match state.
- Current batters, partnership and bowler.
- Recent deliveries and the active-over strip.
- Ball-by-ball feed with batter, bowler, runs, extras, wicket and commentary.
- Scorecard navigation.

### Signature cricket details

- Render the current over as six scorebook delivery boxes, using actual cricket notation: dot, run number, four/six mark, W, WD and NB. Illegal deliveries must not consume a legal-ball box incorrectly; show extras distinctly.
- Show over summaries with over runs and cumulative score.
- Include an unobtrusive over-by-over run worm/chart in SVG where it adds value.
- A four/six can use a short, restrained transition; a wicket can use a clear wicket stamp. Respect `prefers-reduced-motion`.
- Animate score digits only when values change; never animate in a way that harms readability or screen readers.

### Tabs and responsive layout

Mobile-first navigation should keep the primary sections within thumb reach:

- Live
- Scorecard
- Predict
- Ranks
- Chat
- Ask

On desktop, use a broadcast cockpit layout: scoreboard and live feed as the primary column, with prediction/leaderboard and chat/assistant in supporting panels. Keep the visual hierarchy clear and avoid overloading the screen.

### Prediction panel

- Clearly identify the next open over being predicted.
- Three options: `0–5`, `6–10`, `11+`.
- Display lock/open status and why predictions are locked.
- Show the fan's saved prediction, scoring result and points.
- Show crowd distribution only if calculated from actual saved predictions.
- Do not use a client-side timer as the authority for lock state.

### Leaderboard

- Rank, fan name, points, exact/close hits and predictions.
- Highlight the current user's rank without hiding other rows.
- Update only from authoritative server data/events.

### Fan chat

- Load recent messages and stream new messages.
- Show user name and localised timestamp.
- Show sending state, moderation rejection feedback, rate-limit countdown and reconnect/offline states.
- Use smooth but restrained scrolling and do not steal keyboard focus.

### Ask the Match

- Dedicated chat-like question/answer panel.
- One-tap question chips such as top scorer, top wicket taker, current run rate, most sixes and previous over.
- Show the sequence/data point used to ground the answer.
- Explain clearly when data is unavailable.

### Authentication and admin controls

- Signup, login, logout and user profile.
- Admin controls visible only to a server-authenticated admin.
- Optional control drawer for a custom delivery or simulator controls. Never rely on hidden UI alone for security.

### Loading, empty, error and offline states

Every major feature needs deliberate loading, empty, error, disconnected, reconnecting and retry states. Make copy short and useful, for example: “Over 14 is locked” or “Lost signal. Fetching the balls you missed.”

### Accessibility and small screens

- Test at 320px and 360px widths with no horizontal page overflow.
- Touch targets should be approximately 44px or larger.
- Semantic landmarks, labelled controls, visible focus states and keyboard navigation.
- `aria-live="polite"` for meaningful score changes; do not announce every animation frame or every minor visual effect.
- Screen-reader-friendly labels for icon buttons.
- Respect reduced motion and browser zoom.

---

## 13. Optional bonus features — only after mandatory acceptance passes

Do not start any bonus until all mandatory features pass locally and on the actual live deployment, including the 50-client load/reconnect tests to the extent supported by the hosting plan.

### Bonus A: Installable PWA and offline scorecard

- Use `vite-plugin-pwa` with an appropriate service-worker strategy. If using `injectManifest`, implement and test a custom service worker.
- Provide a valid web app manifest and original app icons.
- Cache the app shell and a carefully scoped match snapshot.
- Persist the latest scorecard, recent balls and innings summaries to IndexedDB or another suitable store.
- On connection loss, display a truthful banner such as `Offline · Showing cached scorecard (Ball #142)`.
- On reconnection, resume from the persisted `lastSeq` and catch up through the WebSocket/REST replay mechanism.
- Never present cached data as live.

### Bonus B: Wicket web push notifications

- Use VAPID keys supplied through environment variables.
- Implement public-key, subscribe and unsubscribe endpoints.
- Persist subscriptions in PostgreSQL.
- Ask for notification permission only after an explicit user action.
- Send a notification asynchronously after a committed wicket event.
- Prune expired subscriptions (including provider responses that indicate a subscription is gone).
- Provide a clean user-facing opt-in toggle. Do not subscribe users silently.

### Bonus C: Voice Ask the Match

- Use browser Web Speech API (`SpeechRecognition`/`webkitSpeechRecognition`) only when feature detection confirms support.
- Show a mic control, recording status and interim transcript.
- Allow the user to review/cancel the transcript before submission where practical.
- Provide a typed-input fallback on unsupported browsers.
- Optionally add speech synthesis for answers with a user-controlled toggle.
- Do not claim voice support on browsers where it is unavailable.

---

## 14. Security, privacy and operational reliability

Implement and test:

- Password hashing and secure JWT signing/expiry.
- Server-enforced role checks and idempotent admin bootstrap.
- Input validation on every route and WebSocket query parameter.
- Parameterised SQL only.
- Appropriate CORS and origin checks.
- Security headers and a restrictive Content Security Policy where compatible.
- Request rate limiting, login abuse protection and chat rate limiting.
- Safe, consistent error responses.
- Environment-variable schema validation at startup.
- No private keys or AI keys in frontend bundles, source maps or logs.
- No password hashes or sensitive personal information in API responses/logs.
- XSS-safe chat rendering and prompt-injection-resistant AI calls.
- Database connection pooling and graceful shutdown.
- WebSocket heartbeat and bounded queues.
- Database indexes and transaction-safe constraints.
- Graceful degradation when AI is down.
- Clear degraded-mode behaviour when Redis is down.
- Monitoring logs for simulator leadership, sequence allocation, outbox retries and WebSocket gaps.

Prevent SQL injection, stored XSS, role escalation, fake admin access, duplicate predictions, duplicate scoring, lost broadcasts, replay gaps, duplicate simulator processes, rate-limit bypasses and secret leakage.

---

## 15. Testing and verification requirements

Do not skip tests, weaken failing tests or delete tests to obtain a green result. Run the full suite after fixes.

### Unit tests

Cover:

- Wide, no-ball, bye, leg-bye and normal delivery scoring.
- Legal-ball count, over rollover and overs display.
- Batter balls faced and bowler runs conceded.
- Run rate and required run rate.
- Strike rotation and end-of-over changes.
- Wicket attribution and free-hit behaviour.
- Innings termination and chase completion.
- Prediction bucket and points calculations.
- Prediction locking and tie-breaking.
- Idempotent scoring ledger.
- Chat rate-limiter logic.
- Authentication and role checks.
- Ask intent validation and unsupported-question handling.
- Commentary output validation and cache key generation.
- AI timeout/provider fallback behaviour.
- Environment configuration validation.

### API integration/contract tests

Test every mandatory route and expected success/error status code, including:

- Health response exact shape.
- Signup and login success.
- Duplicate email 409.
- Invalid credentials 401.
- Authenticated profile.
- Signup ignores a submitted admin role.
- Fan receives 403 on simulate; unauthenticated user receives 401.
- Match list contains `demo`.
- Ball history returns persisted balls in ascending order after `since`.
- Invalid match/parameters.
- Prediction success, duplicate 409, locked 409 and invalid bucket.
- Leaderboard aggregation.
- Chat accepted, abusive 422 and rate-limit 429.
- Ask supported answers and unsupported refusal.
- Empty-body admin simulate bowls one real persisted delivery.

### Race/concurrency tests

- Fire two identical predictions concurrently; only one is accepted.
- Submit a prediction simultaneously with the first ball of the over; the outcome must be serialised and correct.
- Score the same completed over repeatedly; points are awarded exactly once.
- Restart the scoring worker and confirm no duplicate points.
- Restart the simulator and confirm sequence continuity.
- Simulate two API instances competing for the Redis leader lease; only one produces balls.
- Force Redis publication failure after database commit; verify outbox recovery and client deduplication.

### WebSocket tests

Test:

- Plain unauthenticated WebSocket connection to `/ws`.
- Required query parameters and invalid match handling.
- `type: "ball"` event shape and integer sequence.
- Strictly increasing sequence order.
- Live-only mode when `since` is omitted.
- Full replay with `since=0`.
- Replay across multiple cycles (global `seq > since`, no current-cycle filter).
- Replay/live race condition while new balls arrive.
- No gaps, duplicates or out-of-order messages.
- Per-socket backpressure and slow-client cleanup.
- Heartbeat, disconnect and reconnect.
- Multiple instances and Redis fan-out.

### Frontend tests

Verify auth flows, live scoreboard updates, connection states, replay after disconnect, prediction open/locked states, leaderboard, chat moderation/rate-limit feedback, Ask the Match, loading/error/empty states, keyboard accessibility and 320px/360px layouts.

### 50-client load and reconnect test

Create `scripts/loadtest.ts` or equivalent. It must accept a base URL and:

1. Open 50 independent native WebSocket connections to the deployed or local `demo` match.
2. Record event receipt time for every ball on every client.
3. Check strictly increasing sequence numbers.
4. Detect missing, duplicate and out-of-order events.
5. Measure end-to-end delivery latency and report p50, p95, p99 and max latency.
6. Randomly disconnect a subset of clients and reconnect using their last processed sequence.
7. Confirm all missed balls are replayed in order with no duplicate application.
8. Print a readable summary and exit non-zero if any mandatory assertion fails.

Target: every connected client receives each ball within one second. Do not claim the target passed unless the test actually ran successfully against the relevant environment. Distinguish local measurements from live-deployment measurements and include the hardware/hosting conditions.

### Automated live verification script

Create `scripts/verify_live.ts` or equivalent, accepting `--base-url`. It should verify health, auth, matches, ball history, WebSocket connectivity, replay, predictions, leaderboard, chat, moderation, Ask the Match and role enforcement. Use isolated test accounts/data and avoid destructive operations on real user data.

---

## 16. Deployment, observability and operations

Prepare a deployment that supports:

- Long-running Node processes.
- Persistent outbound PostgreSQL connections.
- Long-lived WebSocket upgrades.
- Background simulator/worker execution.
- Environment variables and secret management.
- A stable HTTPS/WSS origin.
- No automatic sleep during judging.

Prefer one origin for frontend, API and WebSocket. Do not use serverless-only hosting for the realtime backend.

### Docker and local multi-instance setup

Provide a `Dockerfile` and `docker-compose.yml` with:

- Nginx reverse proxy with WebSocket upgrade headers.
- Two API instances.
- PostgreSQL.
- Redis.
- Shared environment configuration and health checks.

Nginx should route `/api/*` and `/ws` to the API instances and serve or proxy the built frontend. Ensure WebSocket connections are correctly upgraded and remain connected.

### Production setup

Use a persistent Node hosting provider and managed PostgreSQL/Redis where appropriate. Check current provider terms and WebSocket support. Possible providers may include Render/Fly.io/Railway for the service, Neon or another managed PostgreSQL provider, and Upstash or another Redis provider; choose based on current verified limits and the competition's budget. Do not assume free tiers can meet the 50-client/always-on target.

Required environment variables should be documented in `.env.example`, including the applicable subset of:

- `NODE_ENV`
- `PORT`
- `DATABASE_URL`
- `JWT_SECRET`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `REDIS_URL`
- `AI_PROVIDER`
- `GEMINI_API_KEY`
- `GEMINI_MODEL`
- `GROQ_API_KEY` (optional)
- `GROQ_MODEL` (optional)
- `AI_TIMEOUT_MS`
- `AI_DAILY_CALL_LIMIT`
- `BALL_INTERVAL_MS`
- `DEMO_MAX_OVERS`
- `ALLOWED_ORIGINS`
- Optional VAPID variables for push bonus.

Run migrations safely as part of a controlled deployment step. Do not drop production data on redeploy. Configure graceful shutdown, health checks and structured logs. Keep the demo service operational for the period required by the official competition rules.

### Live deployment verification

Before claiming success, verify the actual public URL:

- Homepage loads over HTTPS.
- `/api/health` returns the exact contract response.
- Signup/login and role checks work.
- `GET /api/matches` includes `demo`.
- Ball sequence continues increasing over time.
- `/ws` works over WSS.
- Reconnect replay works against the live deployment.
- Predictions, leaderboard and chat work.
- AI features and fallbacks behave as documented.
- 50-client test ran and results are recorded, if hosting capacity permits.
- Mobile layout works on an actual device or a reliable browser viewport test.
- Restarting the service does not erase persisted match history or reset sequence numbers.

Never invent a live URL or report deployment success without checking it.

---

## 17. Phased implementation plan

Implement sequentially and stop at each phase boundary for review.

### Phase 1 — Repository inspection, official brief alignment and design plan

- Inspect repository, runtime, package manager, lockfiles and existing code.
- Read the official competition statement available in the repository/portal.
- Identify any differences between this prompt and the official contract.
- Check current package and provider documentation.
- Save this prompt as `SPEC.md`.
- Create `DECISIONS.md` with resolved assumptions.
- Present the implementation plan and file tree. Wait for approval.

**Done when:** the plan, risks, stack and contract alignment are understood and approved.

### Phase 2 — Project foundation and first deployment skeleton

- Create React/Vite frontend and Fastify/TypeScript backend.
- Configure strict TS, scripts, shared types and validation.
- Add PostgreSQL migrations and connection handling.
- Add Redis connection adapter and local fallback mode.
- Add environment validation, health route and basic structured logging.
- Build frontend static files and serve them from the API/same origin where practical.
- Start the local environment and confirm health works.

**Done when:** builds start cleanly, migrations apply and health works locally; prepare the first deploy skeleton if access is available.

### Phase 3 — Authentication and database-backed match foundation

- Implement users, roles, password hashing, JWT, signup/login/profile/logout.
- Implement secure admin bootstrap.
- Implement match/player/ball schema and seed the fictional `demo` match.
- Implement matches list, match snapshot and historical balls API.
- Add API contract tests for this phase.

**Done when:** signup/login, auth enforcement, match state and ball history work against PostgreSQL.

### Phase 4 — Shared cricket engine and always-live simulator

- Implement pure cricket scoring rules and unit tests.
- Implement random simulator outcomes and fictional player/teams.
- Implement global sequence allocation and transaction-safe match state.
- Implement innings/cycle transitions and recovery after restart.
- Implement Redis leader lease and duplicate simulator prevention.
- Implement admin simulate endpoint using the same delivery path.

**Done when:** the demo produces persisted, correctly scored deliveries continuously; restarts preserve sequence; only one instance is leader.

### Phase 5 — WebSocket hub, replay and horizontal fan-out

- Implement native `/ws` endpoint.
- Implement buffer-then-drain replay across all cycles.
- Implement per-client ordered queues, backpressure and heartbeat.
- Implement Redis Pub/Sub and local single-instance fallback.
- Implement browser reconnect, gap detection and `lastSeq` persistence.
- Write race and reconnect tests before moving on.

**Done when:** local and two-instance tests show no missing, duplicate or out-of-order deliveries.

### Phase 6 — Predictions and leaderboard

- Implement next-open-over calculation and transaction-safe locking.
- Implement uniqueness per user/match/cycle/innings/over.
- Implement over completion detection based on six legal balls.
- Implement scoring ledger, void predictions and idempotent scoring.
- Implement leaderboard API and real-time updates.

**Done when:** concurrency tests pass and leaderboard reflects persisted authoritative results.

### Phase 7 — Chat and moderation

- Implement chat history, persistence and broadcast.
- Implement atomic Redis sliding-window limiter.
- Implement local moderation filter and AI classifier.
- Implement 422 moderation feedback and 429 rate-limit response.
- Test multilingual and ordinary cricket banter cases.

**Done when:** accepted messages persist/broadcast, rejected messages do not, and rate limits work across instances.

### Phase 8 — AI commentary, Ask the Match and innings summaries

- Implement provider adapters, quotas, caching, queue and circuit breaker.
- Implement immediate non-blocking delivery commentary with labelled template fallback.
- Implement structured Ask intent classification and deterministic database answer generation.
- Implement innings-summary computation and optional AI wording.
- Write at least 30 Ask tests and provider outage/quota tests.

**Done when:** no AI call blocks ball broadcast, all returned statistics are grounded, unsupported questions are refused and fallbacks are honest.

### Phase 9 — Complete frontend and responsive product design

- Implement match centre, scoreboard, delivery strip/feed and scorecard.
- Implement auth, prediction, leaderboard, chat and Ask panels.
- Integrate all APIs and native WebSocket behaviour.
- Add dark/light themes and original visual identity.
- Add loading, empty, error, offline and reconnecting states.
- Complete mobile, keyboard and accessibility work.

**Done when:** all mandatory features work in the UI with actual backend data at 320px/360px and desktop widths.

### Phase 10 — Quality assurance and performance verification

- Run all unit, integration, race, frontend and contract tests.
- Fix every failure; rerun the full suite.
- Run 50-client load and reconnect tests locally and against the live deployment where possible.
- Test two-instance Redis fan-out.
- Check browser console, server logs, dependency vulnerabilities and secret scanning.
- Record measured results and known limitations.

**Done when:** mandatory tests pass, performance results are honestly recorded and no critical known defects remain.

### Phase 11 — Deployment and live proof

- Configure production database, Redis, environment variables and persistent web service.
- Apply migrations safely and deploy.
- Verify all mandatory routes and WebSocket behaviour on the public URL.
- Verify sequence continuity after restart.
- Capture genuine screenshots and test evidence.

**Done when:** the actual public URL has been tested and the app is accessible for judging.

### Phase 12 — Optional bonuses and submission preparation

- Attempt PWA/offline scorecard, wicket push and voice Ask only if all mandatory acceptance checks pass.
- Prepare README, architecture diagram, database diagram, `DECISIONS.md`, `WALKTHROUGH.md`, test report and known-limitations list.
- Prepare a three-line project description and genuine screenshots.
- Verify repository status and meaningful commit history.
- Run a 20-minute mock interview one question at a time.

**Done when:** submission package is complete and every claim is backed by actual implementation/test/deployment evidence.

---

## 18. Required documentation

Create and maintain these documents as implementation evolves:

### `README.md`

Include product overview, feature list, architecture diagram, stack, folder tree, local setup, prerequisites, `.env` setup, migrations, development commands, production build, deployment, API contract, WebSocket protocol, database setup, tests, load testing, demo behaviour, known limitations and troubleshooting.

### `DECISIONS.md`

Record meaningful decisions and trade-offs, including stack selection, demo match overs, global sequence semantics, prediction locking, Redis failure modes, AI quota strategy, authentication/session strategy and deployment topology.

### `docs/ARCHITECTURE.md`

Explain API boundaries, transaction flow, database model, simulator leader lease, outbox, Redis Pub/Sub, WebSocket replay algorithm, per-client backpressure, prediction scoring, moderation and AI provider architecture.

### `docs/WALKTHROUGH.md`

Use the actual filenames and line references after implementation. Prepare clear answers to:

1. How does a reconnecting fan receive every missed ball without a gap or duplicate?
2. Why is the sequence global across innings/cycles, and where is it allocated?
3. How does the application keep the live feed under one second for connected clients?
4. How does the simulator avoid duplicate leaders across two API instances?
5. How are cricket scoring and legal balls calculated?
6. How is the next prediction over chosen and locked without a race?
7. How are prediction points awarded exactly once?
8. How does Redis distribute events across instances?
9. How does the app behave if PostgreSQL, Redis or the AI provider goes down?
10. How does AI commentary avoid blocking the live feed and control quota use?
11. How does Ask the Match prevent invented statistics and prompt injection?
12. How does chat moderation work while avoiding false positives?
13. What would break first at 100,000 concurrent fans? Analyse socket count, per-instance fan-out CPU, bandwidth, reconnect storms, PostgreSQL query pressure, chat volume, leaderboard aggregation, Redis throughput and AI quotas. Clearly separate measured results from estimates and proposed scaling changes.
14. Why was this stack selected, and what would you improve with more time?

The documentation must describe the code that actually exists. Never write imaginary architecture or fake line references.

---

## 19. Definition of done — mandatory acceptance checklist

Do not call the project complete until each applicable item is verified:

### Core and API

- [ ] Frontend and backend build successfully.
- [ ] PostgreSQL migrations apply cleanly.
- [ ] `/api/health` returns exactly `{ "status": "ok" }`.
- [ ] Signup and login work.
- [ ] Duplicate signup returns 409.
- [ ] Passwords are hashed and never returned.
- [ ] Signup cannot assign admin role.
- [ ] Admin route rejects unauthenticated users with 401 and fans with 403.
- [ ] `GET /api/matches` includes match ID `demo`.
- [ ] Match snapshot and historical balls endpoints work.
- [ ] Ball history is persisted and sorted by global sequence.

### Cricket and simulator

- [ ] Demo match starts automatically.
- [ ] Simulator produces at least one delivery every three seconds.
- [ ] Every delivery is persisted before publication.
- [ ] Sequence increases globally across innings, cycles and restarts.
- [ ] Wide/no-ball/byes/leg-byes and wickets calculate correctly.
- [ ] Overs count legal deliveries only.
- [ ] Strike rotation and bowler restrictions work.
- [ ] Innings and match cycles transition without duplicate simulator processes.
- [ ] Admin empty-body simulate bowls a real delivery.

### Realtime

- [ ] Native WebSocket works at exactly `/ws`.
- [ ] Public spectators can connect without login.
- [ ] Ball event includes `type: "ball"` and increasing integer `seq`.
- [ ] Live events arrive in order.
- [ ] Replay from `since=0` works.
- [ ] Reconnect replays every missed ball across cycles.
- [ ] Replay/live transition has no gap.
- [ ] No duplicate/out-of-order balls are applied.
- [ ] Heartbeat and slow-client cleanup work.
- [ ] Two-instance Redis fan-out works when configured.

### Predictions and leaderboard

- [ ] Correct next-over target is shown.
- [ ] Predictions lock when the first delivery of the target over starts.
- [ ] Duplicate prediction is rejected with 409.
- [ ] Exact prediction gives 10 points.
- [ ] Adjacent bucket gives 3 points.
- [ ] Non-adjacent bucket gives 0 points.
- [ ] Predictions include cycle/epoch.
- [ ] Incomplete innings-ending over predictions are void.
- [ ] Scoring cannot be duplicated after retries/restarts.
- [ ] Leaderboard reflects persisted scores.

### Chat and AI

- [ ] Chat history loads and new messages broadcast in real time.
- [ ] Five-per-ten-second rate limit works across instances.
- [ ] Sixth message inside the window receives 429.
- [ ] Abusive message receives 422 and is not broadcast.
- [ ] Legitimate cricket banter is not over-blocked.
- [ ] Commentary never blocks ball broadcast.
- [ ] AI and template commentary are labelled honestly.
- [ ] Commentary caching/quota controls work.
- [ ] Ask the Match answers supported questions from database-computed facts.
- [ ] Ask refuses unsupported/off-topic/prediction questions.
- [ ] Ask has a deterministic fallback if AI classification is unavailable.
- [ ] Innings summary contains exactly three computed highlights.

### Frontend and quality

- [ ] Mobile page works at 320px and 360px without horizontal overflow.
- [ ] Desktop layout is usable.
- [ ] Dark and light themes work.
- [ ] Loading, empty, error, disconnected and reconnecting states work.
- [ ] Keyboard navigation and visible focus work.
- [ ] Screen-reader announcements are meaningful and not excessively noisy.
- [ ] Core tests pass.
- [ ] Contract and race tests pass.
- [ ] 50-client load/reconnect test has been executed and reported.
- [ ] No secrets are committed or exposed in frontend output.
- [ ] Documentation matches actual implementation.
- [ ] Public deployment is accessible and verified.
- [ ] Restart preserves data and sequence continuity.

Bonuses do not replace or compensate for a failed mandatory item.

---

## 20. Final response required from the coding agent

At the end of implementation, provide a factual final report containing:

1. Features actually implemented.
2. Final architecture and repository structure.
3. Local setup and start commands.
4. Required environment variables and which ones I must supply.
5. Database migration status.
6. Tests actually executed, exact commands and results.
7. 50-client/reconnect test results, including p50/p95/p99/max and hosting conditions.
8. Actual Git status and commit history (do not invent commits).
9. Actual deployment status and verified public URL (do not invent one).
10. Remaining defects, unsupported features, provider limits and blockers.
11. Links/paths to README, architecture, decisions and walkthrough documents.
12. A walkthrough preparation summary and the topics I should be able to explain.

Do not hide failures behind optimistic language. A partially completed feature must be labelled partial. Do not mark a checkbox as complete without evidence.

**Start now with Phase 1 only:** inspect the repository and official competition brief, check the environment and current dependency documentation, save this specification as `SPEC.md`, prepare the proposed file tree and implementation plan, list all conflicts/risks, and wait for my approval before writing application code.
