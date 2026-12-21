import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { api, ApiError, type ChatMessageItem } from '../../lib/api';

interface ChatPanelProps {
  matchId: string;
  incomingMessages: ChatMessageItem[];
  onRequireAuth: () => void;
}

export function ChatPanel({ matchId, incomingMessages, onRequireAuth }: ChatPanelProps) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getChat(matchId, 50)
      .then((res) => {
        if (active) setMessages(res.messages);
      })
      .catch(() => {
        if (active) setError('Could not load chat history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [matchId]);

  useEffect(() => {
    if (incomingMessages.length === 0) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const added = incomingMessages.filter((m) => !seen.has(m.id));
      return added.length > 0 ? [...prev, ...added].slice(-100) : prev;
    });
  }, [incomingMessages]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !user || cooldown > 0) return;
    setError(null);
    setSending(true);
    try {
      const res = await api.postChat(matchId, trimmed);
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429 && err.retryAfterSeconds) setCooldown(err.retryAfterSeconds);
        setError(err.message);
      } else {
        setError('Could not send message.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
        <h2 className="text-sm font-bold">Match chat</h2>
        <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
          5 msgs / 10s
        </span>
      </div>

      {/* Natural height thread — never a giant empty box */}
      <div className={messages.length > 0 ? 'max-h-[340px] overflow-y-auto pr-1 space-y-2.5' : ''}>
        {loading ? (
          <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>Loading conversation…</p>
        ) : messages.length === 0 ? (
          <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>
            No messages yet.
          </p>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="text-xs pb-2 border-b last:border-b-0" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold" style={{ color: msg.userId === user?.id ? 'var(--accent-forest)' : 'var(--text-primary)' }}>
                  {msg.userName}
                </span>
                <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="mt-0.5 break-words leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {msg.text}
              </p>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <p role="alert" className="text-xs pl-3 py-2 border-l-2" style={{ borderColor: 'var(--accent-crimson)', backgroundColor: 'var(--accent-crimson-soft)', color: 'var(--accent-crimson)' }}>
          {error}
        </p>
      )}

      {!user ? (
        <button
          type="button"
          onClick={onRequireAuth}
          className="w-full min-h-[44px] rounded-sm text-sm font-semibold"
          style={{ backgroundColor: 'var(--accent-forest)', color: 'var(--text-on-accent)' }}
        >
          Sign in to post a message
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-1.5">
          <div className="flex items-center gap-2">
            <label htmlFor="chat-input" className="sr-only">Chat message</label>
            <input
              id="chat-input"
              type="text"
              maxLength={280}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={cooldown > 0 ? `Wait ${cooldown}s…` : 'Add a comment…'}
              className="flex-1 min-w-0 min-h-[44px] rounded-sm border px-3 text-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              disabled={sending || cooldown > 0 || !text.trim()}
              aria-label="Send chat message"
              className="min-w-[44px] min-h-[44px] rounded-sm flex items-center justify-center disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent-forest)', color: 'var(--text-on-accent)' }}
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>Moderated automatically (EN / HI / TE).</span>
            <span className="font-mono-num">{text.length}/280</span>
          </div>
        </form>
      )}
    </div>
  );
}
