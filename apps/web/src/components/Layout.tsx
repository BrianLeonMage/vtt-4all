import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { LOCALES } from '@vtt4all/shared';
import { useAuth } from '../auth/AuthContext';

export function LanguageSelect() {
  const { t, i18n } = useTranslation();
  return (
    <label className="language">
      <span className="sr-only">{t('common.language')}</span>
      <select value={i18n.resolvedLanguage} onChange={(event) => void i18n.changeLanguage(event.target.value)}>
        {LOCALES.map((locale) => (
          <option key={locale} value={locale}>
            {locale.toUpperCase()}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Layout({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  return (
    <div className={wide ? 'shell shell--wide' : 'shell'}>
      <header className="topbar">
        <Link to="/" className="brand">
          Vtt-4all
        </Link>
        <div className="topbar__actions">
          <LanguageSelect />
          {user && (
            <>
              <span className="muted hide-mobile">{user.displayName}</span>
              <button type="button" className="button--ghost" onClick={() => void logout()}>
                {t('auth.logout')}
              </button>
            </>
          )}
        </div>
      </header>
      {children}
    </div>
  );
}

export function ErrorText({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="error" role="alert">
      {error}
    </p>
  );
}
