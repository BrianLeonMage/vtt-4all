import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { CharacterWizard } from './pages/CharacterWizard';
import { CharacterPage } from './pages/CharacterPage';
import { BooksPage } from './pages/BooksPage';
import { GamePage } from './pages/GamePage';

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();
  if (loading) return <p className="center muted">{t('common.loading')}</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<AuthPage />} />
          <Route path="/" element={<RequireAuth><HomePage /></RequireAuth>} />
          <Route path="/characters/new" element={<RequireAuth><CharacterWizard /></RequireAuth>} />
          <Route path="/characters/:id" element={<RequireAuth><CharacterPage /></RequireAuth>} />
          <Route path="/characters/:id/edit" element={<RequireAuth><CharacterWizard /></RequireAuth>} />
          <Route path="/games/:id" element={<RequireAuth><GamePage /></RequireAuth>} />
          <Route path="/books" element={<RequireAuth><BooksPage /></RequireAuth>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
