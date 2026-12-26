import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, Send, Trash2 } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { api, ApiError, type ChatMessageItem } from '../../lib/api';

interface ChatPanelProps {
  matchId: string;
  incomingMessages: ChatMessageItem[];
  deletedEvent?: { seq: number; messageId: string } | null;
  clearedEvent?: number;
  onRequireAuth: (message?: string) => void;
}

export function ChatPanel({
  matchId,
  incomingMessages,
  deletedEvent,
  clearedEvent,
  onRequireAuth,
}: ChatPanelProps) {
  const { user } = useAuth();
  const inputId = useId();
  const isAdmin = user?.role === 'admin';
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<{ status?: number; text: string } | null>(null);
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
        if (active) setError({ text: 'Could not load chat history.' });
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
    if (!deletedEvent) return;
    setMessages((prev) => prev.filter((m) => m.id !== deletedEvent.messageId));
  }, [deletedEvent]);

  useEffect(() => {
    if (!clearedEvent) return;
    setMessages([]);
    setConfirmClear(false);
  }, [clearedEvent]);

  useEffect(() => {
    if (!confirmClear) return;
    const t = window.setTimeout(() => setConfirmClear(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmClear]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleDelete = async (messageId: string) => {
    if (!isAdmin || deletingId) return;
    setError(null);
    setDeletingId(messageId);
    try {
      await api.deleteChatMessage(matchId, messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err) {
      setError({ text: err instanceof ApiError ? err.message : 'Could not delete message.' });
    } finally {
      setDeletingId(null);
    }
  };

  const handleClear = async () => {
    if (!isAdmin || clearing) return;
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setError(null);
    setClearing(true);
    try {
      await api.clearChat(matchId);
      setMessages([]);
      setConfirmClear(false);
    } catch (err) {
      setError({ text: err instanceof ApiError ? err.message : 'Could not clear chat.' });
    } finally {
      setClearing(false);
    }
  };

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
        setError({ status: err.status, text: err.message });
      } else {
        setError({ text: 'Could not send message.' });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-[340px] max-h-[65dvh] lg:min-h-0 lg:max-h-none">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b shrink-0" style={{ borderColor: 'var(--border)' }}>
        <h3 className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
          Live Chat
        </h3>

        <div className="flex items-center gap-1.5">
          {isAdmin && messages.length > 0 && (
            <button
              type="button"
              disabled={clearing}
              onClick={() => void handleClear()}
              className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md border cursor-pointer disabled:opacity-50"
              style={
                confirmClear
                  ? { backgroundColor: 'var(--live-red)', borderColor: 'var(--live-red)', color: '#ffffff' }
                  : { backgroundColor: 'var(--danger-soft)', borderColor: 'rgba(239, 59, 59, 0.35)', color: 'var(--danger)' }
              }
              title={confirmClear ? 'Click again to delete all messages' : 'Clear all chat messages (Admin)'}
            >
              {clearing ? 'Clearing…' : confirmClear ? 'Confirm?' : 'Clear chat'}
            </button>
          )}
          {user && (
            <span
              className="tnum text-[10.5px] font-medium px-2 py-0.5 rounded-full"
              style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
            >
              5 msgs / 10s
            </span>
          )}
        </div>
      </div>

      {/* Quiet chat bubbles — own messages in pale blue tint */}
      <div className="flex-1 min-h-0 overflow-y-auto slim-scroll py-3 pr-1 space-y-2">
        {loading ? (
          <p className="py-6 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Loading messages…
          </p>
        ) : messages.length === 0 ? (
          <p className="py-6 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
            No messages yet. Say hello to fellow fans!
          </p>
        ) : (
          messages.map((msg) => {
            const isMine = msg.userId === user?.id;
            return (
              <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className="max-w-[90%] rounded-lg px-2.5 py-2 border text-[13px]"
                  style={
                    isMine
                      ? { backgroundColor: 'var(--info-bg)', borderColor: 'var(--info-border)' }
                      : { backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)' }
                  }
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className="font-semibold text-[11px] truncate"
                      style={{ color: isMine ? 'var(--brand)' : 'var(--text-secondary)' }}
                    >
                      {msg.userName}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[10px] tnum" style={{ color: 'var(--text-muted)' }}>
                        {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={deletingId === msg.id}
                          onClick={() => void handleDelete(msg.id)}
                          aria-label={`Delete message from ${msg.userName}`}
                          title="Delete message (Admin)"
                          className="h-6 w-6 lg:h-5 lg:w-5 rounded flex items-center justify-center cursor-pointer opacity-75 hover:opacity-100 disabled:opacity-40"
                          style={{ color: 'var(--danger)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-0.5 break-words leading-snug" style={{ color: 'var(--text-primary)' }}>
                    {msg.text}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Bottom composer */}
      <div className="pt-2.5 border-t space-y-2 shrink-0" style={{ borderColor: 'var(--border)' }}>
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 text-[12px] rounded-lg px-3 py-2 border"
            style={{
              backgroundColor: 'var(--danger-soft)',
              color: 'var(--danger)',
              borderColor: 'rgba(239, 59, 59, 0.3)',
            }}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              {error.status === 422 && <span className="font-bold mr-1">Message blocked:</span>}
              <span>{error.text}</span>
            </div>
          </div>
        )}

        {!user ? (
          <button
            type="button"
            onClick={() => onRequireAuth('Sign in to join the live fan chat')}
            className="btn-brand w-full min-h-[44px] lg:min-h-[40px] text-[12.5px] font-semibold cursor-pointer"
          >
            Sign in to chat
          </button>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-1">
            <div className="flex gap-2">
              <label htmlFor={inputId} className="sr-only">
                Chat message
              </label>
              <input
                id={inputId}
                type="text"
                maxLength={280}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={cooldown > 0 ? `Cooldown ${cooldown}s…` : 'Write a message…'}
                className="flex-1 min-w-0 min-h-[44px] lg:min-h-[38px] rounded-md border px-3 text-[13px]"
                style={{
                  backgroundColor: 'var(--bg-muted)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                disabled={sending || cooldown > 0 || !text.trim()}
                aria-label="Send message"
                className="btn-brand min-w-[44px] min-h-[44px] lg:min-w-[38px] lg:min-h-[38px] flex items-center justify-center disabled:opacity-45 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
              <span>{isAdmin ? 'Admin moderation active' : 'EN / HI / TE moderated'}</span>
              <span className="tnum">{text.length}/280</span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
