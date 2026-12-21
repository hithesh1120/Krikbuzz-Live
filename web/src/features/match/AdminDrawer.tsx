import { useState } from 'react';
import { api, ApiError } from '../../lib/api';

interface AdminDrawerProps {
  matchId: string;
}

const PRESETS: Array<{ label: string; body?: Record<string, unknown> }> = [
  { label: 'Random' },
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
      setStatus(`Bowled #${res.seq}`);
    } catch (err) {
      setStatus(err instanceof ApiError ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-3">
      <div className="card px-3.5 py-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-bold mr-1" style={{ color: 'var(--warning)' }}>Admin controls:</span>
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            disabled={busy}
            onClick={() => void bowl(p.body)}
            className="min-h-[32px] px-2.5 rounded-md border font-semibold tnum disabled:opacity-50"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-muted)', color: 'var(--text-primary)' }}
          >
            {p.label}
          </button>
        ))}
        {status && <span className="ml-auto tnum font-semibold" style={{ color: 'var(--brand)' }}>{status}</span>}
      </div>
    </div>
  );
}
