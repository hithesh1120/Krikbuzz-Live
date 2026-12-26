import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Bell,
  BellOff,
  ClipboardList,
  Download,
  Menu,
  MessageCircle,
  Moon,
  Sun,
  Target,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import type { BallRecord, InningsSummaryRecord, MatchSnapshot } from '@krikbuzz/shared';
import { useAuth } from '../app/AuthContext';
import { useTheme } from '../app/ThemeContext';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { BrandLogo } from '../components/TeamBadge';
import { AuthModal } from '../features/auth/AuthModal';
import { ProfileDrawer } from '../features/auth/ProfileDrawer';
import { AskPanel } from '../features/assistant/AskPanel';
import { ChatPanel } from '../features/chat/ChatPanel';
import { MatchesHubPanel } from '../features/fixtures/MatchesHubPanel';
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
import { usePwaAndPush } from '../hooks/usePwaAndPush';
import { api, type ChatMessageItem } from '../lib/api';

type MainTab = 'live' | 'scorecard' | 'overs' | 'stats' | 'squads' | 'matches';
type RailTab = 'predict' | 'ranks' | 'chat' | 'ask';
type MobileTab = 'live' | 'scorecard' | 'overs' | 'stats' | 'squads' | 'matches' | 'predict' | 'ranks' | 'chat' | 'ask';

const MATCH_ID = 'demo';

function MatchSkeleton() {
  return (
    <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-4" aria-label="Loading match centre">
      <div className="card p-5 space-y-3 animate-pulse">
        <div className="h-3 w-48 rounded" style={{ backgroundColor: 'var(--bg-muted)' }} />
        <div className="h-8 w-80 max-w-full rounded" style={{ backgroundColor: 'var(--bg-muted)' }} />
        <div className="h-5 w-60 max-w-full rounded" style={{ backgroundColor: 'var(--bg-muted)' }} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          <div className="card h-36 animate-pulse" style={{ backgroundColor: 'var(--bg-card)' }} />
          <div className="card h-64 animate-pulse" style={{ backgroundColor: 'var(--bg-card)' }} />
        </div>
        <div className="hidden lg:block lg:col-span-4">
          <div className="card h-[540px] animate-pulse" style={{ backgroundColor: 'var(--bg-card)' }} />
        </div>
      </div>
    </main>
  );
}

