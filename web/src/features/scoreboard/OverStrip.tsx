interface OverStripProps {
  overNumber: number;
  balls: string[];
  overRuns: number;
  inverted?: boolean;
}

function chipAppearance(token: string, inverted: boolean) {
  if (token === 'W') {
    return {
      bg: '#b42318',
      border: '#e5736c',
      color: '#ffffff',
    };
  }
  if (token === '6') {
    return inverted
      ? { bg: '#d99b43', border: '#f3cf90', color: '#1a1408' }
      : { bg: '#a85b12', border: '#a85b12', color: '#ffffff' };
  }
  if (token === '4') {
    return inverted
      ? { bg: 'rgba(223, 170, 85, 0.22)', border: '#dfaa55', color: '#f7dfae' }
      : { bg: 'rgba(168, 91, 18, 0.12)', border: '#a85b12', color: '#8a480c' };
  }
  if (token.startsWith('WD') || token.startsWith('NB')) {
    return inverted
      ? { bg: 'rgba(247, 245, 239, 0.1)', border: 'rgba(247, 245, 239, 0.3)', color: '#f7f5ef' }
      : { bg: 'var(--bg-subtle)', border: 'var(--border-strong)', color: 'var(--text-primary)' };
  }
  if (token === '0') {
    return inverted
      ? { bg: 'rgba(247, 245, 239, 0.05)', border: 'rgba(247, 245, 239, 0.22)', color: '#b7cbc2' }
      : { bg: 'transparent', border: 'var(--border-hairline)', color: 'var(--text-muted)' };
  }
  return inverted
    ? { bg: 'rgba(247, 245, 239, 0.14)', border: 'rgba(247, 245, 239, 0.32)', color: '#f7f5ef' }
    : { bg: 'var(--bg-surface)', border: 'var(--border-strong)', color: 'var(--text-primary)' };
}

export function OverStrip({ overNumber, balls, overRuns, inverted = false }: OverStripProps) {
  const legalTokens: string[] = [];
  const illegalTokens: string[] = [];

  for (const token of balls) {
    if (token.startsWith('WD') || token.startsWith('NB')) {
      illegalTokens.push(token);
    } else {
      legalTokens.push(token);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex items-baseline gap-2">
        <span
          className="text-xs font-semibold uppercase tracking-wide"
          style={{ color: inverted ? 'var(--text-band-muted)' : 'var(--text-muted)' }}
        >
          Over {overNumber}
        </span>
        <span
          className="font-mono-num text-xs"
          style={{ color: inverted ? 'var(--text-band)' : 'var(--text-primary)' }}
        >
          ({overRuns} run{overRuns === 1 ? '' : 's'})
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" aria-label={`Over ${overNumber} deliveries`}>
        {Array.from({ length: 6 }, (_, i) => {
          const token = legalTokens[i];
          const empty = token === undefined;
          const style = empty
            ? inverted
              ? { bg: 'transparent', border: 'rgba(247, 245, 239, 0.2)', color: 'transparent' }
              : { bg: 'transparent', border: 'var(--border-hairline)', color: 'transparent' }
            : chipAppearance(token, inverted);

          return (
            <span
              key={`l-${i}`}
              className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-sm font-mono-num text-xs font-semibold shrink-0"
              style={{
                backgroundColor: style.bg,
                border: `1px ${empty ? 'dashed' : 'solid'} ${style.border}`,
                color: style.color,
              }}
              aria-label={empty ? `Ball ${i + 1} pending` : `Ball ${i + 1}: ${token === '0' ? 'dot' : token}`}
            >
              {empty ? '' : token === '0' ? '·' : token}
            </span>
          );
        })}

        {illegalTokens.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-1 pl-2 ml-0.5 border-l"
            style={{ borderColor: inverted ? 'var(--border-band)' : 'var(--border-hairline)' }}
          >
            {illegalTokens.map((tok, idx) => {
              const s = chipAppearance(tok, inverted);
              return (
                <span
                  key={`x-${idx}`}
                  className="px-1.5 h-6 flex items-center justify-center rounded-sm font-mono-num text-[10px] font-medium"
                  style={{ backgroundColor: s.bg, border: `1px solid ${s.border}`, color: s.color }}
                  title="Extra delivery (does not count as a legal ball)"
                >
                  {tok}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
