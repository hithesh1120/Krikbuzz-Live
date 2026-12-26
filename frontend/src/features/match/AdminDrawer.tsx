import { useEffect, useState } from 'react';
import { CalendarDays, Pause, Play, Shield, X } from 'lucide-react';
import { api, ApiError } from '../../lib/api';

interface AdminDrawerProps {
  matchId: string;
  open: boolean;
  onClose: () => void;
  onOpenMatches?: () => void;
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

export function AdminDrawer({ matchId, open, onClose, onOpenMatches }: AdminDrawerProps) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!open) return;
    api
      .getSimulatorStatus(matchId)
      .then((res) => setPaused(res.paused))
      .catch(() => undefined);
  }, [matchId, open]);

  if (!open) return null;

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

  const togglePause = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const res = paused
        ? await api.resumeSimulator(matchId)
        : await api.pauseSimulator(matchId);
      setPaused(res.paused);
      setStatus(res.paused ? 'Auto-sim paused' : 'Auto-sim resumed');
    } catch (err) {
      setStatus(err instanceof ApiError ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-3">
      <div
        className="card px-3 sm:px-3.5 py-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs"
        style={{ borderColor: 'rgba(245, 158, 11, 0.45)', backgroundColor: 'var(--warning-soft)' }}
      >
        <span className="inline-flex items-center gap-1.5 font-bold mr-1" style={{ color: 'var(--warning)' }}>
          <Shield className="w-3.5 h-3.5" aria-hidden="true" />
          Admin Controls
        </span>

        <button
          type="button"
          disabled={busy}
          onClick={() => void togglePause()}
          className="h-9 sm:h-8 px-2.5 rounded-lg border inline-flex items-center gap-1.5 font-semibold disabled:opacity-50 cursor-pointer"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: paused ? 'var(--brand-btn-bg, var(--brand))' : 'var(--bg-card)',
            color: paused ? '#ffffff' : 'var(--text-primary)',
          }}
        >
          {paused ? <Play className="w-3.5 h-3.5" aria-hidden="true" /> : <Pause className="w-3.5 h-3.5" aria-hidden="true" />}
          {paused ? 'Resume' : 'Pause'}
        </button>

        <span className="h-5 w-px mx-0.5 hidden sm:inline-block" style={{ backgroundColor: 'var(--border-strong)' }} />

        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            disabled={busy}
            onClick={() => void bowl(p.body)}
            className="h-9 sm:h-8 min-w-[36px] sm:min-w-0 px-2.5 rounded-lg border font-mono font-semibold disabled:opacity-50 cursor-pointer hover:border-[var(--brand)]"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-card)',
              color: 'var(--text-primary)',
            }}
          >
            {p.label}
          </button>
        ))}

        {onOpenMatches && (
          <button
            type="button"
            onClick={() => {
              onOpenMatches();
              onClose();
            }}
            className="h-9 sm:h-8 px-2.5 rounded-lg border inline-flex items-center gap-1.5 font-semibold cursor-pointer"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-card)',
              color: 'var(--brand)',
            }}
          >
            <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
            Manage Matches
          </button>
        )}

        <div className="ml-auto flex items-center gap-2">
          {status && (
            <span className="font-mono font-semibold" style={{ color: 'var(--brand)' }}>
              {status}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin controls"
            className="h-8 w-8 sm:h-7 sm:w-7 rounded-md border flex items-center justify-center cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-card)', color: 'var(--text-secondary)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
