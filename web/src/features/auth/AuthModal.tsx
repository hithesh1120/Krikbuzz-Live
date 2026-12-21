import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { ApiError } from '../../lib/api';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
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
      if (mode === 'login') {
        await login(email, password);
      } else {
        await signup(name, email, password);
      }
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ledger-panel w-full max-w-sm p-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
          <h2 id="auth-modal-title" className="font-display text-2xl font-bold uppercase tracking-wide">
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center border rounded-sm"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-5 border-b mt-1 mb-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className="editorial-tab"
            data-active={mode === 'login'}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className="editorial-tab"
            data-active={mode === 'signup'}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Display name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] rounded-sm border px-3 text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[44px] rounded-sm border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Password {mode === 'signup' && <span className="font-normal" style={{ color: 'var(--text-muted)' }}>(min 6 characters)</span>}
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'signup' ? 6 : 1}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[44px] rounded-sm border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs pl-3 py-2 border-l-2"
              style={{
                borderColor: 'var(--accent-crimson)',
                backgroundColor: 'var(--accent-crimson-soft)',
                color: 'var(--accent-crimson)',
              }}
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] rounded-sm text-sm font-semibold disabled:opacity-60"
            style={{ backgroundColor: 'var(--accent-forest)', color: 'var(--text-on-accent)' }}
          >
            {submitting ? 'Submitting…' : mode === 'login' ? 'Sign In' : 'Create Fan Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
