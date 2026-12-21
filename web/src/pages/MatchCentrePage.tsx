import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ClipboardList,
  MessageCircle,
  Moon,
  Search,
  Sun,
  Target,
  Trophy,
  User,
  Activity,
} from 'lucide-react';
import type { BallRecord, InningsSummaryRecord, MatchSnapshot } from '@krikbuzz/shared';
import { useAuth } from '../app/AuthContext';
import { useTheme } from '../app/ThemeContext';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { AuthModal } from '../features/auth/AuthModal';
import { ProfileDrawer } from '../features/auth/ProfileDrawer';
import { AskPanel } from '../features/assistant/AskPanel';
import { ChatPanel } from '../features/chat/ChatPanel';
import { LeaderboardPanel } from '../features/leaderboard/LeaderboardPanel';
import { AdminDrawer } from '../features/match/AdminDrawer';
import { BallFeed } from '../features/match/BallFeed';
import { PredictionsPanel } from '../features/predictions/PredictionsPanel';
import { ScorecardPanel } from '../features/scorecard/ScorecardPanel';
import { RunWormChart } from '../features/scoreboard/RunWormChart';
import { ScoreboardHero } from '../features/scoreboard/ScoreboardHero';
import { useMatchSocket, type WsAnyEvent, type WsBallEvent } from '../hooks/useMatchSocket';
import { api, type ChatMessageItem } from '../lib/api';

type MainTab = 'commentary' | 'scorecard' | 'analytics';
type RailTab = 'predict' | 'ranks' | 'chat' | 'ask';
type MobileTab = 'live' | 'card' | 'predict' | 'ranks' | 'chat' | 'ask';

const MATCH_ID = 'demo';

