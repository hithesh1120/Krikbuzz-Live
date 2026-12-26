import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  CreateFixturePayload,
  FixtureMatchType,
  FixtureRecord,
  FixtureStatus,
} from '@krikbuzz/shared';

interface FixtureFormModalProps {
  open: boolean;
  initial?: FixtureRecord | null;
  saving?: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (payload: CreateFixturePayload) => Promise<void>;
}

function toDatetimeLocalValue(iso?: string): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function FixtureFormModal({
  open,
  initial,
  saving = false,
  error = null,
  onClose,
  onSubmit,
}: FixtureFormModalProps) {
  const [seriesName, setSeriesName] = useState('');
  const [title, setTitle] = useState('');
  const [matchType, setMatchType] = useState<FixtureMatchType>('T20');
  const [status, setStatus] = useState<FixtureStatus>('scheduled');
  const [homeTeamId, setHomeTeamId] = useState('');
  const [homeTeamName, setHomeTeamName] = useState('');
  const [awayTeamId, setAwayTeamId] = useState('');
  const [awayTeamName, setAwayTeamName] = useState('');
  const [venue, setVenue] = useState('');
  const [startLocal, setStartLocal] = useState('');
  const [homeScore, setHomeScore] = useState('');
  const [awayScore, setAwayScore] = useState('');
  const [resultText, setResultText] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setSeriesName(initial.seriesName);
      setTitle(initial.title);
      setMatchType(initial.matchType);
      setStatus(initial.status);
      setHomeTeamId(initial.homeTeamId);
      setHomeTeamName(initial.homeTeamName);
      setAwayTeamId(initial.awayTeamId);
      setAwayTeamName(initial.awayTeamName);
      setVenue(initial.venue);
      setStartLocal(toDatetimeLocalValue(initial.startTime));
      setHomeScore(initial.homeScore ?? '');
      setAwayScore(initial.awayScore ?? '');
      setResultText(initial.resultText ?? '');
    } else {
      setSeriesName('Krikbuzz Franchise League 2026');
      setTitle('');
      setMatchType('T20');
      setStatus('scheduled');
      setHomeTeamId('');
      setHomeTeamName('');
      setAwayTeamId('');
      setAwayTeamName('');
      setVenue('');
      setStartLocal(toDatetimeLocalValue());
      setHomeScore('');
      setAwayScore('');
      setResultText('');
    }
  }, [initial, open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const startIso = new Date(startLocal).toISOString();
    await onSubmit({
      seriesName: seriesName.trim(),
      title: title.trim(),
      matchType,
      status,
      homeTeamId: homeTeamId.trim().toUpperCase(),
      homeTeamName: homeTeamName.trim(),
      awayTeamId: awayTeamId.trim().toUpperCase(),
      awayTeamName: awayTeamName.trim(),
      venue: venue.trim(),
      startTime: startIso,
      homeScore: homeScore.trim() || null,
      awayScore: awayScore.trim() || null,
      resultText: resultText.trim() || null,
    });
  };

  const inputCls = 'w-full min-h-[40px] rounded-lg border px-3 text-sm';
  const inputStyle = {
    backgroundColor: 'var(--bg-muted)',
    borderColor: 'var(--border)',
    color: 'var(--text-primary)',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      style={{ backgroundColor: 'rgba(0,0,0,0.55)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="fixture-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card w-full max-w-lg max-h-[calc(100dvh-1.5rem)] overflow-y-auto p-4 sm:p-5 my-auto">
        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b" style={{ borderColor: 'var(--border)' }}>
          <h2 id="fixture-modal-title" className="text-base sm:text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
            {initial ? 'Edit Match Fixture' : 'Add Match Fixture'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="fix-series" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Series Name
              </label>
              <input
                id="fix-series"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={seriesName}
                onChange={(e) => setSeriesName(e.target.value)}
                className={inputCls}
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="fix-title" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Match Title
              </label>
              <input
                id="fix-title"
                type="text"
                required
                minLength={2}
                maxLength={140}
                placeholder="e.g. 3rd T20I · Decider"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={inputCls}
                style={inputStyle}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="fix-type" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Format
              </label>
              <select
                id="fix-type"
                value={matchType}
                onChange={(e) => setMatchType(e.target.value as FixtureMatchType)}
                className={inputCls}
                style={inputStyle}
              >
                <option value="T5">T5</option>
                <option value="T10">T10</option>
                <option value="T20">T20</option>
                <option value="ODI">ODI</option>
                <option value="TEST">TEST</option>
              </select>
            </div>

            <div>
              <label htmlFor="fix-status" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Status
              </label>
              <select
                id="fix-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as FixtureStatus)}
                className={inputCls}
                style={inputStyle}
              >
                <option value="scheduled">Scheduled</option>
                <option value="upcoming">Upcoming</option>
                <option value="live">Live</option>
                <option value="completed">Completed</option>
              </select>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label htmlFor="fix-start" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Start Date &amp; Time
              </label>
              <input
                id="fix-start"
                type="datetime-local"
                required
                value={startLocal}
                onChange={(e) => setStartLocal(e.target.value)}
                className={inputCls}
                style={inputStyle}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="fix-home-id" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Home Code
              </label>
              <input
                id="fix-home-id"
                type="text"
                required
                minLength={2}
                maxLength={5}
                placeholder="IND"
                value={homeTeamId}
                onChange={(e) => setHomeTeamId(e.target.value.toUpperCase())}
                className={`${inputCls} font-mono uppercase`}
                style={inputStyle}
              />
            </div>
            <div className="col-span-2">
              <label htmlFor="fix-home-name" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Home Team Name
              </label>
              <input
                id="fix-home-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                placeholder="India"
                value={homeTeamName}
                onChange={(e) => setHomeTeamName(e.target.value)}
                className={inputCls}
                style={inputStyle}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="fix-away-id" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Away Code
              </label>
              <input
                id="fix-away-id"
                type="text"
                required
                minLength={2}
                maxLength={5}
                placeholder="SL"
                value={awayTeamId}
                onChange={(e) => setAwayTeamId(e.target.value.toUpperCase())}
                className={`${inputCls} font-mono uppercase`}
                style={inputStyle}
              />
            </div>
            <div className="col-span-2">
              <label htmlFor="fix-away-name" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Away Team Name
              </label>
              <input
                id="fix-away-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                placeholder="Sri Lanka"
                value={awayTeamName}
                onChange={(e) => setAwayTeamName(e.target.value)}
                className={inputCls}
                style={inputStyle}
              />
            </div>
          </div>

          <div>
            <label htmlFor="fix-venue" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Venue
            </label>
            <input
              id="fix-venue"
              type="text"
              required
              minLength={2}
              maxLength={140}
              placeholder="MCA Stadium, Pune"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className={inputCls}
              style={inputStyle}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="fix-home-score" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Home Score <span style={{ color: 'var(--text-muted)' }}>(optional)</span>
              </label>
              <input
                id="fix-home-score"
                type="text"
                maxLength={80}
                placeholder="184/5 (20.0 ov)"
                value={homeScore}
                onChange={(e) => setHomeScore(e.target.value)}
                className={`${inputCls} font-mono`}
                style={inputStyle}
              />
            </div>
            <div>
              <label htmlFor="fix-away-score" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Away Score <span style={{ color: 'var(--text-muted)' }}>(optional)</span>
              </label>
              <input
                id="fix-away-score"
                type="text"
                maxLength={80}
                placeholder="169/8 (20.0 ov)"
                value={awayScore}
                onChange={(e) => setAwayScore(e.target.value)}
                className={`${inputCls} font-mono`}
                style={inputStyle}
              />
            </div>
          </div>

          <div>
            <label htmlFor="fix-result" className="block font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Result / Status Note <span style={{ color: 'var(--text-muted)' }}>(optional)</span>
            </label>
            <input
              id="fix-result"
              type="text"
              maxLength={200}
              placeholder="e.g. India won by 6 wickets · Toss at 7:00 PM"
              value={resultText}
              onChange={(e) => setResultText(e.target.value)}
              className={inputCls}
              style={inputStyle}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg px-3 py-2 font-medium"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-3 rounded-md border inline-flex items-center gap-1.5 text-[12px] font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-brand min-h-[38px] px-4 font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving…' : initial ? 'Save Changes' : 'Create Match'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
