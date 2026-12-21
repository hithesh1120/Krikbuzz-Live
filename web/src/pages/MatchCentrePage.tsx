import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ClipboardList,
  LogOut,
  MessageCircle,
  MessageSquareText,
  Moon,
  Sun,
  Target,
  Trophy,
  User,
} from 'lucide-react';
import type { BallRecord, InningsSummaryRecord, MatchSnapshot } from '@krikbuzz/shared';
import { useAuth } from '../app/AuthContext';
import { useTheme } from '../app/ThemeContext';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { AuthModal } from '../features/auth/AuthModal';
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

type MobileTab = 'live' | 'scorecard' | 'predict' | 'ranks' | 'chat' | 'ask';
type SideTab = 'predict' | 'ranks' | 'chat' | 'ask';

const MATCH_ID = 'demo';

export function MatchCentrePage() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const qc = useQueryClient();

  const [mobileTab, setMobileTab] = useState<MobileTab>('live');
  const [sideTab, setSideTab] = useState<SideTab>('predict');
  const [mainTab, setMainTab] = useState<'live' | 'scorecard'>('live');
  const [authOpen, setAuthOpen] = useState(false);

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
        if (prev.some((b) => b.seq === evt.seq)) return prev;
        return [...prev, evt.ball].slice(-80);
      });

      // Refresh full snapshot when over completes, wicket falls, innings ends, or cycle rolls over
      if (evt.ball.isWicket || evt.ball.ballInOver === 6 || evt.ball.scoreSnapshot.legalBalls === 0) {
        void api.getMatch(MATCH_ID).then((fresh) => {
          setLiveSnapshot(fresh);
          setSummaries(fresh.inningsSummaries);
        });
      } else {
        setLiveSnapshot((prev) => {
          if (!prev) return prev;
          const snap = evt.scoreSnapshot;
          const targetInningsKey = snap.innings === 1 ? 'innings1' : 'innings2';
          const prevInn = prev.state[targetInningsKey];
          if (!prevInn) return prev;
          return {
            ...prev,
            lastSeq: evt.seq,
            currentCycle: snap.cycleNumber,
            currentInnings: snap.innings,
            scoreSnapshot: snap,
            state: {
              ...prev.state,
              [targetInningsKey]: {
                ...prevInn,
                runs: snap.runs,
                wickets: snap.wickets,
                legalBalls: snap.legalBalls,
                overs: snap.overs,
                runRate: snap.runRate,
                requiredRunRate: snap.requiredRunRate,
                isFreeHit: snap.isFreeHit,
                extras: snap.extras,
                strikerId: snap.strikerId,
                nonStrikerId: snap.nonStrikerId,
                bowlerId: snap.bowlerId,
              },
            },
          };
        });
      }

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

  const navItems: Array<{ id: MobileTab; label: string; icon: typeof Activity }> = [
    { id: 'live', label: 'Live', icon: Activity },
    { id: 'scorecard', label: 'Card', icon: ClipboardList },
    { id: 'predict', label: 'Predict', icon: Target },
    { id: 'ranks', label: 'Ranks', icon: Trophy },
    { id: 'chat', label: 'Chat', icon: MessageCircle },
    { id: 'ask', label: 'Ask', icon: MessageSquareText },
  ];

  return (
    <div className="min-h-screen pb-20 lg:pb-8 flex flex-col">
      {/* Top Broadcast Header */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-sm"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wider shrink-0">
              Krikbuzz <span style={{ color: 'var(--accent-turf)' }}>Live</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <ConnectionBadge state={connectionState} lastSeq={lastSeq} />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="min-w-[40px] min-h-[40px] rounded-lg border flex items-center justify-center"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                title={`Signed in as ${user.name} (${user.role})`}
                className="min-h-[40px] px-2.5 rounded-lg border inline-flex items-center gap-1.5 text-xs font-semibold"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                <span className="hidden sm:inline max-w-[100px] truncate">{user.name}</span>
                <LogOut className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="min-h-[40px] px-3 rounded-lg text-xs font-bold uppercase tracking-wide inline-flex items-center gap-1.5"
                style={{ backgroundColor: 'var(--accent-turf)', color: 'var(--text-on-accent)' }}
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 pt-4">
        {snapshotQuery.isLoading ? (
          <div className="surface-card rounded-xl p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            Connecting to live demo match…
          </div>
        ) : snapshotQuery.isError || !liveSnapshot ? (
          <div className="surface-card rounded-xl p-8 text-center space-y-3">
            <p className="text-sm" style={{ color: 'var(--accent-crimson)' }}>
              Could not reach the match centre server.
            </p>
            <button
              type="button"
              onClick={() => void snapshotQuery.refetch()}
              className="min-h-[44px] px-5 rounded-lg text-xs font-bold uppercase"
              style={{ backgroundColor: 'var(--accent-turf)', color: 'var(--text-on-accent)' }}
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {connectionState === 'RECONNECTING' && (
              <div
                role="status"
                className="mb-3 rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: 'var(--accent-amber)',
                  backgroundColor: 'var(--accent-amber-soft)',
                  color: 'var(--accent-amber)',
                }}
              >
                Lost signal. Reconnecting and fetching any balls you missed…
              </div>
            )}

            {/* Desktop Broadcast Cockpit (>= 1024px) */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 space-y-4">
                <ScoreboardHero match={liveSnapshot} />
                {user?.role === 'admin' && <AdminDrawer matchId={MATCH_ID} />}

                <div className="flex gap-1 p-1 rounded-lg surface-card w-fit">
                  <button
                    type="button"
                    onClick={() => setMainTab('live')}
                    className="min-h-[38px] px-4 rounded-md text-xs font-bold uppercase tracking-wider"
                    style={
                      mainTab === 'live'
                        ? { backgroundColor: 'var(--accent-turf)', color: 'var(--text-on-accent)' }
                        : { color: 'var(--text-muted)' }
                    }
                  >
                    Live Feed
                  </button>
                  <button
                    type="button"
                    onClick={() => setMainTab('scorecard')}
                    className="min-h-[38px] px-4 rounded-md text-xs font-bold uppercase tracking-wider"
                    style={
                      mainTab === 'scorecard'
                        ? { backgroundColor: 'var(--accent-turf)', color: 'var(--text-on-accent)' }
                        : { color: 'var(--text-muted)' }
                    }
                  >
                    Scorecard
                  </button>
                </div>

                {mainTab === 'live' ? (
                  <>
                    <RunWormChart
                      balls={balls}
                      cycleNumber={liveSnapshot.currentCycle}
                      maxOvers={liveSnapshot.maxOvers}
                    />
                    <BallFeed balls={balls} summaries={summaries} />
                  </>
                ) : (
                  <ScorecardPanel match={liveSnapshot} />
                )}
              </div>

              <div className="lg:col-span-5 space-y-4 sticky top-[72px]">
                <div className="grid grid-cols-4 gap-1 p-1 rounded-lg surface-card">
                  {(['predict', 'ranks', 'chat', 'ask'] as SideTab[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setSideTab(tab)}
                      className="min-h-[40px] rounded-md text-[11px] font-bold uppercase tracking-wider"
                      style={
                        sideTab === tab
                          ? { backgroundColor: 'var(--accent-turf)', color: 'var(--text-on-accent)' }
                          : { color: 'var(--text-muted)' }
                      }
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                {sideTab === 'predict' && (
                  <PredictionsPanel matchId={MATCH_ID} onRequireAuth={() => setAuthOpen(true)} />
                )}
                {sideTab === 'ranks' && <LeaderboardPanel matchId={MATCH_ID} />}
                {sideTab === 'chat' && (
                  <ChatPanel
                    matchId={MATCH_ID}
                    incomingMessages={incomingChat}
                    onRequireAuth={() => setAuthOpen(true)}
                  />
                )}
                {sideTab === 'ask' && <AskPanel matchId={MATCH_ID} />}
              </div>
            </div>

            {/* Mobile-First View (< 1024px) */}
            <div className="lg:hidden space-y-3">
              <ScoreboardHero match={liveSnapshot} />
              {user?.role === 'admin' && mobileTab === 'live' && <AdminDrawer matchId={MATCH_ID} />}

              {mobileTab === 'live' && (
                <>
                  <RunWormChart
                    balls={balls}
                    cycleNumber={liveSnapshot.currentCycle}
                    maxOvers={liveSnapshot.maxOvers}
                  />
                  <BallFeed balls={balls} summaries={summaries} />
                </>
              )}
              {mobileTab === 'scorecard' && <ScorecardPanel match={liveSnapshot} />}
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
          </>
        )}
      </main>

      {/* Mobile Bottom Thumb-Reach Navigation */}
      <nav
        aria-label="Primary sections"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="grid grid-cols-6">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = mobileTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMobileTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className="min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
                style={{ color: active ? 'var(--accent-turf)' : 'var(--text-muted)' }}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}
