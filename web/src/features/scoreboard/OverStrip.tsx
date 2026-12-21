interface OverStripProps {
  overNumber: number;
  balls: string[];
  overRuns: number;
}

function getChipStyle(token: string) {
  if (token === 'W') {
    return {
      borderColor: 'var(--accent-crimson)',
      backgroundColor: 'var(--accent-crimson-soft)',
      color: 'var(--accent-crimson)',
    };
  }
  if (token === '4' || token === '6' || token.includes('+4') || token.includes('+6')) {
    return {
      borderColor: 'var(--accent-amber)',
      backgroundColor: 'var(--accent-amber-soft)',
      color: 'var(--accent-amber)',
    };
  }
  if (token.startsWith('WD') || token.startsWith('NB')) {
    return {
      borderColor: 'var(--border-strong)',
      backgroundColor: 'var(--bg-elevated)',
      color: 'var(--text-primary)',
    };
  }
  if (token === '0') {
    return {
      borderColor: 'var(--border-hairline)',
      backgroundColor: 'var(--bg-subtle)',
      color: 'var(--text-muted)',
    };
  }
  return {
    borderColor: 'var(--border-strong)',
    backgroundColor: 'var(--bg-subtle)',
    color: 'var(--text-primary)',
  };
}

/**
 * Renders 6 legal scorebook delivery boxes plus any illegal WD/NB chips distinctly
 * so wides and no-balls never consume a legal-ball slot.
 */
export function OverStrip({ overNumber, balls, overRuns }: OverStripProps) {
  const legalTokens: string[] = [];
  const extraTokens: string[] = [];
  for (const token of balls) {
    if (token.startsWith('WD') || token.startsWith('NB')) {
      extraTokens.push(token);
    } else {
      legalTokens.push(token);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          This Over · #{overNumber}
        </span>
        <span className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
          {overRuns} run{overRuns === 1 ? '' : 's'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" aria-label={`Over ${overNumber} deliveries`}>
        {Array.from({ length: 6 }, (_, i) => {
          const token = legalTokens[i];
          const isEmpty = token === undefined;
          return (
            <span
              key={`legal-${i}`}
              className="w-9 h-9 rounded-md border flex items-center justify-center font-mono-num text-xs font-bold shrink-0"
              style={
                isEmpty
                  ? {
                      borderColor: 'var(--border-hairline)',
                      borderStyle: 'dashed',
                      color: 'var(--text-muted)',
                    }
                  : getChipStyle(token)
              }
              aria-label={isEmpty ? `Ball ${i + 1} pending` : `Ball ${i + 1}: ${token === '0' ? 'dot ball' : token}`}
            >
              {isEmpty ? '' : token === '0' ? '•' : token}
            </span>
          );
        })}

        {extraTokens.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 ml-1 pl-2 border-l" style={{ borderColor: 'var(--border-hairline)' }}>
            {extraTokens.map((tok, i) => (
              <span
                key={`extra-${i}`}
                className="px-1.5 h-7 rounded border flex items-center justify-center font-mono-num text-[10px] font-bold"
                style={getChipStyle(tok)}
                title="Illegal delivery (does not consume a legal ball)"
              >
                {tok}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
