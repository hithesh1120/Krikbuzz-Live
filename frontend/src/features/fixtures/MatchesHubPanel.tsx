import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
} from 'lucide-react';
import type {
  CreateFixturePayload,
  FixtureRecord,
  FixtureStatus,
  MatchSnapshot,
} from '@krikbuzz/shared';
import { useAuth } from '../../app/AuthContext';
import { TeamBadge } from '../../components/TeamBadge';
import { api, ApiError } from '../../lib/api';
import { FixtureFormModal } from './FixtureFormModal';

interface MatchesHubPanelProps {
  liveMatch: MatchSnapshot;
  onWatchLive: () => void;
}

type StatusFilter = 'all' | FixtureStatus;

const FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'completed', label: 'Completed' },
];

function formatMatchDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function relativeTimeLabel(iso: string, status: FixtureStatus): string | null {
  const diffMs = new Date(iso).getTime() - Date.now();
  const absHours = Math.abs(diffMs) / (1000 * 60 * 60);
  if (status === 'live') return 'In progress';
  if (status === 'completed') {
    if (absHours < 24) return `${Math.max(1, Math.round(absHours))}h ago`;
    return `${Math.round(absHours / 24)}d ago`;
  }
  if (diffMs <= 0) return 'Starting soon';
  if (absHours < 24) return `In ${Math.max(1, Math.round(absHours))}h`;
  return `In ${Math.round(absHours / 24)}d`;
}

function statusPillStyle(status: FixtureStatus) {
  if (status === 'live') {
    return {
      bg: 'var(--live-red-soft)',
      fg: 'var(--live-red)',
      border: 'rgba(239, 59, 59, 0.35)',
      label: 'LIVE',
    };
  }
  if (status === 'scheduled') {
    return {
      bg: 'var(--info-bg)',
      fg: 'var(--info-fg)',
      border: 'var(--info-border)',
      label: 'SCHEDULED',
    };
  }
  if (status === 'completed') {
    return {
      bg: 'var(--live-green-soft)',
      fg: 'var(--live-green-text)',
      border: 'rgba(76, 196, 90, 0.32)',
      label: 'COMPLETED',
    };
  }
  return {
    bg: 'var(--bg-muted)',
    fg: 'var(--text-secondary)',
    border: 'var(--border)',
    label: 'UPCOMING',
  };
}

function sourceLabel(source: FixtureRecord['source']): string {
  if (source === 'cricapi') return 'Real API';
  if (source === 'admin') return 'Admin';
  return 'Sample';
}

