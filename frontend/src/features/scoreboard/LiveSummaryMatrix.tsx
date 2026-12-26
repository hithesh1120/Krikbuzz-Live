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
      <div className="px-4 pt-3.5 pb-1">
        <h2
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--text-muted)' }}
        >
          Active Batters &amp; Bowler
        </h2>
      </div>

      <div
        className="grid grid-cols-1 md:grid-cols-2 md:divide-x divide-y md:divide-y-0"
        style={{ borderColor: 'var(--border)' }}
      >
        {/* Batters half */}
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr
                className="text-left text-[11px] font-medium uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                <th className="py-1.5 pl-4 pr-2">Batters</th>
                <th className="py-1.5 px-1.5 text-right">R</th>
                <th className="py-1.5 px-1.5 text-right">B</th>
                <th className="py-1.5 px-1.5 text-right">4s</th>
                <th className="py-1.5 px-1.5 text-right">6s</th>
                <th className="py-1.5 pl-1.5 pr-4 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {activeBatters.map((b) => {
                const isStriker = b.playerId === inn.strikerId;
                const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={b.playerId} style={{ borderColor: 'var(--border)' }}>
                    <td className="py-2.5 pl-4 pr-2 font-medium max-w-[140px] sm:max-w-[180px]" title={b.name}>
                      <span className="flex items-center gap-1.5 min-w-0 max-w-full overflow-hidden">
                        {isStriker && (
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: 'var(--live-green)' }}
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className="truncate"
                          style={{ color: 'var(--text-primary)', fontWeight: isStriker ? 600 : 500 }}
                        >
                          {b.name}
                        </span>
                        {isStriker && (
                          <span className="shrink-0 font-semibold" style={{ color: 'var(--text-primary)' }}>*</span>
                        )}
                      </span>
                    </td>
                    <td className="py-2.5 px-1.5 text-right tnum font-bold" style={{ color: 'var(--text-primary)' }}>
                      {b.runs}
                    </td>
                    <td className="py-2.5 px-1.5 text-right tnum text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      {b.balls}
                    </td>
                    <td className="py-2.5 px-1.5 text-right tnum text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      {b.fours}
                    </td>
                    <td className="py-2.5 px-1.5 text-right tnum text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      {b.sixes}
                    </td>
                    <td className="py-2.5 pl-1.5 pr-4 text-right tnum font-semibold" style={{ color: 'var(--text-primary)' }}>
                      <div>{sr}</div>
                      {isStriker && (
                        <div
                          className="h-[2.5px] w-9 ml-auto rounded-full mt-0.5"
                          style={{ backgroundColor: 'var(--live-green)' }}
                          aria-hidden="true"
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bowlers half */}
        <div className="overflow-x-auto" style={{ borderColor: 'var(--border)' }}>
          <table className="w-full text-[13px]">
            <thead>
              <tr
                className="text-left text-[11px] font-medium uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                <th className="py-1.5 pl-4 pr-2">Current Bowler</th>
                <th className="py-1.5 px-1.5 text-right">O</th>
                <th className="py-1.5 px-1.5 text-right">M</th>
                <th className="py-1.5 px-1.5 text-right">R</th>
                <th className="py-1.5 px-1.5 text-right">W</th>
                <th className="py-1.5 pl-1.5 pr-4 text-right">ECO</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {activeBowlers.map((bw) => {
                const isCurrent = bw.playerId === inn.bowlerId;
                return (
                  <tr key={bw.playerId} style={{ borderColor: 'var(--border)' }}>
                    <td className="py-2.5 pl-4 pr-2 font-medium max-w-[140px] sm:max-w-[180px]" title={bw.name}>
                      <span className="flex items-center gap-1.5 min-w-0 max-w-full overflow-hidden">
                        {isCurrent && (
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: 'var(--live-green)' }}
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className="truncate"
                          style={{ color: isCurrent ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: isCurrent ? 600 : 500 }}
                        >
                          {bw.name}
                        </span>
                        {isCurrent && (
                          <span className="shrink-0 font-semibold" style={{ color: 'var(--text-primary)' }}>*</span>
                        )}
                      </span>
                    </td>
                    <td className="py-2.5 px-1.5 text-right tnum text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      {bw.overs}
                    </td>
                    <td className="py-2.5 px-1.5 text-right tnum text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      {bw.maidens}
                    </td>
                    <td className="py-2.5 px-1.5 text-right tnum text-[12px]" style={{ color: 'var(--text-primary)' }}>
                      {bw.runsConceded}
                    </td>
                    <td className="py-2.5 px-1.5 text-right tnum font-bold" style={{ color: bw.wickets > 0 ? 'var(--brand)' : 'var(--text-primary)' }}>
                      {bw.wickets}
                    </td>
                    <td className="py-2.5 pl-1.5 pr-4 text-right tnum font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer divider: Partnership, Fall of wicket, Extras & Recent balls */}
      <div
        className="px-4 py-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Partnership
            </span>
            <span className="text-[15px] font-bold tnum" style={{ color: 'var(--text-primary)' }}>
              {inn.partnershipRuns} ({inn.partnershipBalls})
            </span>
          </div>

          {lastWicket && (
            <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              Last wkt{' '}
              <strong style={{ color: 'var(--text-secondary)' }}>{lastWicket.playerName}</strong>{' '}
              <span className="tnum">
                {lastWicket.score}/{lastWicket.wicketNumber} ({lastWicket.overs})
              </span>
            </span>
          )}

          <span className="text-[12px] tnum" style={{ color: 'var(--text-muted)' }}>
            Extras <strong style={{ color: 'var(--text-secondary)' }}>{inn.extras.total}</strong>{' '}
            (w {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
          </span>
        </div>

        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <span className="text-[10px] font-semibold uppercase tracking-wider shrink-0" style={{ color: 'var(--text-muted)' }}>
            Recent
          </span>
          <RecentTicker balls={balls} cycleNumber={cycleNumber} innings={inn.innings} />
        </div>
      </div>
    </div>
  );
}
