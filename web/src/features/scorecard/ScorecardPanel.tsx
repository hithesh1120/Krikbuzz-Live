import { useState } from 'react';
import type { BallRecord, InningsState, MatchSnapshot } from '@krikbuzz/shared';

interface ScorecardPanelProps {
  match: MatchSnapshot;
  balls: BallRecord[];
}

interface OverRow {
  overNumber: number;
  bowlerName: string;
  summary: string;
  runs: number;
  wickets: number;
  scoreAfter: string;
}

function buildOverRows(balls: BallRecord[], cycleNumber: number, innings: 1 | 2): OverRow[] {
  const map = new Map<number, OverRow & { tokens: string[] }>();
  for (const b of balls) {
    if (b.cycleNumber !== cycleNumber || b.innings !== innings) continue;
    let row = map.get(b.overNumber);
    if (!row) {
      row = {
        overNumber: b.overNumber,
        bowlerName: b.bowlerName,
        summary: '',
        runs: 0,
        wickets: 0,
        scoreAfter: '',
        tokens: [],
      };
      map.set(b.overNumber, row);
    }
    row.runs += b.totalRuns;
    if (b.isWicket) row.wickets += 1;
    const tok = b.extraType === 'WD' ? 'WD' : b.extraType === 'NB' ? 'NB' : b.isWicket ? 'W' : String(b.totalRuns);
    row.tokens.push(tok);
    row.scoreAfter = `${b.scoreSnapshot.runs}/${b.scoreSnapshot.wickets}`;
  }

  return [...map.values()]
    .sort((a, b) => a.overNumber - b.overNumber)
    .map(({ tokens, ...rest }) => ({ ...rest, summary: tokens.join(' ') }));
}

