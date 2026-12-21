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
  const bottomRef = useRef<HTMLDivElement | null>(null);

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
      const additions = incomingMessages.filter((m) => !seen.has(m.id));
      return additions.length > 0 ? [...prev, ...additions].slice(-100) : prev;
    });
  }, [incomingMessages]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !user || cooldown > 0) return;
    setError(null);
    setSending(true);
    try {
      const res = await api.postChat(matchId, trimmed);
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message],
      );
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429 && err.retryAfterSeconds) {
          setCooldown(err.retryAfterSeconds);
        }
        setError(err.message);
      } else {
        setError('Could not send message.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="surface-card rounded-xl flex flex-col h-[430px] overflow-hidden" aria-label="Live fan chat">
      <div className="px-4 py-2.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
        <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          Fan Chat
        </h2>
        <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
          5 msgs / 10s
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
        {loading ? (
          <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>Loading chat…</p>
        ) : messages.length === 0 ? (
          <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
            No messages yet. Say hello to the stadium!
          </p>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="text-xs">
              <div className="flex items-baseline gap-2">
                <span className="font-bold" style={{ color: msg.userId === user?.id ? 'var(--accent-turf)' : 'var(--text-primary)' }}>
                  {msg.userName}
                </span>
                <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="mt-0.5 break-words" style={{ color: 'var(--text-muted)' }}>
                {msg.text}
              </p>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <div className="p-3 border-t space-y-2" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}>
        {error && (
          <p role="alert" className="text-[11px] px-2.5 py-1.5 rounded border" style={{ borderColor: 'var(--accent-crimson)', backgroundColor: 'var(--accent-crimson-soft)', color: 'var(--accent-crimson)' }}>
            {error}
          </p>
        )}

        {!user ? (
          <button
            type="button"
            onClick={onRequireAuth}
            className="w-full min-h-[44px] rounded-lg text-xs font-bold uppercase tracking-wider"
            style={{ backgroundColor: 'var(--accent-turf)', color: 'var(--text-on-accent)' }}
          >
            Sign in to join chat
          </button>
        ) : (
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <label htmlFor="chat-input" className="sr-only">Chat message</label>
            <input
              id="chat-input"
              type="text"
              maxLength={280}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={cooldown > 0 ? `Cooldown ${cooldown}s…` : 'Say something about the match…'}
              className="flex-1 min-w-0 min-h-[44px] rounded-lg border px-3 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              disabled={sending || cooldown > 0 || !text.trim()}
              aria-label="Send chat message"
              className="min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent-turf)', color: 'var(--text-on-accent)' }}
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
