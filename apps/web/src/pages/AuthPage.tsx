import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/AuthContext';
import { ErrorText, LanguageSelect } from '../components/Layout';
import { errorMessage } from '../lib/api';

export function AuthPage() {
  const { t, i18n } = useTranslation();
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? '/';
  if (user) return <Navigate to={from} replace />;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') await login({ email, password });
      else await register({ email, password, displayName, locale: i18n.resolvedLanguage === 'en' ? 'en' : 'es' });
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <div className="auth__lang">
        <LanguageSelect />
      </div>
      <h1 className="brand brand--big">Vtt-4all</h1>
      <p className="muted">{t('app.tagline')}</p>

      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => setMode('login')}>
          {t('auth.login')}
        </button>
        <button type="button" role="tab" aria-selected={mode === 'register'} onClick={() => setMode('register')}>
          {t('auth.register')}
        </button>
      </div>

      <form className="card stack" onSubmit={handleSubmit}>
        <label className="field">
          <span>{t('auth.email')}</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode === 'register' && (
          <label className="field">
            <span>{t('auth.displayName')}</span>
            <input required maxLength={40} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </label>
        )}
        <label className="field">
          <span>{t('auth.password')}</span>
          <input
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            required
            minLength={mode === 'register' ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {mode === 'register' && <small className="muted">{t('auth.passwordHint')}</small>}
        </label>
        <ErrorText error={error} />
        <button type="submit" disabled={busy}>
          {mode === 'login' ? t('auth.login') : t('auth.createAccount')}
        </button>
      </form>
    </main>
  );
}
