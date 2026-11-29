import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { LoginInput, PublicUser, RegisterInput } from '@vtt4all/shared';
import { api, ApiError } from '../lib/api';

interface AuthState {
  user: PublicUser | null;
  loading: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);

  const applyUser = useCallback(
    (next: PublicUser | null) => {
      setUser(next);
      if (next && next.locale !== i18n.resolvedLanguage) void i18n.changeLanguage(next.locale);
    },
    [i18n],
  );

  useEffect(() => {
    api<PublicUser>('/api/auth/me')
      .then(applyUser)
      .catch((error: unknown) => {
        if (!(error instanceof ApiError && error.status === 401)) console.error(error);
        setUser(null);
      })
      .finally(() => setLoading(false));
    // Solo al cargar la app; applyUser no cambia entre renders relevantes.
  }, []);

  // Guarda el idioma elegido en la cuenta.
  useEffect(() => {
    const onChange = (lng: string) => {
      if (user && (lng === 'es' || lng === 'en') && lng !== user.locale) {
        setUser({ ...user, locale: lng });
        void api('/api/auth/me', { method: 'PATCH', body: { locale: lng } }).catch(console.error);
      }
    };
    i18n.on('languageChanged', onChange);
    return () => i18n.off('languageChanged', onChange);
  }, [i18n, user]);

  const value: AuthState = {
    user,
    loading,
    login: async (input) => applyUser(await api<PublicUser>('/api/auth/login', { body: input })),
    register: async (input) => applyUser(await api<PublicUser>('/api/auth/register', { body: input })),
    logout: async () => {
      await api('/api/auth/logout', { method: 'POST' });
      setUser(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return context;
}

/** Usuario actual. Solo usar en páginas protegidas por <RequireAuth>. */
export function useUser(): PublicUser {
  const { user } = useAuth();
  if (!user) throw new Error('No hay sesión');
  return user;
}
