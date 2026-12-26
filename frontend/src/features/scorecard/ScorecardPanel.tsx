import { useState } from 'react';
import type { InningsState, InningsSummaryRecord, MatchSnapshot, PlayerRecord } from '@krikbuzz/shared';
import { InningsSummaryBanner } from '../match/BallFeed';

interface ScorecardPanelProps {
  match: MatchSnapshot;
  summaries?: InningsSummaryRecord[];
}

function InningsTable({
  inn,
  squad,
}: {
  inn: InningsState;
  squad: PlayerRecord[];
}) {
  const batters = Object.values(inn.batters);
  const bowlers = Object.values(inn.bowlers);
  const battedIds = new Set(batters.map((b) => b.playerId));
  const didNotBat = squad.filter((p) => !battedIds.has(p.id));

  return (
    <div className="space-y-4">
      {/* Batting */}
      <div className="card overflow-hidden">
        <div
          className="px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b"
          style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)' }}
        >
          <h3 className="text-sm font-bold">{inn.battingTeamName} Innings</h3>
          <span className="tnum text-sm font-bold">
            {inn.runs}/{inn.wickets}{' '}
            <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
              ({inn.overs} Ov, RR {inn.runRate.toFixed(2)})
            </span>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[12px] sm:text-[13px]">
            <thead>
              <tr
                className="text-left text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider border-b"
                style={{ color: 'var(--text-muted)', borderColor: 'var(--border)' }}
              >
                <th className="py-2 pl-3 pr-2 sm:pl-4 sm:pr-3">Batter</th>
                <th className="py-2 px-1.5 sm:px-2 text-right">R</th>
                <th className="py-2 px-1.5 sm:px-2 text-right">B</th>
                <th className="py-2 px-1.5 sm:px-2 text-right">4s</th>
                <th className="py-2 px-1.5 sm:px-2 text-right">6s</th>
                <th className="py-2 pl-1.5 pr-3 sm:pl-2 sm:pr-4 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {batters.map((b) => {
                const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                const active = !b.isOut && (b.playerId === inn.strikerId || b.playerId === inn.nonStrikerId);
                return (
                  <tr key={b.playerId} style={{ borderColor: 'var(--border)' }}>
                    <td className="py-2.5 pl-3 pr-2 sm:pl-4 sm:pr-3">
                      <span className="font-semibold" style={{ color: active ? 'var(--info-fg)' : 'var(--text-primary)' }}>
                        {b.name}{active ? '*' : ''}
                      </span>
                      <div className="text-[11px] sm:text-xs" style={{ color: 'var(--text-muted)' }}>
                        {b.isOut ? (b.dismissalText ?? 'out') : 'not out'}
                      </div>
                    </td>
                    <td className="py-2.5 px-1.5 sm:px-2 text-right tnum font-bold">{b.runs}</td>
                    <td className="py-2.5 px-1.5 sm:px-2 text-right tnum" style={{ color: 'var(--text-muted)' }}>{b.balls}</td>
                    <td className="py-2.5 px-1.5 sm:px-2 text-right tnum" style={{ color: 'var(--text-muted)' }}>{b.fours}</td>
                    <td className="py-2.5 px-1.5 sm:px-2 text-right tnum" style={{ color: 'var(--text-muted)' }}>{b.sixes}</td>
                    <td className="py-2.5 pl-1.5 pr-3 sm:pl-2 sm:pr-4 text-right tnum" style={{ color: 'var(--text-muted)' }}>{sr}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div
          className="px-3 sm:px-4 py-2.5 border-t text-xs flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-muted)' }}
        >
          <span>
            <strong style={{ color: 'var(--text-primary)' }}>Extras</strong>{' '}
            <span className="tnum" style={{ color: 'var(--text-secondary)' }}>
              {inn.extras.total} (b {inn.extras.byes}, lb {inn.extras.legByes}, w {inn.extras.wides}, nb {inn.extras.noBalls})
            </span>
          </span>
          <span className="tnum font-bold">
            Total {inn.runs}/{inn.wickets} ({inn.overs} ov)
          </span>
        </div>

        {didNotBat.length > 0 && (
          <div className="px-3 sm:px-4 py-2.5 border-t text-xs" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
            <strong style={{ color: 'var(--text-secondary)' }}>Did not bat: </strong>
            {didNotBat.map((p) => p.displayName).join(', ')}
          </div>
        )}
      </div>

      {/* Bowling */}
      <div className="card overflow-hidden">
        <div
          className="px-3 sm:px-4 py-2.5 border-b text-xs font-bold uppercase tracking-wider"
          style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
        >
          Bowling · {inn.bowlingTeamName}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] sm:text-[13px]">
            <thead>
              <tr
                className="text-left text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider border-b"
                style={{ color: 'var(--text-muted)', borderColor: 'var(--border)' }}
              >
                <th className="py-2 pl-3 pr-2 sm:pl-4 sm:pr-3">Bowler</th>
                <th className="py-2 px-1.5 sm:px-2 text-right">O</th>
                <th className="py-2 px-1.5 sm:px-2 text-right">M</th>
                <th className="py-2 px-1.5 sm:px-2 text-right">R</th>
                <th className="py-2 px-1.5 sm:px-2 text-right">W</th>
                <th className="py-2 pl-1.5 pr-3 sm:pl-2 sm:pr-4 text-right">ECO</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {bowlers.map((bw) => (
                <tr key={bw.playerId} style={{ borderColor: 'var(--border)' }}>
                  <td className="py-2.5 pl-3 pr-2 sm:pl-4 sm:pr-3 font-medium">{bw.name}</td>
                  <td className="py-2.5 px-1.5 sm:px-2 text-right tnum" style={{ color: 'var(--text-muted)' }}>{bw.overs}</td>
                  <td className="py-2.5 px-1.5 sm:px-2 text-right tnum" style={{ color: 'var(--text-muted)' }}>{bw.maidens}</td>
                  <td className="py-2.5 px-1.5 sm:px-2 text-right tnum">{bw.runsConceded}</td>
                  <td className="py-2.5 px-1.5 sm:px-2 text-right tnum font-bold" style={{ color: bw.wickets > 0 ? 'var(--brand)' : 'var(--text-primary)' }}>
                    {bw.wickets}
                  </td>
                  <td className="py-2.5 pl-1.5 pr-3 sm:pl-2 sm:pr-4 text-right tnum" style={{ color: 'var(--text-muted)' }}>{bw.economy.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fall of Wickets */}
      {inn.fallOfWickets.length > 0 && (
        <div className="card p-3 sm:p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>
            Fall of Wickets
          </h4>
          <p className="text-xs leading-relaxed tnum" style={{ color: 'var(--text-secondary)' }}>
            {inn.fallOfWickets
              .map((f) => `${f.score}-${f.wicketNumber} (${f.playerName}, ${f.overs})`)
              .join(' · ')}
          </p>
        </div>
      )}
    </div>
  );
}

export function ScorecardPanel({ match, summaries = [] }: ScorecardPanelProps) {
  const hasInnings2 = Boolean(match.state.innings2);
  const [selected, setSelected] = useState<1 | 2>(match.currentInnings);
  const activeInnings: 1 | 2 = hasInnings2 ? selected : 1;
  const inn = activeInnings === 2 && match.state.innings2 ? match.state.innings2 : match.state.innings1;
  const squad = match.players
    .filter((p) => p.teamId === inn.battingTeamId)
    .sort((a, b) => a.battingOrder - b.battingOrder);
  const activeSummary = summaries.find(
    (s) => s.cycleNumber === match.currentCycle && s.innings === activeInnings,
  );

  return (
    <div className="space-y-4">
      {activeSummary && <InningsSummaryBanner summary={activeSummary} />}
      {hasInnings2 && (
        <div className="flex sm:inline-flex w-full sm:w-auto p-1 rounded-lg border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={() => setSelected(1)}
            className="flex-1 sm:flex-initial min-h-[40px] sm:min-h-0 px-2.5 sm:px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer"
            style={
              activeInnings === 1
                ? { backgroundColor: 'var(--brand)', color: 'var(--brand-text)' }
                : { color: 'var(--text-secondary)' }
            }
          >
            {match.state.innings1.battingTeamId} ({match.state.innings1.runs}/{match.state.innings1.wickets})
          </button>
          <button
            type="button"
            onClick={() => setSelected(2)}
            className="flex-1 sm:flex-initial min-h-[40px] sm:min-h-0 px-2.5 sm:px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer"
            style={
              activeInnings === 2
                ? { backgroundColor: 'var(--brand)', color: 'var(--brand-text)' }
                : { color: 'var(--text-secondary)' }
            }
          >
            {match.state.innings2!.battingTeamId} ({match.state.innings2!.runs}/{match.state.innings2!.wickets})
          </button>
        </div>
      )}

      <InningsTable inn={inn} squad={squad} />
    </div>
  );
}
