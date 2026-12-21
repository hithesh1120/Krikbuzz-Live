import type { InningsState, MatchSnapshot } from '@krikbuzz/shared';

interface ScorecardPanelProps {
  match: MatchSnapshot;
}

function InningsCard({ inn }: { inn: InningsState }) {
  const batters = Object.values(inn.batters);
  const bowlers = Object.values(inn.bowlers);

  return (
    <section className="surface-card rounded-xl overflow-hidden">
      <div
        className="px-4 py-3 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-elevated)' }}
      >
        <h3 className="font-display text-xl font-bold uppercase tracking-wide">
          {inn.battingTeamName} · Innings {inn.innings}
        </h3>
        <span className="font-mono-num text-sm font-bold">
          {inn.runs}/{inn.wickets} ({inn.overs})
        </span>
      </div>

      {/* Batting Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b text-left" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
              <th className="py-2 px-4 font-semibold">Batter</th>
              <th className="py-2 px-2 text-right font-semibold">R</th>
              <th className="py-2 px-2 text-right font-semibold">B</th>
              <th className="py-2 px-2 text-right font-semibold">4s</th>
              <th className="py-2 px-2 text-right font-semibold">6s</th>
              <th className="py-2 px-4 text-right font-semibold">SR</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
            {batters.map((b) => {
              const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
              return (
                <tr key={b.playerId} style={{ borderColor: 'var(--border-hairline)' }}>
                  <td className="py-2 px-4">
                    <div className="font-semibold">
                      {b.name}
                      {!b.isOut && (b.playerId === inn.strikerId || b.playerId === inn.nonStrikerId) ? ' *' : ''}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {b.isOut ? b.dismissalText ?? 'out' : 'not out'}
                    </div>
                  </td>
                  <td className="py-2 px-2 text-right font-mono-num font-bold">{b.runs}</td>
                  <td className="py-2 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{b.balls}</td>
                  <td className="py-2 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{b.fours}</td>
                  <td className="py-2 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{b.sixes}</td>
                  <td className="py-2 px-4 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{sr}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div
        className="px-4 py-2 text-[11px] border-t border-b flex flex-wrap justify-between gap-2 font-mono-num"
        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
      >
        <span>
          Extras: <strong style={{ color: 'var(--text-primary)' }}>{inn.extras.total}</strong> (w {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
        </span>
        <span>RR: {inn.runRate.toFixed(2)}</span>
      </div>

      {/* Bowling Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b text-left" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
              <th className="py-2 px-4 font-semibold">Bowler</th>
              <th className="py-2 px-2 text-right font-semibold">O</th>
              <th className="py-2 px-2 text-right font-semibold">R</th>
              <th className="py-2 px-2 text-right font-semibold">W</th>
              <th className="py-2 px-4 text-right font-semibold">Econ</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
            {bowlers.map((bw) => (
              <tr key={bw.playerId} style={{ borderColor: 'var(--border-hairline)' }}>
                <td className="py-2 px-4 font-semibold">{bw.name}</td>
                <td className="py-2 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{bw.overs}</td>
                <td className="py-2 px-2 text-right font-mono-num">{bw.runsConceded}</td>
                <td className="py-2 px-2 text-right font-mono-num font-bold" style={{ color: bw.wickets > 0 ? 'var(--accent-turf)' : 'var(--text-primary)' }}>
                  {bw.wickets}
                </td>
                <td className="py-2 px-4 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>{bw.economy.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {inn.fallOfWickets.length > 0 && (
        <div className="px-4 py-2.5 border-t text-[11px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
          <strong className="uppercase tracking-wider mr-1.5">FoW:</strong>
          {inn.fallOfWickets
            .map((f) => `${f.score}/${f.wicketNumber} (${f.playerName}, ${f.overs})`)
            .join(' · ')}
        </div>
      )}
    </section>
  );
}

export function ScorecardPanel({ match }: ScorecardPanelProps) {
  return (
    <div className="space-y-4">
      {match.state.innings2 && <InningsCard inn={match.state.innings2} />}
      <InningsCard inn={match.state.innings1} />
    </div>
  );
}