export function MatchCentrePage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const qc = useQueryClient();
  const pwa = usePwaAndPush(MATCH_ID);
  const { notifyWicket } = pwa;

  const [mainTab, setMainTab] = useState<MainTab>('live');
  const [railTab, setRailTab] = useState<RailTab>('predict');
  const [mobileTab, setMobileTab] = useState<MobileTab>('live');
  const [authOpen, setAuthOpen] = useState(false);
  const [authContext, setAuthContext] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadChat, setUnreadChat] = useState(0);

  const [balls, setBalls] = useState<BallRecord[]>([]);
  const [summaries, setSummaries] = useState<InningsSummaryRecord[]>([]);
  const [incomingChat, setIncomingChat] = useState<ChatMessageItem[]>([]);
  const [deletedChatEvent, setDeletedChatEvent] = useState<{ seq: number; messageId: string } | null>(null);
  const [clearedChatEvent, setClearedChatEvent] = useState(0);
  const [liveSnapshot, setLiveSnapshot] = useState<MatchSnapshot | null>(null);
  const [lastBall, setLastBall] = useState<BallRecord | null>(null);

  const openAuth = useCallback((message?: string) => {
    setAuthContext(message ?? null);
    setAuthOpen(true);
  }, []);

  useEffect(() => {
    if (user?.role !== 'admin') setAdminOpen(false);
  }, [user?.role]);

  useEffect(() => {
    if (railTab === 'chat' || mobileTab === 'chat') {
      setUnreadChat(0);
    }
  }, [railTab, mobileTab]);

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

      if (evt.ball.isWicket) {
        notifyWicket(
          `WICKET! ${evt.scoreSnapshot.battingTeamId} ${evt.scoreSnapshot.runs}/${evt.scoreSnapshot.wickets}`,
          `${evt.ball.bowlerName} to ${evt.ball.strikerName}, ${evt.ball.commentaryText}`,
        );
      }

      void api.getMatch(MATCH_ID).then((fresh) => {
        setLiveSnapshot(fresh);
        setSummaries(fresh.inningsSummaries);
      });

      if (evt.ball.ballInOver === 6) {
        void qc.invalidateQueries({ queryKey: ['predictions', MATCH_ID] });
      }
    },
    [notifyWicket, qc],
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
        setUnreadChat((c) => c + 1);
      } else if (evt.type === 'chat_deleted' && typeof evt.messageId === 'string') {
        const deletedId = evt.messageId;
        setIncomingChat((prev) => prev.filter((m) => m.id !== deletedId));
        setDeletedChatEvent((prev) => ({ seq: (prev?.seq ?? 0) + 1, messageId: deletedId }));
      } else if (evt.type === 'chat_cleared') {
        setIncomingChat([]);
        setClearedChatEvent((c) => c + 1);
        setUnreadChat(0);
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

  const { connectionState, lastSeq, latencyMs } = useMatchSocket({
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
  const openPredictOver = liveSnapshot?.predictionTarget?.over ?? null;

  const mainTabs: Array<{ id: MainTab; label: string }> = [
    { id: 'live', label: 'Live' },
    { id: 'matches', label: 'Matches' },
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'overs', label: 'Overs' },
    { id: 'stats', label: 'Stats' },
    { id: 'squads', label: 'Squads' },
  ];

  const mobileTabs: Array<{ id: MobileTab; label: string }> = [
    { id: 'live', label: 'Live' },
    { id: 'matches', label: 'Matches' },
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

  const showPwaBadge = !pwa.isOnline || pwa.canInstall;

  const selectMobileTab = (id: MobileTab) => {
    setMobileTab(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col pb-mobile-nav">
      {/* Top Navigation Bar (h-14 sticky with backdrop blur & hairline border) */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{ backgroundColor: 'var(--bg-header)', borderColor: 'var(--border)' }}
      >
        <div className="max-w-7xl mx-auto px-2.5 min-[380px]:px-3.5 sm:px-6 h-14 flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Left: Logo + Telemetry Pill */}
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <a href="/" className="no-underline shrink-0 focus-visible:ring-2 rounded-md">
              <BrandLogo />
            </a>
            <div className="hidden sm:flex items-center">
              <ConnectionBadge state={connectionState} lastSeq={lastSeq} latencyMs={latencyMs} />
            </div>
          </div>

          {/* Right: Alerts, Conditional PWA Badge, Theme Toggle, Auth / User Pill */}
          <div className="flex items-center gap-1 min-[380px]:gap-1.5 sm:gap-2 shrink-0">
            {showPwaBadge && (
              pwa.isOnline && pwa.canInstall ? (
                <button
                  type="button"
                  onClick={() => void pwa.promptInstall()}
                  aria-label="Install Krikbuzz Live app"
                  title="Install Krikbuzz Live for offline scorecard access"
                  className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9 md:w-auto md:px-2.5 rounded-lg border inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer focus-visible:ring-2"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--bg-muted)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden md:inline">Install</span>
                </button>
              ) : (
                <span
                  title="Offline scorecard cached on this device"
                  className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9 md:w-auto md:px-2.5 rounded-lg border inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap"
                  style={{
                    borderColor: 'rgba(220, 38, 38, 0.35)',
                    backgroundColor: 'var(--danger-soft)',
                    color: 'var(--danger)',
                  }}
                >
                  <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden md:inline">Offline scorecard cached</span>
                </span>
              )
            )}

            {/* Wicket Alerts Bell Toggle */}
            <button
              type="button"
              onClick={() => void pwa.togglePush()}
              disabled={pwa.pushBusy}
              aria-pressed={pwa.pushEnabled}
              aria-label={pwa.pushEnabled ? 'Disable wicket alerts' : 'Enable wicket alerts'}
              title={
                pwa.pushDenied
                  ? 'Notifications blocked in browser settings'
                  : pwa.pushEnabled
                    ? 'Wicket alerts enabled'
                    : 'Enable Web Push wicket alerts'
              }
              className="relative h-8 w-8 min-[380px]:h-9 min-[380px]:w-9 sm:w-auto sm:px-2.5 rounded-lg border inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 focus-visible:ring-2"
              style={{
                borderColor: pwa.pushEnabled ? 'rgba(16, 185, 129, 0.4)' : 'var(--border)',
                backgroundColor: pwa.pushEnabled ? 'var(--brand-soft)' : 'transparent',
                color: pwa.pushEnabled ? 'var(--brand)' : 'var(--text-secondary)',
              }}
            >
              {pwa.pushDenied ? (
                <BellOff className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Alerts</span>
              {pwa.pushEnabled && (
                <span
                  className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: '#10b981' }}
                  aria-hidden="true"
                />
              )}
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer focus-visible:ring-2"
              style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {/* Auth / Role Menu */}
            {user ? (
              <div
                className="h-8 min-[380px]:h-9 rounded-lg border inline-flex items-center overflow-hidden shrink-0"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-muted)' }}
              >
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  aria-label="Open profile and prediction history"
                  className="h-full px-2 sm:px-2.5 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer hover:bg-[var(--bg-hover)] focus-visible:ring-2"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline max-w-[96px] truncate">{user.name}</span>
                </button>
                {user.role === 'admin' ? (
                  <button
                    type="button"
                    onClick={() => setAdminOpen((v) => !v)}
                    aria-expanded={adminOpen}
                    aria-label="Toggle admin simulator controls"
                    title="Open Admin Simulator Controls"
                    className="h-full px-1.5 sm:px-2 border-l text-[9.5px] sm:text-[10px] font-mono font-bold uppercase tracking-wider cursor-pointer focus-visible:ring-2"
                    style={{
                      borderColor: 'var(--border)',
                      backgroundColor: adminOpen ? 'var(--ball-six-bg)' : 'var(--warning-soft)',
                      color: adminOpen ? '#020617' : 'var(--warning)',
                    }}
                  >
                    ADMIN
                  </button>
                ) : (
                  <span
                    className="h-full px-1.5 sm:px-2 border-l inline-flex items-center text-[9.5px] sm:text-[10px] font-mono font-bold uppercase tracking-wider"
                    style={{
                      borderColor: 'var(--border)',
                      color: 'var(--brand)',
                    }}
                  >
                    FAN
                  </span>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuth()}
                className="btn-brand h-8 min-[380px]:h-9 px-2.5 sm:px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer focus-visible:ring-2"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Subtle Push/PWA Toast */}
      {pwa.toast && (
        <div className="fixed top-16 left-3 right-3 sm:left-auto sm:right-4 z-50 sm:max-w-xs">
          <div
            role="status"
            className="card px-3 py-2 flex items-center gap-2 text-xs font-medium shadow-lg"
            style={{
              backgroundColor: pwa.toast.kind === 'ok' ? 'var(--bg-card)' : 'var(--warning-soft)',
              borderColor: pwa.toast.kind === 'ok' ? 'var(--brand)' : 'var(--ball-extra-border)',
              color: pwa.toast.kind === 'ok' ? 'var(--text-primary)' : 'var(--warning)',
            }}
          >
            <span className="flex-1">{pwa.toast.text}</span>
            <button
              type="button"
              onClick={pwa.dismissToast}
              aria-label="Dismiss notification"
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {snapshotQuery.isLoading ? (
        <MatchSkeleton />
      ) : snapshotQuery.isError || !liveSnapshot || !activeInn ? (
        <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-16 text-center space-y-3">
          <p className="text-sm" style={{ color: 'var(--danger)' }}>
            Could not load match data.
          </p>
          <button
            type="button"
            onClick={() => void snapshotQuery.refetch()}
            className="btn-brand min-h-[42px] px-5 rounded-lg text-sm font-semibold cursor-pointer"
          >
            Retry
          </button>
        </main>
      ) : (
        <>
          <ScoreboardHero
            match={liveSnapshot}
            lastBall={lastBall}
            connectionState={connectionState}
            lastSeq={lastSeq}
            latencyMs={latencyMs}
          />

          {/* Sticky Secondary Navigation Bar */}
          <nav
            aria-label="Match sections"
            className="sticky top-14 z-20 border-b backdrop-blur-md"
            style={{ backgroundColor: 'var(--bg-header)', borderColor: 'var(--border)' }}
          >
            <div className="max-w-7xl mx-auto px-3 sm:px-6">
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

              <div className="relative lg:hidden">
                <div className="flex items-center gap-4 sm:gap-5 md:gap-7 overflow-x-auto no-scrollbar pr-6 md:pr-0" role="tablist">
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
                <div
                  aria-hidden="true"
                  className="pointer-events-none md:hidden absolute top-0 right-0 bottom-0 w-7"
                  style={{
                    background: 'linear-gradient(to right, transparent, var(--bg-header))',
                  }}
                />
              </div>
            </div>
          </nav>

          {connectionState === 'RECONNECTING' && (
            <div
              role="status"
              className="border-b px-4 py-1.5 text-center text-xs font-medium"
              style={{
                backgroundColor: 'var(--warning-soft)',
                borderColor: 'var(--border)',
                color: 'var(--warning)',
              }}
            >
              Lost connection. Reconnecting and fetching missed deliveries…
            </div>
          )}

          {user?.role === 'admin' && (
            <AdminDrawer
              matchId={MATCH_ID}
              open={adminOpen}
              onClose={() => setAdminOpen(false)}
              onOpenMatches={() => {
                setMainTab('matches');
                setMobileTab('matches');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 pt-3.5 sm:pt-4 pb-6 sm:pb-8">
            {/* Desktop 8 / 4 Cockpit */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 min-w-0 space-y-3.5">
                {mainTab === 'live' && (
                  <>
                    <LiveSummaryMatrix
                      inn={activeInn}
                      balls={balls}
                      cycleNumber={liveSnapshot.currentCycle}
                    />
                    <MatchHighlightsStrip
                      match={liveSnapshot}
                      balls={balls}
                      onJumpToScorecard={jumpToScorecard}
                      onJumpToPredict={jumpToPredict}
                    />
                    <BallFeed
                      balls={balls}
                      summaries={summaries}
                      cycleNumber={liveSnapshot.currentCycle}
                    />
                  </>
                )}
                {mainTab === 'scorecard' && (
                  <ScorecardPanel match={liveSnapshot} summaries={summaries} />
                )}
                {mainTab === 'overs' && (
                  <OversPanel balls={balls} cycleNumber={liveSnapshot.currentCycle} />
                )}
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
                {mainTab === 'matches' && (
                  <MatchesHubPanel
                    liveMatch={liveSnapshot}
                    onWatchLive={() => {
                      setMainTab('live');
                      setMobileTab('live');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                )}
              </div>

              {/* Sticky Right Interactive Match Panel */}
              <aside className="lg:col-span-4 min-w-0 lg:sticky lg:top-[112px]">
                <div className="card overflow-hidden min-h-[420px] lg:max-h-[calc(100vh-8rem)] lg:h-[min(560px,calc(100vh-18rem))] flex flex-col">
                  <div
                    className="grid grid-cols-4 border-b px-1.5 shrink-0"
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
                    ).map((t) => {
                      const showChatDot = t.id === 'chat' && railTab !== 'chat' && unreadChat > 0;
                      const showPredictPill = t.id === 'predict' && openPredictOver !== null;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          role="tab"
                          aria-selected={railTab === t.id}
                          onClick={() => setRailTab(t.id)}
                          className="tab-btn text-xs"
                        >
                          <span>{t.label}</span>
                          {showPredictPill && (
                            <span
                              className="font-mono text-[9px] font-bold px-1 rounded"
                              style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand)' }}
                            >
                              O{openPredictOver}
                            </span>
                          )}
                          {showChatDot && (
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: 'var(--danger)' }}
                              aria-label="Unread messages"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div
                    className={`p-4 flex-1 min-h-0 flex flex-col ${
                      railTab === 'ask' || railTab === 'chat'
                        ? 'overflow-hidden'
                        : 'overflow-y-auto slim-scroll'
                    }`}
                  >
                    {railTab === 'predict' && (
                      <PredictionsPanel
                        matchId={MATCH_ID}
                        onRequireAuth={openAuth}
                        onOpenProfile={() => setProfileOpen(true)}
                        onJumpToRanks={() => setRailTab('ranks')}
                      />
                    )}
                    {railTab === 'ranks' && <LeaderboardPanel matchId={MATCH_ID} />}
                    {railTab === 'chat' && (
                      <ChatPanel
                        matchId={MATCH_ID}
                        incomingMessages={incomingChat}
                        deletedEvent={deletedChatEvent}
                        clearedEvent={clearedChatEvent}
                        onRequireAuth={openAuth}
                      />
                    )}
                    {railTab === 'ask' && (
                      <AskPanel matchId={MATCH_ID} cycleNumber={liveSnapshot.currentCycle} />
                    )}
                  </div>
                </div>
              </aside>
            </div>

            {/* Mobile Single-Column Layout */}
            <div className="lg:hidden space-y-3.5">
              {mobileTab === 'live' && (
                <>
                  <LiveSummaryMatrix
                    inn={activeInn}
                    balls={balls}
                    cycleNumber={liveSnapshot.currentCycle}
                  />
                  <MatchHighlightsStrip
                    match={liveSnapshot}
                    balls={balls}
                    onJumpToScorecard={jumpToScorecard}
                    onJumpToPredict={jumpToPredict}
                  />
                  <BallFeed
                    balls={balls}
                    summaries={summaries}
                    cycleNumber={liveSnapshot.currentCycle}
                  />
                </>
              )}
              {mobileTab === 'scorecard' && (
                <ScorecardPanel match={liveSnapshot} summaries={summaries} />
              )}
              {mobileTab === 'overs' && (
                <OversPanel balls={balls} cycleNumber={liveSnapshot.currentCycle} />
              )}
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
              {mobileTab === 'matches' && (
                <MatchesHubPanel
                  liveMatch={liveSnapshot}
                  onWatchLive={() => selectMobileTab('live')}
                />
              )}
              {mobileTab === 'predict' && (
                <div className="card p-4">
                  <PredictionsPanel
                    matchId={MATCH_ID}
                    onRequireAuth={openAuth}
                    onOpenProfile={() => setProfileOpen(true)}
                    onJumpToRanks={() => setMobileTab('ranks')}
                  />
                </div>
              )}
              {mobileTab === 'ranks' && (
                <div className="card p-4">
                  <LeaderboardPanel matchId={MATCH_ID} />
                </div>
              )}
              {mobileTab === 'chat' && (
                <div className="card p-3 sm:p-4 flex flex-col overflow-hidden">
                  <ChatPanel
                    matchId={MATCH_ID}
                    incomingMessages={incomingChat}
                    deletedEvent={deletedChatEvent}
                    clearedEvent={clearedChatEvent}
                    onRequireAuth={openAuth}
                  />
                </div>
              )}
              {mobileTab === 'ask' && (
                <div className="card p-3 sm:p-4 flex flex-col overflow-hidden">
                  <AskPanel matchId={MATCH_ID} cycleNumber={liveSnapshot.currentCycle} />
                </div>
              )}
            </div>
          </main>

          {/* Compact Footer */}
          <footer
            className="border-t py-4 px-4 sm:px-6 text-xs"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <strong style={{ color: 'var(--text-secondary)' }}>Krikbuzz Live</strong>
                {' '}· Live T{liveSnapshot.maxOvers} Match Centre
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

          {/* Mobile Slide-up All-Sections Menu */}
          {mobileMenuOpen && (
            <div
              className="lg:hidden fixed inset-0 z-40 flex items-end"
              style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
              role="dialog"
              aria-modal="true"
              aria-label="All match sections"
              onClick={(e) => {
                if (e.target === e.currentTarget) setMobileMenuOpen(false);
              }}
            >
              <div
                className="w-full rounded-t-2xl border-t p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] max-h-[82dvh] overflow-y-auto space-y-4"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border)' }}>
                  <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    All Sections
                  </h2>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close menu"
                    className="h-9 w-9 rounded-lg border flex items-center justify-center cursor-pointer"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {mobileTabs.map((t) => {
                    const active = mobileTab === t.id;
                    const showPredictPill = t.id === 'predict' && openPredictOver !== null;
                    const showChatDot = t.id === 'chat' && mobileTab !== 'chat' && unreadChat > 0;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => selectMobileTab(t.id)}
                        className="relative min-h-[44px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--brand-soft)',
                                borderColor: 'var(--brand)',
                                color: 'var(--brand)',
                              }
                            : {
                                backgroundColor: 'var(--bg-muted)',
                                borderColor: 'var(--border)',
                                color: 'var(--text-primary)',
                              }
                        }
                      >
                        <span>{t.label}</span>
                        {showPredictPill && (
                          <span
                            className="font-mono text-[9px] font-bold px-1 rounded"
                            style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand)' }}
                          >
                            O{openPredictOver}
                          </span>
                        )}
                        {showChatDot && (
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: 'var(--danger)' }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 border-t flex flex-wrap items-center gap-2 text-xs" style={{ borderColor: 'var(--border)' }}>
                  <button
                    type="button"
                    onClick={() => {
                      toggleTheme();
                    }}
                    className="min-h-[40px] px-3 rounded-lg border inline-flex items-center gap-1.5 font-semibold cursor-pointer"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-muted)', color: 'var(--text-primary)' }}
                  >
                    {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                    {theme === 'light' ? 'Dark mode' : 'Light mode'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void pwa.togglePush();
                    }}
                    disabled={pwa.pushBusy}
                    className="min-h-[40px] px-3 rounded-lg border inline-flex items-center gap-1.5 font-semibold cursor-pointer disabled:opacity-50"
                    style={{
                      borderColor: pwa.pushEnabled ? 'rgba(16, 185, 129, 0.4)' : 'var(--border)',
                      backgroundColor: pwa.pushEnabled ? 'var(--brand-soft)' : 'var(--bg-muted)',
                      color: pwa.pushEnabled ? 'var(--brand)' : 'var(--text-primary)',
                    }}
                  >
                    {pwa.pushDenied ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                    {pwa.pushEnabled ? 'Alerts ON' : 'Wicket alerts'}
                  </button>
                  {user ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setProfileOpen(true);
                      }}
                      className="min-h-[40px] px-3 rounded-lg border inline-flex items-center gap-1.5 font-semibold cursor-pointer"
                      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-muted)', color: 'var(--text-primary)' }}
                    >
                      <User className="w-3.5 h-3.5" />
                      {user.name}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        openAuth();
                      }}
                      className="btn-brand min-h-[40px] px-3.5 rounded-lg font-semibold cursor-pointer"
                    >
                      Sign in
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Mobile Thumb-Reach Quick Bar */}
          <nav
            aria-label="Quick navigation"
            className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t backdrop-blur-md safe-bottom"
            style={{ backgroundColor: 'var(--bg-header)', borderColor: 'var(--border)' }}
          >
            <div className="grid grid-cols-5">
              {quickBottomNav.map((item) => {
                const Icon = item.icon;
                const active = !mobileMenuOpen && mobileTab === item.id;
                const showDot = item.id === 'chat' && mobileTab !== 'chat' && unreadChat > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectMobileTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className="relative min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer"
                    style={{ color: active ? 'var(--brand)' : 'var(--text-muted)' }}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    <span>{item.label}</span>
                    {showDot && (
                      <span
                        className="absolute top-2 right-[26%] w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: 'var(--danger)' }}
                      />
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-expanded={mobileMenuOpen}
                aria-label="Open all sections menu"
                className="relative min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer"
                style={{
                  color:
                    mobileMenuOpen || !quickBottomNav.some((q) => q.id === mobileTab)
                      ? 'var(--brand)'
                      : 'var(--text-muted)',
                }}
              >
                <Menu className="w-4 h-4" aria-hidden="true" />
                <span>More</span>
              </button>
            </div>
          </nav>
        </>
      )}

      <AuthModal
        open={authOpen}
        contextMessage={authContext}
        onClose={() => {
          setAuthOpen(false);
          setAuthContext(null);
        }}
      />
      <ProfileDrawer open={profileOpen} matchId={MATCH_ID} onClose={() => setProfileOpen(false)} />
    </div>
  );
}
