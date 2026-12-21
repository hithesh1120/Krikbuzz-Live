import { useState } from 'react';
import { api, ApiError } from '../../lib/api';

interface AdminDrawerProps {
  matchId: string;
}

const PRESETS: Array<{ label: string; body?: Record<string, unknown> }> = [
  { label: 'Bowl random' },
  { label: '0', body: { runsOffBat: 0, extraType: null, isWicket: false } },
  { label: '1', body: { runsOffBat: 1, extraType: null, isWicket: false } },
  { label: '4', body: { runsOffBat: 4, extraType: null, isWicket: false } },
  { label: '6', body: { runsOffBat: 6, extraType: null, isWicket: false } },
  { label: 'WD', body: { runsOffBat: 0, extraType: 'WD', extraRuns: 1, isWicket: false } },
  { label: 'NB', body: { runsOffBat: 0, extraType: 'NB', extraRuns: 1, isWicket: false } },
  { label: 'W', body: { runsOffBat: 0, extraType: null, isWicket: true, wicketType: 'bowled' } },
];

export function AdminDrawer({ matchId }: AdminDrawerProps) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const bowl = async (body?: Record<string, unknown>) => {
    setBusy(true);
    setStatus(null);
    try {
      const res = await api.simulate(matchId, body);
      setStatus(`Bowled delivery #${res.seq}`);
    } catch (err) {
      setStatus(err instanceof ApiError ? err.message : 'Simulation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="px-4 py-2.5 border-b flex flex-wrap items-center gap-2 text-xs"
      style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
      aria-label="Administrator match controls"
    >
      <span className="font-semibold uppercase tracking-wider mr-1" style={{ color: 'var(--accent-ochre)' }}>
        Admin simulate:
      </span>
      {PRESETS.map((p) => (
        <button
          key={p.label}
          type="button"
          disabled={busy}
          onClick={() => void bowl(p.body)}
          className="min-h-[34px] px-2.5 border rounded-sm font-mono-num font-medium disabled:opacity-50"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-primary)',
          }}
        >
          {p.label}
        </button>
      ))}
      {status && (
        <span className="ml-auto font-mono-num" style={{ color: 'var(--accent-forest)' }}>
          {status}
        </span>
      )}
    </div>
  );
}
