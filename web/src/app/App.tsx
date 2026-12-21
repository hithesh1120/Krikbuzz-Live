import { useEffect, useState } from 'react';
import type { HealthResponse } from '@krikbuzz/shared';

export function App() {
  const [health, setHealth] = useState<'loading' | 'ok' | 'offline'>('loading');

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('bad status'))))
      .then((data: HealthResponse) => {
        if (active) setHealth(data.status === 'ok' ? 'ok' : 'offline');
      })
      .catch(() => {
        if (active) setHealth('offline');
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen px-4 py-8 flex items-center justify-center">
      <section
        className="w-full max-w-md rounded-xl border p-6"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-extrabold tracking-wide uppercase">
            Krikbuzz <span style={{ color: 'var(--accent-turf)' }}>Live</span>
          </h1>
          <span
            className="font-mono-num text-xs px-2.5 py-1 rounded border"
            style={{
              borderColor: health === 'ok' ? 'var(--accent-turf)' : 'var(--border-hairline)',
              color: health === 'ok' ? 'var(--accent-turf)' : 'var(--text-muted)',
            }}
          >
            {health === 'loading' ? 'CHECKING' : health === 'ok' ? 'API OK' : 'API OFFLINE'}
          </span>
        </div>
        <p className="mt-3 text-sm" style={{ color: 'var(--text-muted)' }}>
          Project foundation initialized. Full live scoreboard, WebSocket replay, predictions,
          leaderboard, chat, and grounded AI assistant are built in subsequent phases.
        </p>
      </section>
    </main>
  );
}
