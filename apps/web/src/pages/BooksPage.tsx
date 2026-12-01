import { useState, type ChangeEvent } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { BOOK_COLLECTIONS, type BookInfo } from '@vtt4all/shared';
import { useUser } from '../auth/AuthContext';
import { ErrorText, Layout } from '../components/Layout';
import { ApiError, api, errorMessage } from '../lib/api';
import { clearRulesCache, useBooks } from '../lib/rules';

interface Issue {
  path: string;
  message: string;
}

/** Libros de reglas del servidor: ver, importar y borrar los propios. */
export function BooksPage() {
  const { t } = useTranslation();
  const user = useUser();
  const { books, error: loadError, reload } = useBooks();
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [busy, setBusy] = useState(false);
  const [imported, setImported] = useState<string | null>(null);

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    setIssues([]);
    setImported(null);
    try {
      let body: unknown;
      try {
        body = JSON.parse(await file.text());
      } catch {
        throw new Error(t('books.notJson'));
      }
      const book = await api<BookInfo>('/api/books', { body });
      clearRulesCache();
      setImported(book.name);
      reload();
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError && Array.isArray(err.details)) setIssues(err.details as Issue[]);
    } finally {
      setBusy(false);
    }
  }

  async function remove(book: BookInfo) {
    if (!window.confirm(t('books.confirmDelete', { name: book.name }))) return;
    setError(null);
    try {
      await api(`/api/books/${book.id}`, { method: 'DELETE' });
      clearRulesCache();
      reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const canDelete = (book: BookInfo) => !book.builtIn && (book.ownerId === user.id || user.role === 'admin');

  return (
    <Layout>
      <div className="section__head">
        <h2>{t('books.title')}</h2>
        <Link to="/" className="muted">
          {t('common.back')}
        </Link>
      </div>
      <p className="muted">{t('books.explain')}</p>

      <div className="card stack">
        <h3>{t('books.import')}</h3>
        <p className="muted">{t('books.importHint')}</p>
        <label className="button">
          {busy ? t('common.saving') : t('books.chooseFile')}
          <input type="file" accept=".json,application/json" onChange={(e) => void importFile(e)} disabled={busy} hidden />
        </label>
        {imported && <p>{t('books.imported', { name: imported })}</p>}
        <ErrorText error={error ?? loadError} />
        {issues.length > 0 && (
          <ul className="error">
            {issues.map((issue, index) => (
              <li key={index}>
                <code>{issue.path}</code>: {issue.message}
              </li>
            ))}
          </ul>
        )}
      </div>

      {books === null ? (
        <p className="muted">{t('common.loading')}</p>
      ) : (
        <ul className="list">
          {books.map((book) => (
            <li key={book.id} className="card stack">
              <div className="section__head">
                <div>
                  <strong>{book.name}</strong>{' '}
                  <small className="muted">
                    {book.id} · v{book.version} · {t(`books.kinds.${book.kind}`)}
                  </small>
                </div>
                {canDelete(book) && (
                  <button type="button" className="button--small button--danger" onClick={() => void remove(book)}>
                    {t('common.delete')}
                  </button>
                )}
              </div>
              {book.description && <p>{book.description}</p>}
              <small className="muted">
                {BOOK_COLLECTIONS.filter((name) => book.counts[name] > 0)
                  .map((name) => `${t(`books.collections.${name}`)}: ${book.counts[name]}`)
                  .join(' · ')}
              </small>
              <small className="muted">
                {book.requires.length > 0 && `${t('books.requires')}: ${book.requires.join(', ')} · `}
                {book.builtIn ? t('books.builtIn') : t('books.importedBy', { name: book.ownerName ?? '—' })}
                {book.license && ` · ${book.license}`}
              </small>
              {book.attribution && <small className="muted">{book.attribution}</small>}
            </li>
          ))}
        </ul>
      )}
    </Layout>
  );
}
