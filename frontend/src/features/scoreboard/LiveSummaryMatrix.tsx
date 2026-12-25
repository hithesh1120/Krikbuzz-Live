import type { BallRecord, InningsState } from '@krikbuzz/shared';
import { RecentTicker } from './OverStrip';

interface LiveSummaryMatrixProps {
  inn: InningsState;
  balls: BallRecord[];
  cycleNumber: number;
}

export function LiveSummaryMatrix({ inn, balls, cycleNumber }: LiveSummaryMatrixProps) {
  const striker = inn.batters[inn.strikerId];
  const nonStriker = inn.batters[inn.nonStrikerId];
  const bowler = inn.bowlers[inn.bowlerId];
  const prevBowler = inn.lastBowlerId ? inn.bowlers[inn.lastBowlerId] : null;
  const lastWicket = inn.fallOfWickets[inn.fallOfWickets.length - 1] ?? null;

  const activeBatters = [striker, nonStriker].filter((b): b is NonNullable<typeof b> => Boolean(b));
  const activeBowlers = [bowler, prevBowler].filter((b): b is NonNullable<typeof b> => Boolean(b));

  return (
    <div className="card overflow-hidden">
      <div
        className="grid grid-cols-1 md:grid-cols-2 md:divide-x divide-y md:divide-y-0"
        style={{ borderColor: 'var(--border)' }}
      >
        {/* Batters table */}
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] sm:text-[13px]">
            <thead>
              <tr
                className="text-left text-[10px] font-semibold uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--bg-muted)',
                  color: 'var(--text-muted)',
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <th className="py-1.5 pl-3 pr-1.5 sm:pl-4 sm:pr-2">Batter</th>
                <th className="py-1.5 px-1.5 sm:px-2 text-right">R</th>
                <th className="py-1.5 px-1.5 sm:px-2 text-right">B</th>
                <th className="py-1.5 px-1.5 sm:px-2 text-right">4s</th>
                <th className="py-1.5 px-1.5 sm:px-2 text-right">6s</th>
                <th className="py-1.5 pl-1.5 pr-3 sm:pl-2 sm:pr-4 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {activeBatters.map((b) => {
                const isStriker = b.playerId === inn.strikerId;
                const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={b.playerId} style={{ borderColor: 'var(--border)' }}>
                    <td className="py-2 pl-3 pr-1.5 sm:pl-4 sm:pr-2 font-medium whitespace-nowrap max-w-[120px] sm:max-w-none truncate" title={b.name}>
                      <span
                        style={{
                          color: isStriker ? 'var(--brand)' : 'var(--text-primary)',
                          fontWeight: isStriker ? 600 : 500,
                        }}
                      >
                        {b.name}
                        {isStriker ? '*' : ''}
                      </span>
                    </td>
                    <td className="py-2 px-1.5 sm:px-2 text-right font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {b.runs}
                    </td>
                    <td className="py-2 px-1.5 sm:px-2 text-right font-mono text-[11px] sm:text-xs" style={{ color: 'var(--text-muted)' }}>
                      {b.balls}
                    </td>
                    <td className="py-2 px-1.5 sm:px-2 text-right font-mono text-[11px] sm:text-xs" style={{ color: 'var(--text-muted)' }}>
                      {b.fours}
                    </td>
                    <td className="py-2 px-1.5 sm:px-2 text-right font-mono text-[11px] sm:text-xs" style={{ color: 'var(--text-muted)' }}>
                      {b.sixes}
                    </td>
                    <td className="py-2 pl-1.5 pr-3 sm:pl-2 sm:pr-4 text-right font-mono text-[11px] sm:text-xs" style={{ color: 'var(--text-muted)' }}>
                      {sr}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bowlers table */}
        <div className="overflow-x-auto" style={{ borderColor: 'var(--border)' }}>
          <table className="w-full text-[12px] sm:text-[13px]">
            <thead>
              <tr
                className="text-left text-[10px] font-semibold uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--bg-muted)',
                  color: 'var(--text-muted)',
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <th className="py-1.5 pl-3 pr-1.5 sm:pl-4 sm:pr-2">Bowler</th>
                <th className="py-1.5 px-1.5 sm:px-2 text-right">O</th>
                <th className="py-1.5 px-1.5 sm:px-2 text-right">M</th>
                <th className="py-1.5 px-1.5 sm:px-2 text-right">R</th>
                <th className="py-1.5 px-1.5 sm:px-2 text-right">W</th>
                <th className="py-1.5 pl-1.5 pr-3 sm:pl-2 sm:pr-4 text-right">ECO</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {activeBowlers.map((bw) => {
                const isCurrent = bw.playerId === inn.bowlerId;
                return (
                  <tr key={bw.playerId} style={{ borderColor: 'var(--border)' }}>
                    <td className="py-2 pl-3 pr-1.5 sm:pl-4 sm:pr-2 font-medium whitespace-nowrap max-w-[120px] sm:max-w-none truncate" title={bw.name}>
                      <span
                        style={{
                          color: isCurrent ? 'var(--brand)' : 'var(--text-secondary)',
                          fontWeight: isCurrent ? 600 : 500,
                        }}
                      >
                        {bw.name}
                        {isCurrent ? '*' : ''}
                      </span>
                    </td>
                    <td className="py-2 px-1.5 sm:px-2 text-right font-mono text-[11px] sm:text-xs" style={{ color: 'var(--text-muted)' }}>
                      {bw.overs}
                    </td>
                    <td className="py-2 px-1.5 sm:px-2 text-right font-mono text-[11px] sm:text-xs" style={{ color: 'var(--text-muted)' }}>
                      {bw.maidens}
                    </td>
                    <td className="py-2 px-1.5 sm:px-2 text-right font-mono text-[11px] sm:text-xs" style={{ color: 'var(--text-primary)' }}>
                      {bw.runsConceded}
                    </td>
                    <td className="py-2 px-1.5 sm:px-2 text-right font-mono font-semibold" style={{ color: bw.wickets > 0 ? 'var(--brand)' : 'var(--text-primary)' }}>
                      {bw.wickets}
                    </td>
                    <td className="py-2 pl-1.5 pr-3 sm:pl-2 sm:pr-4 text-right font-mono text-[11px] sm:text-xs" style={{ color: 'var(--text-muted)' }}>
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer strip: Partnership, Last Wkt, Extras & Recent Balls */}
      <div
        className="px-3 sm:px-4 py-2 space-y-1.5 border-t text-xs"
        style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            <span style={{ color: 'var(--text-muted)' }}>Partnership </span>
            <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>
              {inn.partnershipRuns}({inn.partnershipBalls})
            </strong>
          </span>
          {lastWicket && (
            <span>
              <span style={{ color: 'var(--text-muted)' }}>Last Wkt </span>
              <strong style={{ color: 'var(--text-primary)' }}>{lastWicket.playerName}</strong>{' '}
              <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                {lastWicket.score}/{lastWicket.wicketNumber} ({lastWicket.overs})
              </span>
            </span>
          )}
          <span>
            <span style={{ color: 'var(--text-muted)' }}>Extras </span>
            <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>
              {inn.extras.total} (w {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
            </span>
          </span>
        </div>

        <RecentTicker balls={balls} cycleNumber={cycleNumber} innings={inn.innings} />
      </div>
    </div>
  );
}
