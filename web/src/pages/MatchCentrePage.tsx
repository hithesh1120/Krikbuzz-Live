import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, ClipboardList, MessageCircle, Moon, Sun, Target, User } from 'lucide-react';
import type { BallRecord, InningsSummaryRecord, MatchSnapshot } from '@krikbuzz/shared';
import { useAuth } from '../app/AuthContext';
import { useTheme } from '../app/ThemeContext';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { BrandLogo } from '../components/TeamBadge';
import { AuthModal } from '../features/auth/AuthModal';
import { ProfileDrawer } from '../features/auth/ProfileDrawer';
import { AskPanel } from '../features/assistant/AskPanel';
import { ChatPanel } from '../features/chat/ChatPanel';
import { LeaderboardPanel } from '../features/leaderboard/LeaderboardPanel';
import { AdminDrawer } from '../features/match/AdminDrawer';
import { BallFeed } from '../features/match/BallFeed';
import { OversPanel } from '../features/match/OversPanel';
import { SquadsPanel } from '../features/match/SquadsPanel';
import { StatsPanel } from '../features/match/StatsPanel';
import { PredictionsPanel } from '../features/predictions/PredictionsPanel';
import { ScorecardPanel } from '../features/scorecard/ScorecardPanel';
import { LiveSummaryMatrix } from '../features/scoreboard/LiveSummaryMatrix';
import { MatchHighlightsStrip } from '../features/scoreboard/MatchHighlightsStrip';
import { RunWormChart } from '../features/scoreboard/RunWormChart';
import { ScoreboardHero } from '../features/scoreboard/ScoreboardHero';
import { useMatchSocket, type WsAnyEvent, type WsBallEvent } from '../hooks/useMatchSocket';
import { api, type ChatMessageItem } from '../lib/api';

type MainTab = 'live' | 'scorecard' | 'overs' | 'stats' | 'squads';
type RailTab = 'predict' | 'ranks' | 'chat' | 'ask';
type MobileTab = 'live' | 'scorecard' | 'overs' | 'stats' | 'squads' | 'predict' | 'ranks' | 'chat' | 'ask';

const MATCH_ID = 'demo';

function MatchSkeleton() {
  return (
    <main className="max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-6 space-y-4" aria-label="Loading match centre">
      <div className="card p-5 space-y-3 animate-pulse">
        <div className="h-3 w-48 rounded" style={{ backgroundColor: 'var(--bg-muted)' }} />
        <div className="h-7 w-72 max-w-full rounded" style={{ backgroundColor: 'var(--bg-muted)' }} />
        <div className="h-7 w-60 max-w-full rounded" style={{ backgroundColor: 'var(--bg-muted)' }} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          <div className="card h-36 animate-pulse" style={{ backgroundColor: 'var(--bg-card)' }} />
          <div className="card h-64 animate-pulse" style={{ backgroundColor: 'var(--bg-card)' }} />
        </div>
        <div className="hidden lg:block lg:col-span-4">
          <div className="card h-80 animate-pulse" style={{ backgroundColor: 'var(--bg-card)' }} />
        </div>
      </div>
    </main>
  );
}

