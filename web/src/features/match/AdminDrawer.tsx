import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { api, ApiError } from '../../lib/api';

interface AdminDrawerProps {
  matchId: string;
}

const PRESETS: Array<{ label: string; body?: Record<string, unknown> }> = [
  { label: 'Random Ball' },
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
      setStatus(err instanceof ApiError ? err.message : 'Failed to simulate');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="surface-card rounded-xl p-3.5" aria-label="Admin simulator controls">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--accent-amber)' }}>
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          Admin Controls
        </span>
        {status && <span className="text-[11px] font-mono-num" style={{ color: 'var(--accent-turf)' }}>{status}</span>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            disabled={busy}
            onClick={() => void bowl(p.body)}
            className="min-h-[38px] px-3 rounded-lg border font-mono-num text-xs font-bold disabled:opacity-50"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
    </section>
  );
}
