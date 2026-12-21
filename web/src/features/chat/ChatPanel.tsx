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
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold">Live Chat</h3>
        <span className="text-[11px] tnum" style={{ color: 'var(--text-muted)' }}>5 msgs / 10s</span>
      </div>

      <div className={messages.length > 0 ? 'max-h-[340px] overflow-y-auto pr-1 space-y-2' : ''}>
        {loading ? (
          <p className="py-3 text-xs" style={{ color: 'var(--text-muted)' }}>Loading messages…</p>
        ) : messages.length === 0 ? (
          <p className="py-3 text-xs" style={{ color: 'var(--text-muted)' }}>No messages yet.</p>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="text-[13px] pb-2 border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-xs" style={{ color: msg.userId === user?.id ? 'var(--brand)' : 'var(--text-primary)' }}>
                  {msg.userName}
                </span>
                <span className="text-[10px] tnum" style={{ color: 'var(--text-muted)' }}>
                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="mt-0.5 break-words leading-snug" style={{ color: 'var(--text-secondary)' }}>
                {msg.text}
              </p>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <p role="alert" className="text-xs rounded-lg px-3 py-2" style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}>
          {error}
        </p>
      )}

      {!user ? (
        <button
          type="button"
          onClick={onRequireAuth}
          className="w-full min-h-[42px] rounded-lg text-sm font-semibold"
          style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-text)' }}
        >
          Sign in to chat
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-1">
          <div className="flex gap-2">
            <label htmlFor="chat-input" className="sr-only">Chat message</label>
            <input
              id="chat-input"
              type="text"
              maxLength={280}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={cooldown > 0 ? `Cooldown ${cooldown}s…` : 'Write a message…'}
              className="flex-1 min-w-0 min-h-[42px] rounded-lg border px-3 text-[13px]"
              style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            />
            <button
              type="submit"
              disabled={sending || cooldown > 0 || !text.trim()}
              aria-label="Send message"
              className="min-w-[42px] min-h-[42px] rounded-lg flex items-center justify-center disabled:opacity-45"
              style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-text)' }}
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>EN / HI / TE moderated</span>
            <span className="tnum">{text.length}/280</span>
          </div>
        </form>
      )}
    </div>
  );
}