export function MatchCentrePage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const qc = useQueryClient();

  const [mainTab, setMainTab] = useState<MainTab>('live');
  const [railTab, setRailTab] = useState<RailTab>('predict');
  const [mobileTab, setMobileTab] = useState<MobileTab>('live');
  const [authOpen, setAuthOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [balls, setBalls] = useState<BallRecord[]>([]);
  const [summaries, setSummaries] = useState<InningsSummaryRecord[]>([]);
  const [incomingChat, setIncomingChat] = useState<ChatMessageItem[]>([]);
  const [liveSnapshot, setLiveSnapshot] = useState<MatchSnapshot | null>(null);
  const [lastBall, setLastBall] = useState<BallRecord | null>(null);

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
    const tail = snapshotQuery.data.recentBalls[snapshotQuery.data.recentBalls.length - 1];
    if (tail) setLastBall(tail);
  }, [snapshotQuery.data]);

  const handleBall = useCallback(
    (evt: WsBallEvent) => {
      setLastBall(evt.ball);
      setBalls((prev) => {
        const base =
          prev.length > 0 && prev[prev.length - 1]!.cycleNumber !== evt.cycleNumber ? [] : prev;
        if (base.some((b) => b.seq === evt.seq)) return base;
        return [...base, evt.ball];
      });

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
            b.seq === evt.seq ? { ...b, commentaryText: evt.text as string, commentarySource: 'ai' } : b,
          ),
        );
      } else if (evt.type === 'chat' && evt.message) {
        setIncomingChat((prev) => [...prev.slice(-30), evt.message as ChatMessageItem]);
      } else if (evt.type === 'leaderboard' || evt.type === 'prediction_scored') {
        void qc.invalidateQueries({ queryKey: ['leaderboard', MATCH_ID] });
        void qc.invalidateQueries({ queryKey: ['predictions', MATCH_ID] });
      } else if (evt.type === 'innings_summary' && evt.summary) {
        const sum = evt.summary as InningsSummaryRecord;
        setSummaries((prev) => {
          const filtered = prev.filter((s) => !(s.cycleNumber === sum.cycleNumber && s.innings === sum.innings));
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

  const activeInn =
    liveSnapshot && liveSnapshot.currentInnings === 2 && liveSnapshot.state.innings2
      ? liveSnapshot.state.innings2
      : liveSnapshot?.state.innings1;

  const team1Label = liveSnapshot?.state.innings1.battingTeamId ?? 'DCB';
  const team2Label =
    liveSnapshot?.state.innings2?.battingTeamId ?? liveSnapshot?.state.innings1.bowlingTeamId ?? 'MRM';

  const mainTabs: Array<{ id: MainTab; label: string }> = [
    { id: 'live', label: 'Live' },
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'overs', label: 'Overs' },
    { id: 'stats', label: 'Stats' },
    { id: 'squads', label: 'Squads' },
  ];

  const mobileTabs: Array<{ id: MobileTab; label: string }> = [
    { id: 'live', label: 'Live' },
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'predict', label: 'Predict' },
    { id: 'ranks', label: 'Ranks' },
    { id: 'chat', label: 'Chat' },
    { id: 'ask', label: 'Ask' },
    { id: 'overs', label: 'Overs' },
    { id: 'stats', label: 'Stats' },
    { id: 'squads', label: 'Squads' },
  ];

  const quickBottomNav: Array<{ id: MobileTab; label: string; icon: typeof Activity }> = [
    { id: 'live', label: 'Live', icon: Activity },
    { id: 'scorecard', label: 'Card', icon: ClipboardList },
    { id: 'predict', label: 'Predict', icon: Target },
    { id: 'chat', label: 'Chat', icon: MessageCircle },
  ];

  const jumpToScorecard = () => {
    setMainTab('scorecard');
    setMobileTab('scorecard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const jumpToPredict = () => {
    setRailTab('predict');
    setMobileTab('predict');
    if (window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col pb-16 lg:pb-0">
      {/* Top commercial navbar */}
      <header
        className="sticky top-0 z-30 border-b"
        style={{ backgroundColor: 'var(--bg-header)', borderColor: 'var(--border)' }}
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-5 min-w-0">
            <a href="/" className="no-underline shrink-0">
              <BrandLogo />
            </a>
            <div className="hidden sm:flex items-center">
              <ConnectionBadge state={connectionState} lastSeq={lastSeq} />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              className="min-w-[38px] min-h-[38px] rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className="min-h-[38px] px-3 rounded-lg border inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline max-w-[110px] truncate">{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="min-h-[38px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-text)' }}
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {snapshotQuery.isLoading ? (
        <MatchSkeleton />
      ) : snapshotQuery.isError || !liveSnapshot || !activeInn ? (
        <main className="max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-16 text-center space-y-3">
          <p className="text-sm" style={{ color: 'var(--danger)' }}>Could not load match data.</p>
          <button
            type="button"
            onClick={() => void snapshotQuery.refetch()}
            className="min-h-[42px] px-5 rounded-lg text-sm font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-text)' }}
          >
            Retry
          </button>
        </main>
      ) : (
        <>
          <ScoreboardHero match={liveSnapshot} lastBall={lastBall} connectionState={connectionState} lastSeq={lastSeq} />

          {/* Sticky Secondary Navigation Bar */}
          <nav
            aria-label="Match sections"
            className="sticky top-14 z-20 border-b"
            style={{ backgroundColor: 'var(--bg-header)', borderColor: 'var(--border)' }}
          >
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
              <div className="hidden lg:flex items-center gap-6" role="tablist">
                {mainTabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={mainTab === t.id}
                    onClick={() => setMainTab(t.id)}
                    className="tab-btn"
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex lg:hidden items-center gap-5 overflow-x-auto no-scrollbar" role="tablist">
                {mobileTabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={mobileTab === t.id}
                    onClick={() => setMobileTab(t.id)}
                    className="tab-btn"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </nav>

          {connectionState === 'RECONNECTING' && (
            <div
              role="status"
              className="border-b px-4 py-2 text-center text-xs font-medium"
              style={{ backgroundColor: 'var(--warning-soft)', borderColor: 'var(--border)', color: 'var(--warning)' }}
            >
              Lost connection. Reconnecting and fetching missed deliveries…
            </div>
          )}

          {user?.role === 'admin' && <AdminDrawer matchId={MATCH_ID} />}

          <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 pt-4 pb-8">
            {/* Desktop 8 / 4 layout */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 min-w-0 space-y-4">
                {mainTab === 'live' && (
                  <>
                    <LiveSummaryMatrix inn={activeInn} balls={balls} cycleNumber={liveSnapshot.currentCycle} />
                    <MatchHighlightsStrip
                      match={liveSnapshot}
                      balls={balls}
                      onJumpToScorecard={jumpToScorecard}
                      onJumpToPredict={jumpToPredict}
                    />
                    <BallFeed balls={balls} summaries={summaries} cycleNumber={liveSnapshot.currentCycle} />
                  </>
                )}
                {mainTab === 'scorecard' && <ScorecardPanel match={liveSnapshot} />}
                {mainTab === 'overs' && <OversPanel balls={balls} cycleNumber={liveSnapshot.currentCycle} />}
                {mainTab === 'stats' && (
                  <div className="space-y-4">
                    <RunWormChart
                      balls={balls}
                      cycleNumber={liveSnapshot.currentCycle}
                      maxOvers={liveSnapshot.maxOvers}
                      team1Label={team1Label}
                      team2Label={team2Label}
                    />
                    <StatsPanel match={liveSnapshot} balls={balls} />
                  </div>
                )}
                {mainTab === 'squads' && <SquadsPanel match={liveSnapshot} />}
              </div>

              <aside className="lg:col-span-4 min-w-0 sticky top-[116px]">
                <div className="card overflow-hidden">
                  <div
                    className="grid grid-cols-4 border-b px-2"
                    style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)' }}
                    role="tablist"
                    aria-label="Community and stats tools"
                  >
                    {(
                      [
                        { id: 'predict', label: 'Predict' },
                        { id: 'ranks', label: 'Ranks' },
                        { id: 'chat', label: 'Chat' },
                        { id: 'ask', label: 'Ask' },
                      ] as Array<{ id: RailTab; label: string }>
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={railTab === t.id}
                        onClick={() => setRailTab(t.id)}
                        className="tab-btn text-xs"
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="p-4">
                    {railTab === 'predict' && (
                      <PredictionsPanel
                        matchId={MATCH_ID}
                        onRequireAuth={() => setAuthOpen(true)}
                        onOpenProfile={() => setProfileOpen(true)}
                      />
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

            {/* Mobile single-column layout */}
            <div className="lg:hidden space-y-4">
              {mobileTab === 'live' && (
                <>
                  <LiveSummaryMatrix inn={activeInn} balls={balls} cycleNumber={liveSnapshot.currentCycle} />
                  <MatchHighlightsStrip
                    match={liveSnapshot}
                    balls={balls}
                    onJumpToScorecard={jumpToScorecard}
                    onJumpToPredict={jumpToPredict}
                  />
                  <BallFeed balls={balls} summaries={summaries} cycleNumber={liveSnapshot.currentCycle} />
                </>
              )}
              {mobileTab === 'scorecard' && <ScorecardPanel match={liveSnapshot} />}
              {mobileTab === 'overs' && <OversPanel balls={balls} cycleNumber={liveSnapshot.currentCycle} />}
              {mobileTab === 'stats' && (
                <div className="space-y-4">
                  <RunWormChart
                    balls={balls}
                    cycleNumber={liveSnapshot.currentCycle}
                    maxOvers={liveSnapshot.maxOvers}
                    team1Label={team1Label}
                    team2Label={team2Label}
                  />
                  <StatsPanel match={liveSnapshot} balls={balls} />
                </div>
              )}
              {mobileTab === 'squads' && <SquadsPanel match={liveSnapshot} />}
              {mobileTab === 'predict' && (
                <div className="card p-4">
                  <PredictionsPanel
                    matchId={MATCH_ID}
                    onRequireAuth={() => setAuthOpen(true)}
                    onOpenProfile={() => setProfileOpen(true)}
                  />
                </div>
              )}
              {mobileTab === 'ranks' && (
                <div className="card p-4">
                  <LeaderboardPanel matchId={MATCH_ID} />
                </div>
              )}
              {mobileTab === 'chat' && (
                <div className="card p-4">
                  <ChatPanel
                    matchId={MATCH_ID}
                    incomingMessages={incomingChat}
                    onRequireAuth={() => setAuthOpen(true)}
                  />
                </div>
              )}
              {mobileTab === 'ask' && (
                <div className="card p-4">
                  <AskPanel matchId={MATCH_ID} />
                </div>
              )}
            </div>
          </main>

          {/* Compact Product Footer */}
          <footer
            className="border-t py-5 px-4 sm:px-6 text-xs"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <strong style={{ color: 'var(--text-secondary)' }}>Krikbuzz Live</strong>
                {' '}· Simulated {liveSnapshot.maxOvers}-over exhibition match · Persisted in PostgreSQL
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {mainTabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setMainTab(t.id);
                      setMobileTab(t.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="hover:underline cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </footer>

          {/* Mobile Thumb-Reach Quick Bar */}
          <nav
            aria-label="Quick navigation"
            className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t"
            style={{ backgroundColor: 'var(--bg-header)', borderColor: 'var(--border)' }}
          >
            <div className="grid grid-cols-4">
              {quickBottomNav.map((item) => {
                const Icon = item.icon;
                const active = mobileTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMobileTab(item.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    aria-current={active ? 'page' : undefined}
                    className="min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer"
                    style={{ color: active ? 'var(--brand)' : 'var(--text-muted)' }}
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
