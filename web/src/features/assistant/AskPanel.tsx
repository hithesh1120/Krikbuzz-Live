import { useState, type FormEvent } from 'react';
import { api, ApiError, type AskResponse } from '../../lib/api';

interface AskPanelProps {
  matchId: string;
}

interface Entry {
  id: number;
  question: string;
  response?: AskResponse;
  error?: string;
}

const PRESETS = [
  { label: 'Top scorer', q: 'Who is the top scorer?' },
  { label: 'Top wicket taker', q: 'Who is the top wicket taker?' },
  { label: 'Run rate', q: 'What is the current run rate?' },
  { label: 'Target', q: 'What is the target?' },
  { label: 'Last wicket', q: 'When did the last wicket fall?' },
  { label: 'Extras', q: 'How many extras?' },
];

export function AskPanel({ matchId }: AskPanelProps) {
  const [question, setQuestion] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(false);

  const ask = async (raw: string) => {
    const q = raw.trim();
    if (!q || loading) return;
    const id = Date.now();
    setEntries((prev) => [{ id, question: q }, ...prev.slice(0, 7)]);
    setQuestion('');
    setLoading(true);
    try {
      const response = await api.ask(matchId, q);
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, response } : e)));
    } catch (err) {
      setEntries((prev) =>
        prev.map((e) => (e.id === id ? { ...e, error: err instanceof ApiError ? err.message : 'Request failed.' } : e)),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void ask(question);
  };

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-bold">Ask the Match</h3>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Queries persisted match statistics only. Refuses predictions and off-topic questions.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <label htmlFor="ask-input" className="sr-only">Question about the match</label>
        <input
          id="ask-input"
          type="text"
          maxLength={300}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, overs, bowlers…"
          className="flex-1 min-w-0 min-h-[42px] rounded-lg border px-3 text-[13px]"
          style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="min-h-[42px] px-4 rounded-lg text-xs font-bold disabled:opacity-45 shrink-0"
          style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-text)' }}
        >
          Ask
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            disabled={loading}
            onClick={() => void ask(p.q)}
            className="text-xs px-2.5 py-1.5 rounded-full border transition-colors disabled:opacity-50"
            style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {entries.length > 0 && (
        <div className="divide-y pt-1" style={{ borderColor: 'var(--border)' }}>
          {entries.map((entry) => (
            <div key={entry.id} className="py-2.5 space-y-1 text-xs" style={{ borderColor: 'var(--border)' }}>
              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>{entry.question}</div>
              {entry.error ? (
                <p style={{ color: 'var(--danger)' }}>{entry.error}</p>
              ) : !entry.response ? (
                <p style={{ color: 'var(--text-muted)' }}>Checking stats…</p>
              ) : (
                <>
                  <p className="text-[13px] leading-snug" style={{ color: 'var(--text-secondary)' }}>{entry.response.answer}</p>
                  <p className="text-[10px] tnum" style={{ color: 'var(--text-muted)' }}>
                    As of #{entry.response.grounded_seq} · {entry.response.source}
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