function InningsScorecard({
  inn,
  overRows,
}: {
  inn: InningsState;
  overRows: OverRow[];
}) {
  const batters = Object.values(inn.batters);
  const bowlers = Object.values(inn.bowlers);

  return (
    <div className="space-y-6">
      {/* Batting Ledger */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-strong)' }}>
          <h3 className="font-display text-xl font-bold uppercase tracking-wide">
            {inn.battingTeamName} Batting
          </h3>
          <span className="font-mono-num text-sm font-semibold">
            {inn.runs}/{inn.wickets} ({inn.overs} ov · RR {inn.runRate.toFixed(2)})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="border-b text-left text-[11px] uppercase tracking-wider" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                <th className="py-2 pr-3 font-medium">Batter</th>
                <th className="py-2 px-2 text-right font-medium">R</th>
                <th className="py-2 px-2 text-right font-medium">B</th>
                <th className="py-2 px-2 text-right font-medium">4s</th>
                <th className="py-2 px-2 text-right font-medium">6s</th>
                <th className="py-2 pl-2 text-right font-medium">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {batters.map((b) => {
                const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                const atCrease = !b.isOut && (b.playerId === inn.strikerId || b.playerId === inn.nonStrikerId);
                return (
                  <tr key={b.playerId} style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="py-2.5 pr-3">
                      <span className="font-semibold">{b.name}{atCrease ? ' *' : ''}</span>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {b.isOut ? (b.dismissalText ?? 'out') : 'not out'}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-num font-semibold">{b.runs}</td>
                    <td className="py-2.5 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{b.balls}</td>
                    <td className="py-2.5 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{b.fours}</td>
                    <td className="py-2.5 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{b.sixes}</td>
                    <td className="py-2.5 pl-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{sr}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t text-xs" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                <td colSpan={6} className="py-2.5">
                  <strong style={{ color: 'var(--text-primary)' }}>Extras {inn.extras.total}</strong>
                  {' '}(w {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
                  <span className="ml-4">
                    Current partnership: <strong className="font-mono-num" style={{ color: 'var(--text-primary)' }}>{inn.partnershipRuns}</strong> ({inn.partnershipBalls} balls)
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Bowling Ledger */}
      <div>
        <h3 className="font-display text-xl font-bold uppercase tracking-wide pb-2 border-b" style={{ borderColor: 'var(--border-strong)' }}>
          {inn.bowlingTeamName} Bowling
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="border-b text-left text-[11px] uppercase tracking-wider" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                <th className="py-2 pr-3 font-medium">Bowler</th>
                <th className="py-2 px-2 text-right font-medium">O</th>
                <th className="py-2 px-2 text-right font-medium">M</th>
                <th className="py-2 px-2 text-right font-medium">R</th>
                <th className="py-2 px-2 text-right font-medium">W</th>
                <th className="py-2 pl-2 text-right font-medium">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {bowlers.map((bw) => (
                <tr key={bw.playerId} style={{ borderColor: 'var(--border-hairline)' }}>
                  <td className="py-2.5 pr-3 font-semibold">{bw.name}</td>
                  <td className="py-2.5 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{bw.overs}</td>
                  <td className="py-2.5 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{bw.maidens}</td>
                  <td className="py-2.5 px-2 text-right font-mono-num">{bw.runsConceded}</td>
                  <td
                    className="py-2.5 px-2 text-right font-mono-num font-semibold"
                    style={{ color: bw.wickets > 0 ? 'var(--accent-forest)' : 'var(--text-primary)' }}
                  >
                    {bw.wickets}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{bw.economy.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fall of Wickets */}
      {inn.fallOfWickets.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider pb-1.5 border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
            Fall of Wickets
          </h4>
          <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {inn.fallOfWickets
              .map((f) => `${f.score}/${f.wicketNumber} (${f.playerName}, ${f.overs})`)
              .join('  ·  ')}
          </p>
        </div>
      )}

      {/* Over-by-over breakdown */}
      {overRows.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider pb-1.5 border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
            Over by Over
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                  <th className="py-2 pr-2 font-medium">Ov</th>
                  <th className="py-2 px-2 font-medium">Bowler</th>
                  <th className="py-2 px-2 font-medium">Deliveries</th>
                  <th className="py-2 px-2 text-right font-medium">Runs</th>
                  <th className="py-2 pl-2 text-right font-medium">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                {overRows.map((row) => (
                  <tr key={row.overNumber} style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="py-2 pr-2 font-mono-num">{row.overNumber}</td>
                    <td className="py-2 px-2 whitespace-nowrap">{row.bowlerName}</td>
                    <td className="py-2 px-2 font-mono-num" style={{ color: 'var(--text-muted)' }}>{row.summary}</td>
                    <td className="py-2 px-2 text-right font-mono-num">
                      {row.runs}{row.wickets > 0 ? ` (${row.wickets}w)` : ''}
                    </td>
                    <td className="py-2 pl-2 text-right font-mono-num font-semibold">{row.scoreAfter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function ScorecardPanel({ match, balls }: ScorecardPanelProps) {
  const hasInnings2 = Boolean(match.state.innings2);
  const [selected, setSelected] = useState<1 | 2>(match.currentInnings);
  const activeInnings: 1 | 2 = hasInnings2 ? selected : 1;
  const inn = activeInnings === 2 && match.state.innings2 ? match.state.innings2 : match.state.innings1;
  const overRows = buildOverRows(balls, match.currentCycle, activeInnings);

  return (
    <div className="space-y-4">
      {hasInnings2 && (
        <div className="flex gap-5 border-b" style={{ borderColor: 'var(--border-hairline)' }} role="tablist" aria-label="Innings selector">
          <button
            type="button"
            role="tab"
            aria-selected={activeInnings === 1}
            onClick={() => setSelected(1)}
            className="editorial-tab"
          >
            1st Innings · {match.state.innings1.battingTeamId} ({match.state.innings1.runs}/{match.state.innings1.wickets})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeInnings === 2}
            onClick={() => setSelected(2)}
            className="editorial-tab"
          >
            2nd Innings · {match.state.innings2!.battingTeamId} ({match.state.innings2!.runs}/{match.state.innings2!.wickets})
          </button>
        </div>
      )}

      <InningsScorecard inn={inn} overRows={overRows} />
    </div>
  );
}
