import { WebSocket } from 'ws';

interface Args {
  baseUrl: string;
  clients: number;
  durationMs: number;
  disconnectCount: number;
}

function parseArgs(): Args {
  const args = process.argv.slice(2);
  const getFlag = (name: string, fallback: string) => {
    const idx = args.indexOf(name);
    if (idx !== -1 && args[idx + 1]) return args[idx + 1]!;
    return fallback;
  };
  return {
    baseUrl: getFlag('--base-url', 'http://127.0.0.1:3000').replace(/\/$/, ''),
    clients: Number(getFlag('--clients', '50')),
    durationMs: Number(getFlag('--duration-ms', '14000')),
    disconnectCount: Number(getFlag('--disconnect-count', '10')),
  };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx]!;
}

interface ClientState {
  id: number;
  ws: WebSocket | null;
  seqs: number[];
  seen: Set<number>;
  lastSeq: number;
  duplicates: number;
  outOfOrder: number;
  gaps: number;
  disconnectedOnce: boolean;
  reconnected: boolean;
  connectPromise?: Promise<void>;
}

interface BallEventPayload {
  type: string;
  seq?: number;
  ball?: { createdAt?: string };
}

async function main(): Promise<void> {
  const cfg = parseArgs();
  const wsBase = cfg.baseUrl.replace(/^http/, 'ws');

  console.log(`=== Krikbuzz Live Load Test ===`);
  console.log(`Target: ${cfg.baseUrl} | Clients: ${cfg.clients} | Duration: ${cfg.durationMs}ms | Reconnect churn: ${cfg.disconnectCount}`);

  const snapRes = await fetch(`${cfg.baseUrl}/api/matches/demo`);
  if (!snapRes.ok) {
    throw new Error(`Failed to fetch /api/matches/demo: HTTP ${snapRes.status}`);
  }
  const snap = (await snapRes.json()) as { lastSeq: number };
  const startSeq = snap.lastSeq;
  console.log(`Snapshot lastSeq=${startSeq}`);

  const firstArrivalBySeq = new Map<number, number>();
  const spreadLatenciesMs: number[] = [];
  const e2eLatenciesMs: number[] = [];
  const clients: ClientState[] = [];

  const attachSocket = (state: ClientState, since: number): Promise<void> => {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${wsBase}/ws?matchId=demo&since=${since}`);
      state.ws = ws;
      const timer = setTimeout(() => {
        ws.terminate();
        reject(new Error(`Client ${state.id} open timeout`));
      }, 10_000);

      ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      ws.on('message', (raw) => {
        const now = Date.now();
        let msg: BallEventPayload;
        try {
          msg = JSON.parse(raw.toString()) as BallEventPayload;
        } catch {
          return;
        }
        if (msg.type !== 'ball' || typeof msg.seq !== 'number') return;

        const seq = msg.seq;
        if (state.seen.has(seq)) {
          state.duplicates += 1;
          return;
        }
        if (state.seqs.length > 0 && seq < state.lastSeq) {
          state.outOfOrder += 1;
        }
        if (state.lastSeq > startSeq && seq > state.lastSeq + 1) {
          state.gaps += 1;
        }

        state.seen.add(seq);
        state.seqs.push(seq);
        if (seq > state.lastSeq) state.lastSeq = seq;

        if (!state.reconnected && seq > startSeq) {
          const firstTs = firstArrivalBySeq.get(seq);
          if (firstTs === undefined) {
            firstArrivalBySeq.set(seq, now);
            spreadLatenciesMs.push(0);
          } else {
            spreadLatenciesMs.push(Math.max(0, now - firstTs));
          }
          if (msg.ball?.createdAt) {
            const createdMs = Date.parse(msg.ball.createdAt);
            if (Number.isFinite(createdMs)) {
              e2eLatenciesMs.push(Math.max(0, now - createdMs));
            }
          }
        }
      });
    });
  };

  for (let i = 0; i < cfg.clients; i++) {
    const state: ClientState = {
      id: i,
      ws: null,
      seqs: [],
      seen: new Set(),
      lastSeq: startSeq,
      duplicates: 0,
      outOfOrder: 0,
      gaps: 0,
      disconnectedOnce: false,
      reconnected: false,
    };
    clients.push(state);
    state.connectPromise = attachSocket(state, startSeq);
  }

  await Promise.all(clients.map((c) => c.connectPromise));
  console.log(`All ${cfg.clients} WebSocket clients connected.`);

  // Wait first half of test, then randomly disconnect a subset and reconnect after ~5.5s (2+ balls)
  await new Promise((r) => setTimeout(r, Math.floor(cfg.durationMs * 0.35)));

  const victims = clients.slice(0, Math.min(cfg.disconnectCount, cfg.clients));
  for (const v of victims) {
    v.disconnectedOnce = true;
    v.ws?.close();
    v.ws = null;
  }
  console.log(`Disconnected ${victims.length} clients for reconnect replay check...`);

  await new Promise((r) => setTimeout(r, Math.floor(cfg.durationMs * 0.4)));

  await Promise.all(
    victims.map((v) => {
      v.reconnected = true;
      return attachSocket(v, v.lastSeq);
    }),
  );
  console.log(`Reconnected ${victims.length} clients with their last processed seq.`);

  // Allow replay & live tail to settle
  await new Promise((r) => setTimeout(r, Math.floor(cfg.durationMs * 0.25)));

  const endSnapRes = await fetch(`${cfg.baseUrl}/api/matches/demo`);
  const endSnap = (await endSnapRes.json()) as { lastSeq: number };
  const expectedFinalSeq = endSnap.lastSeq;
  console.log(`End snapshot lastSeq=${expectedFinalSeq} (new balls bowled: ${expectedFinalSeq - startSeq})`);

  // Wait briefly for the very last ball to drain everywhere
  await new Promise((r) => setTimeout(r, 1000));

  for (const c of clients) {
    c.ws?.close();
  }

  const totalDuplicates = clients.reduce((s, c) => s + c.duplicates, 0);
  const totalOutOfOrder = clients.reduce((s, c) => s + c.outOfOrder, 0);
  const totalGaps = clients.reduce((s, c) => s + c.gaps, 0);
  const clientsBehind = clients.filter((c) => c.lastSeq < expectedFinalSeq).length;

  const sortedSpread = [...spreadLatenciesMs].sort((a, b) => a - b);
  const sortedE2e = [...e2eLatenciesMs].sort((a, b) => a - b);

  console.log('\n--- RESULTS ---');
  console.log(`Balls observed: ${expectedFinalSeq - startSeq} (seq ${startSeq + 1}..${expectedFinalSeq})`);
  console.log(`Duplicates: ${totalDuplicates} | Out-of-order: ${totalOutOfOrder} | Gaps: ${totalGaps} | Clients behind: ${clientsBehind}`);
  console.log(
    `Fan-out spread ms -> p50=${percentile(sortedSpread, 50)} p95=${percentile(sortedSpread, 95)} p99=${percentile(sortedSpread, 99)} max=${sortedSpread[sortedSpread.length - 1] ?? 0}`,
  );
  console.log(
    `E2E (createdAt->recv) ms -> p50=${percentile(sortedE2e, 50)} p95=${percentile(sortedE2e, 95)} p99=${percentile(sortedE2e, 99)} max=${sortedE2e[sortedE2e.length - 1] ?? 0}`,
  );

  const failed =
    expectedFinalSeq <= startSeq ||
    totalDuplicates > 0 ||
    totalOutOfOrder > 0 ||
    totalGaps > 0 ||
    clientsBehind > 0;

  if (failed) {
    console.error('\nLOAD TEST FAILED assertions.');
    process.exit(1);
  }
  console.log('\nLOAD TEST PASSED.');
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
