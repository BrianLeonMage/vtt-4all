import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { api, errorMessage } from '../lib/api';
import { useCompendiumLang } from '../lib/compendium';

interface Props<T extends { key: string; name: string }> {
  /** spells, items o creatures */
  kind: 'spells' | 'items' | 'creatures';
  /** Filtros adicionales para la URL (nivel, clase, tipo…). */
  params?: Record<string, string | number | undefined>;
  /** Controles de filtro que se muestran junto al buscador. */
  filters?: ReactNode;
  describe: (entry: T) => string;
  onPick: (entry: T) => Promise<void>;
  pickLabel: string;
}

/** Buscador del compendio SRD 5.2 (contenido en inglés por ahora). */
export function CompendiumSearch<T extends { key: string; name: string }>({
  kind,
  params = {},
  filters,
  describe,
  onPick,
  pickLabel,
}: Props<T>) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<T[] | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lang = useCompendiumLang();
  const paramsKey = JSON.stringify({ ...params, lang });

  useEffect(() => {
    const search = new URLSearchParams();
    if (query.trim()) search.set('q', query.trim());
    for (const [key, value] of Object.entries(JSON.parse(paramsKey) as Record<string, string | number | undefined>)) {
      if (value !== undefined && value !== '') search.set(key, String(value));
    }
    // Espera a que se deje de escribir antes de buscar.
    const timer = window.setTimeout(() => {
      api<T[]>(`/api/compendium/${kind}?${search.toString()}`)
        .then((list) => {
          setResults(list);
          setError(null);
        })
        .catch((err: unknown) => setError(errorMessage(err)));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [kind, query, paramsKey]);

  async function pick(entry: T) {
    setBusyKey(entry.key);
    setError(null);
    try {
      await onPick(entry);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="compendium stack">
      <div className="row">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('compendium.search')}
          aria-label={t('compendium.search')}
          className="compendium__input"
        />
        {filters}
      </div>
      {error && <p className="error">{error}</p>}
      <ul className="compendium__results">
        {results?.map((entry) => (
          <li key={entry.key} className="compendium__result">
            <div>
              <strong>{entry.name}</strong>
              <small className="muted"> {describe(entry)}</small>
            </div>
            <button type="button" className="button--small" disabled={busyKey !== null} onClick={() => void pick(entry)}>
              {busyKey === entry.key ? '…' : pickLabel}
            </button>
          </li>
        ))}
        {results?.length === 0 && <li className="muted">{t('compendium.noResults')}</li>}
      </ul>
      <small className="muted">{t('compendium.attribution')}</small>
    </div>
  );
}