export function MatchesHubPanel({ liveMatch, onWatchLive }: MatchesHubPanelProps) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const qc = useQueryClient();

  const [filter, setFilter] = useState<StatusFilter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FixtureRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fixturesQuery = useQuery({
    queryKey: ['fixtures', filter],
    queryFn: () => api.listFixtures(filter),
    staleTime: 20_000,
  });

  const data = fixturesQuery.data;
  const counts = data?.counts ?? { all: 0, live: 0, scheduled: 0, upcoming: 0, completed: 0 };
  const fixtures = data?.fixtures ?? [];
  const hasRealData = fixtures.some((f) => f.source === 'cricapi') || Boolean(data?.lastSyncedAt);

  const showLiveDemo = filter === 'all' || filter === 'live';
  const inn1 = liveMatch.state.innings1;
  const inn2 = liveMatch.state.innings2;
  const activeInn = liveMatch.currentInnings === 2 && inn2 ? inn2 : inn1;

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ['fixtures'] });
  };

  const handleSave = async (payload: CreateFixturePayload) => {
    setSaving(true);
    setFormError(null);
    setFeedback(null);
    try {
      if (editing) {
        await api.updateFixture(editing.id, payload);
        setFeedback({ kind: 'ok', text: `Updated "${payload.title}".` });
      } else {
        await api.createFixture(payload);
        setFeedback({ kind: 'ok', text: `Added "${payload.title}".` });
      }
      setModalOpen(false);
      setEditing(null);
      await invalidate();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save fixture.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (fixture: FixtureRecord, status: FixtureStatus) => {
    setFeedback(null);
    try {
      await api.updateFixture(fixture.id, { status });
      setFeedback({ kind: 'ok', text: `Marked "${fixture.title}" as ${status}.` });
      await invalidate();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Update failed.' });
    }
  };

  const handleDelete = async (fixture: FixtureRecord) => {
    if (confirmDeleteId !== fixture.id) {
      setConfirmDeleteId(fixture.id);
      return;
    }
    setFeedback(null);
    try {
      await api.deleteFixture(fixture.id);
      setConfirmDeleteId(null);
      setFeedback({ kind: 'ok', text: `Deleted "${fixture.title}".` });
      await invalidate();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Delete failed.' });
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await api.syncFixtures();
      if (!res.configured) {
        setFeedback({ kind: 'warn', text: res.message });
      } else {
        setFeedback({ kind: 'ok', text: res.message });
        await invalidate();
      }
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Sync failed.' });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Card: Filter Pills + Data Source Indicator + Admin Controls */}
      <div className="card p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
              Matches &amp; Schedule
            </h2>
            <p className="text-xs mt-0.5 flex flex-wrap items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
              <span>Live match centre, scheduled fixtures, upcoming series &amp; completed results.</span>
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold"
                style={
                  hasRealData
                    ? { backgroundColor: 'var(--live-green-soft)', color: 'var(--live-green-text)' }
                    : { backgroundColor: 'var(--bg-muted)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }
                }
              >
                {hasRealData ? 'Real Data Synced' : data?.realApiConfigured ? 'API Ready' : 'Sample Schedule'}
              </span>
            </p>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={syncing}
                onClick={() => void handleSync()}
                className="min-h-[38px] px-3 rounded-md border inline-flex items-center gap-1.5 text-[12px] font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-muted)',
                  color: 'var(--text-primary)',
                }}
                title="Pull real live, upcoming, and completed matches from CricketData.org"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{syncing ? 'Syncing…' : 'Sync Real Data'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setFormError(null);
                  setModalOpen(true);
                }}
                className="btn-brand min-h-[38px] px-3 inline-flex items-center gap-1.5 text-[12px] font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Match</span>
              </button>
            </div>
          )}
        </div>

        {/* Filter Pills */}
        <div className="relative">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-6 sm:pr-0 pb-0.5" role="tablist" aria-label="Filter matches by status">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            const count = f.id === 'live' ? counts.live + 1 : f.id === 'all' ? counts.all + 1 : counts[f.id];
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.id)}
                className="min-h-[34px] px-3 rounded-full text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                style={
                  active
                    ? { backgroundColor: 'var(--brand-btn-bg, var(--brand))', color: 'var(--brand-text)' }
                    : {
                        backgroundColor: 'var(--bg-muted)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border)',
                      }
                }
              >
                <span>{f.label}</span>
                <span
                  className="font-mono text-[10px] px-1.5 rounded-full"
                  style={
                    active
                      ? { backgroundColor: 'rgba(255,255,255,0.2)', color: '#ffffff' }
                      : { backgroundColor: 'var(--bg-card)', color: 'var(--text-muted)' }
                  }
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none sm:hidden absolute top-0 right-0 bottom-0 w-7"
          style={{ background: 'linear-gradient(to right, transparent, var(--bg-card))' }}
        />
        </div>

        {isAdmin && (
          <div
            className="rounded-lg px-3 py-2 text-[11px] flex flex-wrap items-center gap-2"
            style={{ backgroundColor: 'var(--warning-soft)', color: 'var(--warning)', border: '1px solid rgba(245, 158, 11, 0.35)' }}
          >
            <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              <strong>Admin Mode:</strong> Add, edit, update status, delete fixtures, or click <strong>Sync Real Data</strong>
              {!data?.realApiConfigured ? ' (requires CRICKET_API_KEY from cricketdata.org in .env / Render).' : '.'}
            </span>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className="rounded-lg px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor:
                feedback.kind === 'ok'
                  ? 'var(--brand-soft)'
                  : feedback.kind === 'warn'
                    ? 'var(--warning-soft)'
                    : 'var(--danger-soft)',
              color:
                feedback.kind === 'ok'
                  ? 'var(--brand)'
                  : feedback.kind === 'warn'
                    ? 'var(--warning)'
                    : 'var(--danger)',
            }}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Live Demo Match Card */}
      {showLiveDemo && (
        <article
          className="card p-4 space-y-3"
          style={{ borderLeft: '3px solid var(--live-red)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider text-white"
                style={{ backgroundColor: '#ef3b3b' }}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white live-dot" />
                LIVE NOW
              </span>
              <span
                className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full"
                style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}
              >
                T{liveMatch.maxOvers} · Match #{liveMatch.currentCycle}
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Simulated Live Demo
              </span>
            </div>

            <button
              type="button"
              onClick={onWatchLive}
              className="btn-brand min-h-[34px] px-3 inline-flex items-center gap-1.5 text-[12px] font-semibold cursor-pointer"
            >
              Watch Live <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <TeamBadge teamId={inn1.battingTeamId} size={26} />
                <span className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                  {inn1.battingTeamName}
                </span>
              </div>
              <span className="font-mono text-sm font-bold shrink-0" style={{ color: 'var(--text-primary)' }}>
                {inn1.runs}/{inn1.wickets} <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>({inn1.overs})</span>
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <TeamBadge teamId={inn1.bowlingTeamId} size={26} />
                <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-secondary)' }}>
                  {inn1.bowlingTeamName}
                </span>
              </div>
              <span className="font-mono text-xs shrink-0" style={{ color: inn2 ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                {inn2 ? `${inn2.runs}/${inn2.wickets} (${inn2.overs})` : 'Yet to bat'}
              </span>
            </div>
          </div>

          <div className="text-xs font-semibold pt-1 border-t flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--border)', color: 'var(--brand)' }}>
            <span>
              {activeInn.target !== null
                ? `Target ${activeInn.target} · CRR ${activeInn.runRate.toFixed(2)}`
                : `Innings ${liveMatch.currentInnings} · CRR ${activeInn.runRate.toFixed(2)}`}
            </span>
            <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Real-time WebSocket feed
            </span>
          </div>
        </article>
      )}

      {/* Fixtures Grid */}
      {fixturesQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="card h-44" style={{ backgroundColor: 'var(--bg-muted)' }} />
          ))}
        </div>
      ) : fixturesQuery.isError ? (
        <div className="card p-8 text-center space-y-2">
          <p className="text-sm" style={{ color: 'var(--danger)' }}>
            Could not load match schedule.
          </p>
          <button
            type="button"
            onClick={() => void fixturesQuery.refetch()}
            className="btn-brand min-h-[38px] px-4 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : fixtures.length === 0 ? (
        <div className="card p-8 text-center space-y-2">
          <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            No {filter === 'all' ? '' : `${filter} `}matches yet.
          </p>
          {isAdmin && (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Use &ldquo;Add Match&rdquo; or &ldquo;Sync Real Data&rdquo; above to populate fixtures.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {fixtures.map((f) => {
            const pill = statusPillStyle(f.status);
            const rel = relativeTimeLabel(f.startTime, f.status);
            const isConfirmDelete = confirmDeleteId === f.id;
            return (
              <article
                key={f.id}
                className="card p-3.5 sm:p-4 flex flex-col gap-3 min-w-0"
              >
                {/* Top Row: Status + Format + Source + Relative Time */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: pill.bg,
                        color: pill.fg,
                        border: `1px solid ${pill.border}`,
                      }}
                    >
                      {pill.label}
                    </span>
                    <span
                      className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded"
                      style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-secondary)' }}
                    >
                      {f.matchType}
                    </span>
                    <span className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      {sourceLabel(f.source)}
                    </span>
                  </div>
                  {rel && (
                    <span className="font-mono text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      {rel}
                    </span>
                  )}
                </div>

                {/* Title & Series */}
                <div className="min-w-0">
                  <div className="text-[11px] font-medium truncate" style={{ color: 'var(--text-muted)' }}>
                    {f.seriesName}
                  </div>
                  <h3 className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                    {f.title}
                  </h3>
                </div>

                {/* Teams & Scores */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamBadge teamId={f.homeTeamId} size={26} />
                      <span className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {f.homeTeamName}
                      </span>
                    </div>
                    {f.homeScore && (
                      <span className="font-mono text-xs font-bold shrink-0" style={{ color: 'var(--text-primary)' }}>
                        {f.homeScore}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamBadge teamId={f.awayTeamId} size={26} />
                      <span className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {f.awayTeamName}
                      </span>
                    </div>
                    {f.awayScore && (
                      <span className="font-mono text-xs font-bold shrink-0" style={{ color: 'var(--text-primary)' }}>
                        {f.awayScore}
                      </span>
                    )}
                  </div>
                </div>

                {/* Result / Status Line */}
                {f.resultText && (
                  <p
                    className="text-xs font-semibold leading-snug"
                    style={{ color: f.status === 'completed' ? 'var(--live-green-text)' : 'var(--text-secondary)' }}
                  >
                    {f.resultText}
                  </p>
                )}

                {/* Meta Footer: Time & Venue */}
                <div
                  className="mt-auto pt-2.5 border-t space-y-1 text-[11px]"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                >
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="font-mono">{formatMatchDate(f.startTime)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{f.venue}</span>
                  </div>
                </div>

                {/* Admin Actions Row */}
                {isAdmin && (
                  <div
                    className="pt-2 border-t flex flex-wrap items-center gap-1.5 text-[11px]"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(f);
                        setFormError(null);
                        setModalOpen(true);
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg border inline-flex items-center gap-1 font-semibold cursor-pointer"
                      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-muted)', color: 'var(--text-primary)' }}
                    >
                      <Pencil className="w-3 h-3" aria-hidden="true" />
                      Edit
                    </button>
                    {f.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => void handleQuickStatus(f, 'completed')}
                        className="min-h-[32px] px-2.5 rounded-lg border inline-flex items-center gap-1 font-semibold cursor-pointer"
                        style={{ borderColor: 'rgba(76, 196, 90, 0.35)', backgroundColor: 'var(--live-green-soft)', color: 'var(--live-green-text)' }}
                      >
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        Complete
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(f)}
                      className="min-h-[32px] px-2.5 rounded-lg border inline-flex items-center gap-1 font-semibold cursor-pointer ml-auto"
                      style={
                        isConfirmDelete
                          ? { borderColor: 'var(--danger)', backgroundColor: 'var(--danger)', color: '#ffffff' }
                          : { borderColor: 'rgba(220, 38, 38, 0.3)', backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }
                      }
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      {isConfirmDelete ? 'Confirm?' : 'Delete'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Admin Create / Edit Modal */}
      {isAdmin && (
        <FixtureFormModal
          open={modalOpen}
          initial={editing}
          saving={saving}
          error={formError}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
            setFormError(null);
          }}
          onSubmit={handleSave}
        />
      )}
    </div>
  );
}
