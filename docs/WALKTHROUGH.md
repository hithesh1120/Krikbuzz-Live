# Technical Walkthrough Guide — Krikbuzz Live

Grounded in the actual repository code and verified test outputs.

1. **How does a reconnecting fan receive every missed ball without a gap or duplicate?**
   - Client stores the last validated `seq` in `localStorage` (`web/src/lib/wsClient.ts`) and reconnects to `/ws?matchId=demo&since=<lastSeq>` (`web/src/hooks/useMatchSocket.ts`).
   - Server (`server/src/realtime/wsHub.ts`) registers the socket in `replaying` mode **before** querying PostgreSQL, buffers live Redis events in `pendingBalls`, pages DB history strictly ascending by `seq`, drains buffered events `> lastSentSeq` (gap-filling from Postgres if needed), and transitions to `live` synchronously with zero `await` between the final empty-buffer check and `session.mode = 'live'`.

2. **Why is `seq` global across innings/cycles, and where is it allocated?**
   - Allocated in `server/src/simulator/deliveryService.ts` inside a PostgreSQL transaction locking `matches` with `FOR UPDATE` (`next_seq = next_seq + 1`). Global monotonicity lets `GET /api/matches/:id/balls?since=` and `/ws?since=` replay cleanly across cycle rollovers without ever filtering by `current_cycle` (`server/src/matches/repository.ts`, `getBallsSince`).

3. **How does the app keep live updates under 1 second?**
   - Ball scoring, DB commit, and Redis publish happen on the critical path with zero LLM/scoring calls blocking it (`deliveryService.ts`). Measured locally across 50 native WS clients (`scripts/loadtest.ts`): fan-out spread `p99=4ms`, E2E `p99=157ms`, `max=157ms`.

4. **How does the simulator avoid duplicate leaders across two API instances?**
   - `server/src/simulator/leaderLock.ts` acquires `krikbuzz:sim:leader:demo` via `SET key token NX PX 10000` and renews/releases using Lua scripts checking `GET key == token`. Verified in `server/tests/phase4.integration.test.ts` (mutual exclusion, stale-token release protection, and TTL failover).

5. **How are cricket scoring and legal balls calculated?**
   - Single pure module in `shared/src/cricket/engine.ts` (`applyDelivery`) and `shared/src/cricket/format.ts`. Wides/no-balls never advance `legalBalls`; byes/leg-byes count as legal balls without charging batter or bowler; overs display `floor(b/6).b%6` (never `2.6`); run outs don't credit the bowler; free hits stay active through wides/no-balls and restrict dismissals to `run_out`.

6. **How is the next prediction over chosen and locked without a race?**
   - `computePredictionTarget` (`server/src/matches/repository.ts`) computes the target strictly on the server (opening innings 2 over 1 during the final over of innings 1). Both `submitPrediction` (`server/src/predictions/service.ts`) and `bowlDelivery` acquire `SELECT ... FROM matches WHERE id = $1 FOR UPDATE`. Any delivery (even a wide) locks that over (`409`).

7. **How are prediction points awarded exactly once?**
   - `scoreCompletedOver` (`server/src/predictions/service.ts`) inserts into `prediction_scores` (`UNIQUE(prediction_id)`) using `ON CONFLICT (prediction_id) DO NOTHING RETURNING id` before updating `predictions.status = 'scored'`. Verified in `server/tests/phase6.predictions.test.ts` by calling it twice.

8. **How does Redis distribute events across instances?**
   - `server/src/realtime/redis.ts` opens separate `pub` and `sub` `ioredis` connections. Each instance subscribes once per active match room (`krikbuzz:match:<id>`) and fans events out to local sockets. Verified across two separate Fastify/WsHub instances (`server/tests/phase5.ws.test.ts`).

9. **What happens if PostgreSQL, Redis, or the AI provider goes down?**
   - **AI down/unset:** Live scores continue immediately; commentary stays `template`, moderation uses local filter with `source: 'fallback'`, Ask uses deterministic keyword intent routing, innings summaries stay `template`.
   - **Redis down transiently:** Outbox worker (`server/src/realtime/outboxWorker.ts`) retains committed events in `outbox_events` and retries publication when Redis recovers. Local single-instance dev falls back explicitly to an in-process bus (`isDegraded: true`).
   - **PostgreSQL down:** API refuses writes/state changes cleanly (`503`/error JSON) rather than serving fake in-memory state.

10. **How does AI commentary avoid blocking the live feed and control quota use?**
    - `createCommentaryWorker` (`server/src/ai/commentary.ts`) runs asynchronously via `onBallCommitted`, caches by structured delivery signature (`LEGAL|r4|e0|w0|fh0`), deduplicates in-flight signatures, enforces daily call limit (`AI_DAILY_CALL_LIMIT`), and publishes a separate `type: 'commentary'` event referencing `seq`.

11. **How does Ask the Match prevent invented statistics and prompt injection?**
    - `server/src/ai/ask.ts` filters injection/off-topic patterns before calling AI, uses the LLM only to classify into a fixed Zod schema (15 intents), computes all numbers via parameterised SQL/match state, and formats answers from deterministic templates. Verified across 32 questions in `server/tests/phase8.ai.test.ts`.

12. **How does chat moderation avoid false positives?**
    - `server/src/chat/localFilter.ts` normalizes zero-width characters, leetspeak, and single-letter spacing evasion, then checks **token-bounded** EN/HI/TE words so phrases like `"What a shocking shot!"` and `"Killer yorker!"` pass cleanly while `"f*u*c*k this"` returns `422` without persistence or broadcast.

13. **What would break first at 100,000 concurrent fans?**
    - *Estimate (not measured at 100k):* First bottleneck would be single-process **WebSocket memory/file-descriptor limits & outbound fan-out CPU** (`JSON.stringify` repeated per socket; ~100k sockets need horizontal API fleet behind load balancers + pre-serialized frame buffers). Next would be **reconnect storms** hitting PostgreSQL replay queries after a deploy/outage (mitigate with jittered backoff, Redis ring buffer for recent balls, read replicas, and CDN caching of initial snapshots). Chat write volume and leaderboard aggregation would benefit from materialized/Redis-cached leaderboards and partitioned `balls`/`chat_messages`. AI quotas are already shielded via signature caching, daily caps, and deterministic fallbacks.

14. **Why this stack, and what would you improve with more time?**
    - Strict TypeScript across `shared/`, `server/`, and `web/` shares exact types and the cricket engine with zero duplication. Fastify + `ws` gives low overhead and direct HTTP upgrade control; plain SQL migrations (`001_init.sql`) keep concurrency (`FOR UPDATE`, `SKIP LOCKED`, `ON CONFLICT`) crystal clear. With more time: add Playwright browser E2E tests, cloud HTTPS/WSS deployment, live Gemini key benchmarking, Redis ring-buffer replay cache, and optional PWA/Web Push/Voice bonuses.
