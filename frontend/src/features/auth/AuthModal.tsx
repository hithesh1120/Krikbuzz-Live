import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { ApiError } from '../../lib/api';

interface AuthModalProps {
  open: boolean;
  contextMessage?: string | null;
  onClose: () => void;
}

export function AuthModal({ open, contextMessage, onClose }: AuthModalProps) {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') await login(email, password);
      else await signup(name, email, password);
      setName('');
      setEmail('');
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card w-full max-w-sm max-h-[calc(100dvh-1.5rem)] overflow-y-auto p-4 sm:p-5 my-auto">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 id="auth-modal-title" className="text-base sm:text-lg font-bold">
            {mode === 'login' ? 'Sign in to Krikbuzz Live' : 'Create a fan account'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[40px] min-h-[40px] sm:min-w-[38px] sm:min-h-[38px] shrink-0 flex items-center justify-center rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {contextMessage && (
          <div
            className="mb-3 rounded-lg px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
            }}
          >
            {contextMessage}
          </div>
        )}

        <div className="grid grid-cols-2 p-1 rounded-lg mb-4" style={{ backgroundColor: 'var(--bg-muted)' }}>
          {(['login', 'signup'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className="py-2 rounded-md text-xs font-semibold"
              style={
                mode === m
                  ? { backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)', boxShadow: '0 1px 2px rgba(0,0,0,0.06)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              {m === 'login' ? 'Sign in' : 'Sign up'}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                Display name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border px-3 text-sm"
                style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
              Password {mode === 'signup' && <span style={{ color: 'var(--text-muted)' }}>(min 6 chars)</span>}
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'signup' ? 6 : 1}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            />
          </div>

          {error && (
            <p role="alert" className="text-xs rounded-lg px-3 py-2" style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[42px] rounded-lg text-sm font-semibold disabled:opacity-60"
            style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-text)' }}
          >
            {submitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
}
