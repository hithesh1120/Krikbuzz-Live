import { WebSocket } from 'ws';

function getBaseUrl(): string {
  const args = process.argv.slice(2);
  const idx = args.indexOf('--base-url');
  const raw = idx !== -1 && args[idx + 1] ? args[idx + 1]! : 'http://127.0.0.1:3000';
  return raw.replace(/\/$/, '');
}

async function check(name: string, fn: () => Promise<void>): Promise<boolean> {
  try {
    await fn();
    console.log(`PASS  ${name}`);
    return true;
  } catch (err) {
    console.error(`FAIL  ${name}: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function main(): Promise<void> {
  const base = getBaseUrl();
  const wsBase = base.replace(/^http/, 'ws');
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const email = `smoke-${suffix}@example.com`;
  let token = '';
  let passed = 0;
  let failed = 0;

  const run = async (name: string, fn: () => Promise<void>) => {
    const ok = await check(name, fn);
    if (ok) passed += 1;
    else failed += 1;
  };

  console.log(`=== Krikbuzz Live Contract Verification: ${base} ===`);

  await run('GET /api/health returns exact { status: "ok" }', async () => {
    const res = await fetch(`${base}/api/health`);
    assert(res.status === 200, `expected 200, got ${res.status}`);
    const body = (await res.json()) as Record<string, unknown>;
    assert(body.status === 'ok' && Object.keys(body).length === 1, `unexpected body: ${JSON.stringify(body)}`);
  });

  await run('POST /api/auth/signup creates fan and ignores admin role', async () => {
    const res = await fetch(`${base}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'password123', name: 'Smoke Fan', role: 'admin' }),
    });
    assert(res.status === 201, `expected 201, got ${res.status}`);
    const body = (await res.json()) as { token: string; user: { role: string } };
    assert(typeof body.token === 'string', 'missing token');
    assert(body.user.role === 'fan', `role escalated to ${body.user.role}`);
    token = body.token;
  });

  await run('POST /api/auth/signup duplicate returns 409', async () => {
    const res = await fetch(`${base}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'password123', name: 'Dup Fan' }),
    });
    assert(res.status === 409, `expected 409, got ${res.status}`);
  });

  await run('POST /api/auth/login invalid returns 401; valid returns 200', async () => {
    const bad = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'wrong' }),
    });
    assert(bad.status === 401, `expected 401, got ${bad.status}`);

    const good = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'password123' }),
    });
    assert(good.status === 200, `expected 200, got ${good.status}`);
  });

  await run('POST /api/matches/demo/simulate rejects unauth (401) and fan (403)', async () => {
    const unauth = await fetch(`${base}/api/matches/demo/simulate`, { method: 'POST' });
    assert(unauth.status === 401, `unauth expected 401, got ${unauth.status}`);

    const fan = await fetch(`${base}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert(fan.status === 403, `fan expected 403, got ${fan.status}`);
  });

  await run('GET /api/matches includes demo & GET /api/matches/demo/balls?since=0 is ordered', async () => {
    const mRes = await fetch(`${base}/api/matches`);
    assert(mRes.status === 200, `matches expected 200, got ${mRes.status}`);
    const mBody = (await mRes.json()) as { matches: Array<{ id: string }> };
    assert(mBody.matches.some((m) => m.id === 'demo'), 'demo match missing');

    const bRes = await fetch(`${base}/api/matches/demo/balls?since=0`);
    assert(bRes.status === 200, `balls expected 200, got ${bRes.status}`);
    const bBody = (await bRes.json()) as { balls: Array<{ seq: number }> };
    assert(bBody.balls.length > 0, 'no demo balls persisted yet');
    for (let i = 1; i < bBody.balls.length; i++) {
      assert(bBody.balls[i]!.seq > bBody.balls[i - 1]!.seq, 'balls not strictly ascending');
    }
  });

  await run('WS /ws?matchId=demo receives live ball with type:"ball" and integer seq', async () => {
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`${wsBase}/ws?matchId=demo`);
      const timer = setTimeout(() => {
        ws.terminate();
        reject(new Error('No live ball arrived within 8s'));
      }, 8000);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
        if (msg.type === 'ball' && Number.isInteger(msg.seq)) {
          clearTimeout(timer);
          ws.close();
          resolve();
        }
      });
      ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  });

  await run('Prediction open over accepts 201 and rejects duplicate 409', async () => {
    const stRes = await fetch(`${base}/api/matches/demo/predictions/state`);
    const st = (await stRes.json()) as { target: { innings: number; over: number } | null };
    assert(st.target !== null, 'no open prediction target');

    const first = await fetch(`${base}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ innings: st.target.innings, over: st.target.over, bucket: '6-10' }),
    });
    assert(first.status === 201 || first.status === 409, `unexpected prediction status ${first.status}`);

    if (first.status === 201) {
      const dup = await fetch(`${base}/api/matches/demo/predictions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ innings: st.target.innings, over: st.target.over, bucket: '6-10' }),
      });
      assert(dup.status === 409, `duplicate expected 409, got ${dup.status}`);
    }
  });

  await run('GET /api/matches/demo/leaderboard returns 200', async () => {
    const res = await fetch(`${base}/api/matches/demo/leaderboard`);
    assert(res.status === 200, `expected 200, got ${res.status}`);
    const body = (await res.json()) as { entries: unknown[] };
    assert(Array.isArray(body.entries), 'entries not array');
  });

  await run('Chat rejects abusive (422) and accepts safe cricket message (201)', async () => {
    const bad = await fetch(`${base}/api/matches/demo/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: 'f*u*c*k this' }),
    });
    assert(bad.status === 422, `abuse expected 422, got ${bad.status}`);

    const ok = await fetch(`${base}/api/matches/demo/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: 'What a shocking shot!' }),
    });
    assert(ok.status === 201, `safe msg expected 201, got ${ok.status}`);
  });

  await run('Ask the Match answers grounded stat and refuses prediction request', async () => {
    const stat = await fetch(`${base}/api/matches/demo/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Who is the top scorer?' }),
    });
    assert(stat.status === 200, `expected 200, got ${stat.status}`);
    const statBody = (await stat.json()) as { answer: string };
    assert(typeof statBody.answer === 'string' && statBody.answer.length > 0, 'empty answer');

    const refuse = await fetch(`${base}/api/matches/demo/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Who will win?' }),
    });
    assert(refuse.status === 200, `expected 200, got ${refuse.status}`);
    const refuseBody = (await refuse.json()) as { answer: string };
    assert(refuseBody.answer.includes("can't answer"), `expected refusal, got ${refuseBody.answer}`);
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
