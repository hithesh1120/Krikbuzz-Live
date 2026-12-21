import { useState, type FormEvent } from 'react';
import { MessageSquareText, Send } from 'lucide-react';
import { api, ApiError, type AskResponse } from '../../lib/api';

interface AskPanelProps {
  matchId: string;
}

interface QaTurn {
  id: number;
  question: string;
  response?: AskResponse;
  error?: string;
}

const QUICK_CHIPS = [
  'Who is the top scorer?',
  'Who is the top wicket taker?',
  'What is the current run rate?',
  'How many fours and sixes?',
  'What is the target?',
  'Last wicket?',
];

export function AskPanel({ matchId }: AskPanelProps) {
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<QaTurn[]>([]);
  const [loading, setLoading] = useState(false);

  const askQuestion = async (raw: string) => {
    const q = raw.trim();
    if (!q || loading) return;
    const id = Date.now();
    setTurns((prev) => [...prev, { id, question: q }]);
    setQuestion('');
    setLoading(true);
    try {
      const response = await api.ask(matchId, q);
      setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, response } : t)));
    } catch (err) {
      setTurns((prev) =>
        prev.map((t) =>
          t.id === id
            ? { ...t, error: err instanceof ApiError ? err.message : 'Unable to answer right now.' }
            : t,
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askQuestion(question);
  };

  return (
    <section className="surface-card rounded-xl flex flex-col h-[430px] overflow-hidden" aria-label="Ask the Match assistant">
      <div className="px-4 py-2.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
        <h2 className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
          <MessageSquareText className="w-3.5 h-3.5" style={{ color: 'var(--accent-turf)' }} aria-hidden="true" />
          Ask the Match
        </h2>
        <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
          DB-grounded
        </span>
      </div>

      <div className="px-3 py-2 border-b flex flex-wrap gap-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
        {QUICK_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={loading}
            onClick={() => void askQuestion(chip)}
            className="text-[11px] px-2.5 py-1.5 rounded-full border min-h-[32px] disabled:opacity-50"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          >
            {chip}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {turns.length === 0 ? (
          <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
            Ask about live score, top scorer, wickets, run rate, extras, or overs. Predictions &amp; off-topic queries are refused honestly.
          </p>
        ) : (
          turns.map((turn) => (
            <div key={turn.id} className="space-y-1.5 text-xs">
              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                {turn.question}
              </div>
              {turn.error ? (
                <p className="text-xs" style={{ color: 'var(--accent-crimson)' }}>{turn.error}</p>
              ) : !turn.response ? (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Checking match stats…</p>
              ) : (
                <div
                  className="rounded-lg border p-2.5 space-y-1"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <p style={{ color: 'var(--text-primary)' }}>{turn.response.answer}</p>
                  <p className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    Grounded at #{turn.response.grounded_seq} · {turn.response.source} · intent: {turn.response.intent}
                  </p>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-3 border-t flex items-center gap-2" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}>
        <label htmlFor="ask-input" className="sr-only">Ask a question about the match</label>
        <input
          id="ask-input"
          type="text"
          maxLength={300}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, bowlers, overs…"
          className="flex-1 min-w-0 min-h-[44px] rounded-lg border px-3 text-xs"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Submit question"
          className="min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center disabled:opacity-50"
          style={{ backgroundColor: 'var(--accent-turf)', color: 'var(--text-on-accent)' }}
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}
