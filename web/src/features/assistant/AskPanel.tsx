import { useState, type FormEvent } from 'react';
import { api, ApiError, type AskResponse } from '../../lib/api';

interface AskPanelProps {
  matchId: string;
}

interface QueryEntry {
  id: number;
  question: string;
  response?: AskResponse;
  error?: string;
}

const SUGGESTED_QUERIES = [
  'Top scorer',
  'Best bowling figures',
  'Current run rate',
  'Target',
  'Last wicket',
  'Extras breakdown',
];

const QUERY_MAP: Record<string, string> = {
  'Top scorer': 'Who is the top scorer?',
  'Best bowling figures': 'Who is the top wicket taker?',
  'Current run rate': 'What is the current run rate?',
  Target: 'What is the target?',
  'Last wicket': 'When did the last wicket fall?',
  'Extras breakdown': 'How many extras?',
};

export function AskPanel({ matchId }: AskPanelProps) {
  const [question, setQuestion] = useState('');
  const [entries, setEntries] = useState<QueryEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const runQuery = async (raw: string) => {
    const q = raw.trim();
    if (!q || loading) return;
    const id = Date.now();
    setEntries((prev) => [{ id, question: q }, ...prev.slice(0, 9)]);
    setQuestion('');
    setLoading(true);
    try {
      const response = await api.ask(matchId, q);
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, response } : e)));
    } catch (err) {
      setEntries((prev) =>
        prev.map((e) =>
          e.id === id
            ? { ...e, error: err instanceof ApiError ? err.message : 'Unable to answer right now.' }
            : e,
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runQuery(question);
  };

  return (
    <div className="space-y-3">
      <div className="pb-2 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
        <h2 className="text-sm font-bold">Match stats desk</h2>
        <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Answers are computed from stored match data only. Predictions and off-topic questions are refused.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <label htmlFor="ask-input" className="sr-only">Ask a match statistics question</label>
        <input
          id="ask-input"
          type="text"
          maxLength={300}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. Runs in over 2, top scorer…"
          className="flex-1 min-w-0 min-h-[44px] rounded-sm border px-3 text-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="min-h-[44px] px-4 rounded-sm text-sm font-semibold disabled:opacity-45 shrink-0"
          style={{ backgroundColor: 'var(--accent-forest)', color: 'var(--text-on-accent)' }}
        >
          Ask
        </button>
      </form>

      {/* Understated quick query links (no noisy pill soup) */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {SUGGESTED_QUERIES.map((label) => (
          <button
            key={label}
            type="button"
            disabled={loading}
            onClick={() => void runQuery(QUERY_MAP[label] ?? label)}
            className="underline underline-offset-2 hover:opacity-80 disabled:opacity-50 py-1"
            style={{ color: 'var(--accent-forest)' }}
          >
            {label}
          </button>
        ))}
      </div>

      {entries.length > 0 && (
        <div className="divide-y pt-1" style={{ borderColor: 'var(--border-hairline)' }}>
          {entries.map((entry) => (
            <div key={entry.id} className="py-3 space-y-1 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                {entry.question}
              </div>
              {entry.error ? (
                <p style={{ color: 'var(--accent-crimson)' }}>{entry.error}</p>
              ) : !entry.response ? (
                <p style={{ color: 'var(--text-muted)' }}>Checking database…</p>
              ) : (
                <>
                  <p className="text-sm leading-snug" style={{ color: 'var(--text-secondary)' }}>
                    {entry.response.answer}
                  </p>
                  <p className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    As of delivery #{entry.response.grounded_seq} · {entry.response.source}
                  </p>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
