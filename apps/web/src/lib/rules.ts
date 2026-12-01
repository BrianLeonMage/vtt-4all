import { useCallback, useEffect, useState } from 'react';
import type { BookInfo, Rules, RulesSelection } from '@vtt4all/shared';
import { api } from './api';
import { useCompendiumLang } from './compendium';

/** Parámetros de URL para pedir algo con unas reglas. */
export function rulesParams(selection: RulesSelection): string {
  return `system=${selection.system}&books=${selection.books.map(encodeURIComponent).join(',')}`;
}

const cache = new Map<string, Promise<Rules>>();

/** Vacía la caché de reglas (después de importar o borrar un libro). */
export function clearRulesCache(): void {
  cache.clear();
}

function loadRules(selection: RulesSelection, lang: string): Promise<Rules> {
  const key = `${rulesParams(selection)}|${lang}`;
  let promise = cache.get(key);
  if (!promise) {
    promise = api<Rules>(`/api/rules?${rulesParams(selection)}&lang=${lang}`);
    promise.catch(() => cache.delete(key));
    cache.set(key, promise);
  }
  return promise;
}

/**
 * Reglas resueltas (clases, subclases, especies, trasfondos y dotes) de una selección de
 * libros, en el idioma de la interfaz. `null` mientras cargan.
 */
export function useRules(selection: RulesSelection | null | undefined): { rules: Rules | null; error: string | null } {
  const lang = useCompendiumLang();
  const key = selection ? rulesParams(selection) : '';
  const [state, setState] = useState<{ key: string; rules: Rules | null; error: string | null }>({ key: '', rules: null, error: null });

  useEffect(() => {
    if (!selection) return;
    let active = true;
    loadRules(selection, lang)
      .then((rules) => active && setState({ key: `${key}|${lang}`, rules, error: null }))
      .catch((err: unknown) => active && setState({ key: `${key}|${lang}`, rules: null, error: err instanceof Error ? err.message : String(err) }));
    return () => {
      active = false;
    };
    // `key` resume la selección.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, lang]);

  const current = state.key === `${key}|${lang}`;
  return { rules: current ? state.rules : null, error: current ? state.error : null };
}

/** Libros disponibles en el servidor. */
export function useBooks(): { books: BookInfo[] | null; error: string | null; reload: () => void } {
  const [books, setBooks] = useState<BookInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    api<BookInfo[]>('/api/books')
      .then((list) => {
        setBooks(list);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, []);
  useEffect(reload, [reload]);
  return { books, error, reload };
}

/** Nombre de algo de las reglas, o la referencia si no está (por ejemplo, de un libro borrado). */
export function nameOf(entries: Record<string, { name: string }> | undefined, ref: string | null | undefined): string {
  if (!ref) return '';
  return entries?.[ref]?.name ?? ref;
}