export function MatchCentrePage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const qc = useQueryClient();

  const [mainTab, setMainTab] = useState<MainTab>('commentary');
  const [railTab, setRailTab] = useState<RailTab>('predict');
  const [mobileTab, setMobileTab] = useState<MobileTab>('live');
  const [authOpen, setAuthOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [balls, setBalls] = useState<BallRecord[]>([]);
  const [summaries, setSummaries] = useState<InningsSummaryRecord[]>([]);
  const [incomingChat, setIncomingChat] = useState<ChatMessageItem[]>([]);
  const [liveSnapshot, setLiveSnapshot] = useState<MatchSnapshot | null>(null);

  const snapshotQuery = useQuery({
    queryKey: ['match', MATCH_ID],
    queryFn: () => api.getMatch(MATCH_ID),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!snapshotQuery.data) return;
    setLiveSnapshot(snapshotQuery.data);
    setBalls(snapshotQuery.data.recentBalls);
    setSummaries(snapshotQuery.data.inningsSummaries);
  }, [snapshotQuery.data]);

  const handleBall = useCallback(
    (evt: WsBallEvent) => {
      setBalls((prev) => {
        // When a new cycle begins, discard prior cycle entries from the live view
        const base =
          prev.length > 0 && prev[prev.length - 1]!.cycleNumber !== evt.cycleNumber
            ? []
            : prev;
        if (base.some((b) => b.seq === evt.seq)) return base;
        return [...base, evt.ball];
      });

      // Refresh authoritative snapshot so over strip, batters, bowlers, and FoW stay exact
      void api.getMatch(MATCH_ID).then((fresh) => {
        setLiveSnapshot(fresh);
        setSummaries(fresh.inningsSummaries);
      });

      if (evt.ball.ballInOver === 6) {
        void qc.invalidateQueries({ queryKey: ['predictions', MATCH_ID] });
      }
    },
    [qc],
  );

  const handleOtherEvent = useCallback(
    (evt: WsAnyEvent) => {
      if (evt.type === 'commentary' && typeof evt.seq === 'number' && typeof evt.text === 'string') {
        setBalls((prev) =>
          prev.map((b) =>
            b.seq === evt.seq
              ? { ...b, commentaryText: evt.text as string, commentarySource: 'ai' }
              : b,
          ),
        );
      } else if (evt.type === 'chat' && evt.message) {
        const msg = evt.message as ChatMessageItem;
        setIncomingChat((prev) => [...prev.slice(-30), msg]);
      } else if (evt.type === 'leaderboard' || evt.type === 'prediction_scored') {
        void qc.invalidateQueries({ queryKey: ['leaderboard', MATCH_ID] });
        void qc.invalidateQueries({ queryKey: ['predictions', MATCH_ID] });
      } else if (evt.type === 'innings_summary' && evt.summary) {
        const sum = evt.summary as InningsSummaryRecord;
        setSummaries((prev) => {
          const filtered = prev.filter(
            (s) => !(s.cycleNumber === sum.cycleNumber && s.innings === sum.innings),
          );
          return [...filtered, sum];
        });
      }
    },
    [qc],
  );

  const { connectionState, lastSeq } = useMatchSocket({
    matchId: MATCH_ID,
    initialLastSeq: snapshotQuery.data ? snapshotQuery.data.lastSeq : null,
    enabled: Boolean(snapshotQuery.data),
    onBall: handleBall,
    onEvent: handleOtherEvent,
  });

  const mobileNav: Array<{ id: MobileTab; label: string; icon: typeof Activity }> = [
    { id: 'live', label: 'Live', icon: Activity },
    { id: 'card', label: 'Card', icon: ClipboardList },
    { id: 'predict', label: 'Predict', icon: Target },
    { id: 'ranks', label: 'Ranks', icon: Trophy },
    { id: 'chat', label: 'Chat', icon: MessageCircle },
    { id: 'ask', label: 'Ask', icon: Search },
  ];

  const team1Label = liveSnapshot?.state.innings1.battingTeamId ?? 'DCB';
  const team2Label = liveSnapshot?.state.innings2?.battingTeamId ?? liveSnapshot?.state.innings1.bowlingTeamId ?? 'MRM';

  return (
    <div className="min-h-screen pb-16 lg:pb-12 flex flex-col">
      {/* Masthead */}
      <header
        className="sticky top-0 z-30 border-b"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-13 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <a href="/" className="font-display text-2xl font-bold uppercase tracking-wide shrink-0 no-underline" style={{ color: 'var(--text-primary)' }}>
              Krikbuzz <span style={{ color: 'var(--accent-forest)' }}>Live</span>
            </a>
            <span className="hidden sm:inline-block h-4 w-px" style={{ backgroundColor: 'var(--border-hairline)' }} />
            <div className="hidden sm:flex">
              <ConnectionBadge state={connectionState} lastSeq={lastSeq} />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="sm:hidden">
              <ConnectionBadge state={connectionState} lastSeq={lastSeq} />
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-sm border"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className="min-h-[40px] px-3 rounded-sm border inline-flex items-center gap-1.5 text-xs font-semibold"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline max-w-[110px] truncate">{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="min-h-[40px] px-3 sm:px-3.5 rounded-sm text-xs font-semibold whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'var(--accent-forest)', color: 'var(--text-on-accent)' }}
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {snapshotQuery.isLoading ? (
        <main className="max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-16 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Loading live match centre…
        </main>
      ) : snapshotQuery.isError || !liveSnapshot ? (
        <main className="max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-16 text-center space-y-3">
          <p className="text-sm" style={{ color: 'var(--accent-crimson)' }}>
            Unable to connect to the match server.
          </p>
          <button
            type="button"
            onClick={() => void snapshotQuery.refetch()}
            className="min-h-[44px] px-5 rounded-sm text-sm font-semibold"
            style={{ backgroundColor: 'var(--accent-forest)', color: 'var(--text-on-accent)' }}
          >
            Try again
          </button>
        </main>
      ) : (
        <>
          {/* Full-width Broadcast Scoreboard Band */}
          <ScoreboardHero match={liveSnapshot} />

          {/* Optional server-verified Admin control strip */}
          {user?.role === 'admin' && <AdminDrawer matchId={MATCH_ID} />}

          {/* Reconnection banner */}
          {connectionState === 'RECONNECTING' && (
            <div
              role="status"
              className="border-b px-4 py-2 text-center text-xs"
              style={{
                backgroundColor: 'var(--accent-ochre-soft)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--accent-ochre)',
              }}
            >
              Lost connection. Reconnecting and fetching any missed deliveries…
            </div>
          )}

          {/* Editorial Main Content */}
          <main className="flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 pt-5">
            {/* Desktop Layout: 8-col editorial content + 4-col interactive rail */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-8 min-w-0">
                <div
                  className="flex items-center gap-6 border-b mb-4"
                  style={{ borderColor: 'var(--border-hairline)' }}
                  role="tablist"
                  aria-label="Match view"
                >
                  {(
                    [
                      { id: 'commentary', label: 'Commentary' },
                      { id: 'scorecard', label: 'Scorecard' },
                      { id: 'analytics', label: 'Run Progression' },
                    ] as Array<{ id: MainTab; label: string }>
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={mainTab === t.id}
                      onClick={() => setMainTab(t.id)}
                      className="editorial-tab"
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {mainTab === 'commentary' && (
                  <BallFeed
                    balls={balls}
                    summaries={summaries}
                    cycleNumber={liveSnapshot.currentCycle}
                  />
                )}
                {mainTab === 'scorecard' && (
                  <ScorecardPanel match={liveSnapshot} balls={balls} />
                )}
                {mainTab === 'analytics' && (
                  <div className="space-y-6">
                    <RunWormChart
                      balls={balls}
                      cycleNumber={liveSnapshot.currentCycle}
                      maxOvers={liveSnapshot.maxOvers}
                      team1Label={team1Label}
                      team2Label={team2Label}
                    />
                    <ScorecardPanel match={liveSnapshot} balls={balls} />
                  </div>
                )}
              </div>

              <aside className="lg:col-span-4 min-w-0 sticky top-[68px]">
                <div className="ledger-panel">
                  <div
                    className="grid grid-cols-4 border-b px-2"
                    style={{ borderColor: 'var(--border-hairline)' }}
                    role="tablist"
                    aria-label="Fan features"
                  >
                    {(
                      [
                        { id: 'predict', label: 'Predict' },
                        { id: 'ranks', label: 'Ranks' },
                        { id: 'chat', label: 'Chat' },
                        { id: 'ask', label: 'Stats' },
                      ] as Array<{ id: RailTab; label: string }>
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={railTab === t.id}
                        onClick={() => setRailTab(t.id)}
                        className="editorial-tab text-center justify-center text-xs"
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="p-4">
                    {railTab === 'predict' && (
                      <PredictionsPanel matchId={MATCH_ID} onRequireAuth={() => setAuthOpen(true)} />
                    )}
                    {railTab === 'ranks' && <LeaderboardPanel matchId={MATCH_ID} />}
                    {railTab === 'chat' && (
                      <ChatPanel
                        matchId={MATCH_ID}
                        incomingMessages={incomingChat}
                        onRequireAuth={() => setAuthOpen(true)}
                      />
                    )}
                    {railTab === 'ask' && <AskPanel matchId={MATCH_ID} />}
                  </div>
                </div>
              </aside>
            </div>

            {/* Mobile Layout (< 1024px) */}
            <div className="lg:hidden space-y-5 pb-4">
              {mobileTab === 'live' && (
                <>
                  <RunWormChart
                    balls={balls}
                    cycleNumber={liveSnapshot.currentCycle}
                    maxOvers={liveSnapshot.maxOvers}
                    team1Label={team1Label}
                    team2Label={team2Label}
                  />
                  <BallFeed
                    balls={balls}
                    summaries={summaries}
                    cycleNumber={liveSnapshot.currentCycle}
                  />
                </>
              )}
              {mobileTab === 'card' && (
                <ScorecardPanel match={liveSnapshot} balls={balls} />
              )}
              {mobileTab === 'predict' && (
                <PredictionsPanel matchId={MATCH_ID} onRequireAuth={() => setAuthOpen(true)} />
              )}
              {mobileTab === 'ranks' && <LeaderboardPanel matchId={MATCH_ID} />}
              {mobileTab === 'chat' && (
                <ChatPanel
                  matchId={MATCH_ID}
                  incomingMessages={incomingChat}
                  onRequireAuth={() => setAuthOpen(true)}
                />
              )}
              {mobileTab === 'ask' && <AskPanel matchId={MATCH_ID} />}
            </div>
          </main>

          {/* Mobile Bottom Navigation */}
          <nav
            aria-label="Primary sections"
            className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="grid grid-cols-6">
              {mobileNav.map((item) => {
                const Icon = item.icon;
                const active = mobileTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMobileTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className="min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
                    style={{ color: active ? 'var(--accent-forest)' : 'var(--text-muted)' }}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </>
      )}

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
      <ProfileDrawer open={profileOpen} matchId={MATCH_ID} onClose={() => setProfileOpen(false)} />
    </div>
  );
}
