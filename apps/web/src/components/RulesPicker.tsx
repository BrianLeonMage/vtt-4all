import { useTranslation } from 'react-i18next';
import type { BookInfo, RulesSelection } from '@vtt4all/shared';

interface Props {
  books: BookInfo[];
  value: RulesSelection;
  onChange: (value: RulesSelection) => void;
}

/** Suplementos cuyas dependencias están todas elegidas (directa o indirectamente). */
function availableSupplements(books: BookInfo[], selected: string[]): BookInfo[] {
  const chosen = new Set(selected);
  return books.filter(
    (book) => book.kind === 'supplement' && book.requires.every((dep) => chosen.has(dep)),
  );
}

/** Quita los suplementos que ya no tienen sus dependencias (por ejemplo, al cambiar de libro base). */
function prune(books: BookInfo[], selected: string[]): string[] {
  let current = selected;
  for (;;) {
    const chosen = new Set(current);
    const next = current.filter((id) => {
      const book = books.find((candidate) => candidate.id === id);
      return book && (book.kind === 'base' || book.requires.every((dep) => chosen.has(dep)));
    });
    if (next.length === current.length) return next;
    current = next;
  }
}

/** Elige las reglas: un libro base y los suplementos que se quieran. */
export function RulesPicker({ books, value, onChange }: Props) {
  const { t } = useTranslation();
  const system = books.filter((book) => book.system === value.system);
  const bases = system.filter((book) => book.kind === 'base');
  const base = value.books.find((id) => bases.some((book) => book.id === id)) ?? '';

  function setBase(id: string) {
    const others = value.books.filter((book) => !bases.some((candidate) => candidate.id === book));
    onChange({ ...value, books: prune(system, [id, ...others]) });
  }

  function toggle(id: string, on: boolean) {
    const books = on ? [...value.books, id] : value.books.filter((book) => book !== id);
    onChange({ ...value, books: prune(system, books) });
  }

  const supplements = availableSupplements(system, value.books);

  return (
    <div className="stack">
      <fieldset className="options">
        <legend>{t('books.base')}</legend>
        {bases.map((book) => (
          <label key={book.id} className="option">
            <input
              type="radio"
              name="rules-base"
              checked={base === book.id}
              onChange={() => setBase(book.id)}
            />
            <strong>{book.name}</strong>
            <small className="muted">
              {book.id} · v{book.version}
              {book.ownerName ? ` · ${book.ownerName}` : ''}
            </small>
          </label>
        ))}
      </fieldset>
      {supplements.length > 0 && (
        <fieldset className="options">
          <legend>{t('books.supplements')}</legend>
          {supplements.map((book) => (
            <label key={book.id} className="option">
              <input
                type="checkbox"
                checked={value.books.includes(book.id)}
                onChange={(e) => toggle(book.id, e.target.checked)}
              />
              <strong>{book.name}</strong>
              <small className="muted">
                {book.id} · v{book.version}
                {book.ownerName ? ` · ${book.ownerName}` : ''}
              </small>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}
