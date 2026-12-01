import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import {
  BOOK_COLLECTIONS,
  buildRules,
  bookFileSchema,
  parseRef,
  type BookCollection,
  type BookFile,
  type BookInfo,
  type Locale,
  type Rules,
  type RulesSelection,
} from '@vtt4all/shared';
import { Compendium } from './compendium.js';
import { HttpError, badRequest, conflict, forbidden, notFound } from './lib/errors.js';

/** Libros que vienen con Vtt-4all: una carpeta por libro (book.json, content/, i18n/). */
const BUILT_IN_DIR = fileURLToPath(new URL('../../../content/books', import.meta.url));

/** Lee un libro guardado en carpetas (el mismo formato que el .zip). */
export function readBookDir(dir: string): unknown {
  const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as unknown;
  const { format, ...book } = read(join(dir, 'book.json')) as Record<string, unknown>;
  const content: Record<string, unknown> = {};
  for (const name of BOOK_COLLECTIONS) {
    const file = join(dir, 'content', `${name}.json`);
    if (existsSync(file)) content[name] = read(file);
  }
  const i18n: Record<string, Record<string, unknown>> = {};
  const i18nDir = join(dir, 'i18n');
  if (existsSync(i18nDir)) {
    for (const lang of readdirSync(i18nDir)) {
      i18n[lang] = {};
      for (const name of BOOK_COLLECTIONS) {
        const file = join(i18nDir, lang, `${name}.json`);
        if (existsSync(file)) i18n[lang][name] = read(file);
      }
    }
  }
  return { format, book, content, i18n };
}

interface BookRow {
  id: string;
  owner_id: string | null;
  owner_name: string | null;
  data: string;
  updated_at: string;
}

function countsOf(file: BookFile): Record<BookCollection, number> {
  return Object.fromEntries(BOOK_COLLECTIONS.map((name) => [name, file.content[name].length])) as Record<BookCollection, number>;
}

/**
 * Biblioteca de libros de reglas del servidor: los que vienen con Vtt-4all y los que
 * importan los GM (tabla `books`). Resuelve una lista de libros en reglas y compendio.
 */
export class Library {
  private builtIn = new Map<string, BookFile>();
  private imported = new Map<string, { file: BookFile; ownerId: string | null; ownerName: string | null; updatedAt: string }>();
  private rulesCache = new Map<string, Rules>();
  private compendiumCache = new Map<string, Compendium>();

  constructor(
    private readonly db: DatabaseSync,
    builtInDir = BUILT_IN_DIR,
  ) {
    if (existsSync(builtInDir)) {
      for (const name of readdirSync(builtInDir)) {
        const dir = join(builtInDir, name);
        if (!existsSync(join(dir, 'book.json'))) continue;
        const parsed = bookFileSchema.safeParse(readBookDir(dir));
        if (!parsed.success) throw new Error(`El libro ${name} no es válido: ${parsed.error.issues[0]?.message}`);
        this.builtIn.set(parsed.data.book.id, parsed.data);
      }
    }
    this.reload();
  }

  private reload(): void {
    this.imported.clear();
    const rows = this.db
      .prepare('SELECT b.id, b.owner_id, u.display_name AS owner_name, b.data, b.updated_at FROM books b LEFT JOIN users u ON u.id = b.owner_id')
      .all() as unknown as BookRow[];
    for (const row of rows) {
      this.imported.set(row.id, {
        file: JSON.parse(row.data) as BookFile,
        ownerId: row.owner_id,
        ownerName: row.owner_name,
        updatedAt: row.updated_at,
      });
    }
    this.rulesCache.clear();
    this.compendiumCache.clear();
  }

  file(id: string): BookFile | undefined {
    return this.builtIn.get(id) ?? this.imported.get(id)?.file;
  }

  list(): BookInfo[] {
    const info = (file: BookFile, extra: Pick<BookInfo, 'builtIn' | 'ownerId' | 'ownerName' | 'updatedAt'>): BookInfo => {
      const { id, name, version, system, kind, requires, language, description, authors, license, attribution, url } = file.book;
      return { id, name, version, system, kind, requires, language, description, authors, license, attribution, url, translations: Object.keys(file.i18n), counts: countsOf(file), ...extra };
    };
    return [
      ...[...this.builtIn.values()].map((file) => info(file, { builtIn: true, ownerId: null, ownerName: null, updatedAt: null })),
      ...[...this.imported.values()].map(({ file, ownerId, ownerName, updatedAt }) => info(file, { builtIn: false, ownerId, ownerName, updatedAt })),
    ];
  }

  /**
   * Libros de una selección con sus dependencias, en orden (primero las dependencias).
   * Falla si falta alguno, si hay un ciclo o si un libro es de otro sistema.
   */
  resolve(selection: RulesSelection): BookFile[] {
    const ordered: BookFile[] = [];
    const done = new Set<string>();
    const visiting = new Set<string>();
    const visit = (id: string) => {
      if (done.has(id)) return;
      if (visiting.has(id)) throw badRequest(`Los libros dependen unos de otros en círculo (${id})`);
      const file = this.file(id);
      if (!file) throw badRequest(`El libro ${id} no está en este servidor`);
      if (file.book.system !== selection.system) throw badRequest(`El libro ${id} es de otro sistema`);
      visiting.add(id);
      for (const dep of file.book.requires) visit(dep);
      visiting.delete(id);
      done.add(id);
      ordered.push(file);
    };
    for (const id of selection.books) visit(id);
    if (!ordered.some((file) => file.book.kind === 'base')) throw badRequest('Las reglas necesitan un libro base');
    return ordered;
  }

  /** Lista completa de libros de una selección (con dependencias), en orden. */
  expand(selection: RulesSelection): RulesSelection {
    return { system: selection.system, books: this.resolve(selection).map((file) => file.book.id) };
  }

  private cacheKey(selection: RulesSelection): string {
    return `${selection.system}|${selection.books.join(',')}`;
  }

  rules(selection: RulesSelection, locale: Locale): Rules {
    const key = `${this.cacheKey(selection)}|${locale}`;
    let rules = this.rulesCache.get(key);
    if (!rules) {
      rules = buildRules(this.resolve(selection), locale);
      this.rulesCache.set(key, rules);
    }
    return rules;
  }

  compendium(selection: RulesSelection): Compendium {
    const key = this.cacheKey(selection);
    let compendium = this.compendiumCache.get(key);
    if (!compendium) {
      compendium = new Compendium(this.resolve(selection));
      this.compendiumCache.set(key, compendium);
    }
    return compendium;
  }

  /**
   * Importa o actualiza un libro. Cualquier usuario puede importar; solo el dueño (o un
   * administrador) actualiza o borra el suyo. Los libros de Vtt-4all no se reemplazan.
   * Devuelve todos los problemas juntos para que se puedan corregir de una vez.
   */
  import(user: { id: string; role: string }, raw: unknown): BookInfo {
    const parsed = bookFileSchema.safeParse(raw);
    if (!parsed.success) {
      throw badRequest(
        'El libro no tiene el formato esperado',
        parsed.error.issues.slice(0, 50).map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      );
    }
    const file = parsed.data;
    const { id } = file.book;
    if (this.builtIn.has(id)) throw conflict(`${id} es un libro de Vtt-4all y no se puede reemplazar`);
    const existing = this.imported.get(id);
    if (existing && existing.ownerId !== user.id && user.role !== 'admin') throw forbidden(`Ya hay un libro ${id} de otra persona`);

    const issues = this.externalIssues(file);
    if (issues.length > 0) throw badRequest('El libro tiene referencias que no se encuentran', issues);

    const data = JSON.stringify(file);
    if (existing) {
      this.db
        .prepare("UPDATE books SET system = ?, version = ?, data = ?, updated_at = datetime('now') WHERE id = ?")
        .run(file.book.system, file.book.version, data, id);
    } else {
      this.db.prepare('INSERT INTO books (id, owner_id, system, version, data) VALUES (?, ?, ?, ?, ?)').run(id, user.id, file.book.system, file.book.version, data);
    }
    this.reload();
    return this.list().find((book) => book.id === id)!;
  }

  /** Revisa las dependencias y las referencias a otros libros contra lo que hay en el servidor. */
  private externalIssues(file: BookFile): { path: string; message: string }[] {
    const issues: { path: string; message: string }[] = [];
    const { book } = file;
    let deps: BookFile[] = [];
    for (const dep of book.requires) {
      const depFile = this.file(dep);
      if (!depFile) issues.push({ path: 'book.requires', message: `Falta el libro ${dep} en este servidor` });
      else if (depFile.book.system !== book.system) issues.push({ path: 'book.requires', message: `${dep} es de otro sistema` });
    }
    if (issues.length > 0) return issues;
    try {
      deps = book.requires.length ? this.resolveDeps(book.requires, book.system) : [];
    } catch (err) {
      return [{ path: 'book.requires', message: err instanceof HttpError ? err.message : String(err) }];
    }
    if (deps.some((dep) => dep.book.id === book.id)) return [{ path: 'book.requires', message: 'Un libro no puede depender de sí mismo' }];

    const keys = new Map<string, Record<BookCollection, Set<string>>>();
    for (const dep of deps) {
      keys.set(dep.book.id, Object.fromEntries(BOOK_COLLECTIONS.map((name) => [name, new Set(dep.content[name].map((entry) => entry.key))])) as Record<BookCollection, Set<string>>);
    }
    const check = (ref: string, collection: BookCollection, path: string) => {
      const target = parseRef(ref, book.id);
      if (target.book === book.id) return; // ya revisado por el esquema
      const set = keys.get(target.book)?.[collection];
      if (set && !set.has(target.key)) issues.push({ path, message: `${ref} no existe en ${target.book}` });
    };
    file.content.subclasses.forEach((sub, i) => {
      check(sub.class, 'classes', `content.subclasses.${i}.class`);
      sub.alwaysPrepared.forEach((group) => group.spells.forEach((ref) => check(ref, 'spells', `content.subclasses.${i}.alwaysPrepared`)));
      sub.spellListAdditions.forEach((ref) => check(ref, 'spells', `content.subclasses.${i}.spellListAdditions`));
    });
    file.content.backgrounds.forEach((bg, i) => {
      if (bg.feat) check(bg.feat, 'feats', `content.backgrounds.${i}.feat`);
      if (bg.featOptions.spellList) check(bg.featOptions.spellList, 'classes', `content.backgrounds.${i}.featOptions.spellList`);
    });
    file.content.spells.forEach((spell, i) => spell.classes.forEach((ref) => check(ref, 'classes', `content.spells.${i}.classes`)));
    return issues.slice(0, 50);
  }

  /** Dependencias (sin exigir libro base, para revisar suplementos). */
  private resolveDeps(ids: string[], system: RulesSelection['system']): BookFile[] {
    const ordered: BookFile[] = [];
    const done = new Set<string>();
    const visit = (id: string, path: string[]) => {
      if (done.has(id)) return;
      if (path.includes(id)) throw badRequest(`Los libros dependen unos de otros en círculo (${[...path, id].join(' → ')})`);
      const file = this.file(id);
      if (!file) throw badRequest(`Falta el libro ${id} en este servidor`);
      if (file.book.system !== system) throw badRequest(`${id} es de otro sistema`);
      for (const dep of file.book.requires) visit(dep, [...path, id]);
      done.add(id);
      ordered.push(file);
    };
    for (const id of ids) visit(id, []);
    return ordered;
  }

  /** Borra un libro importado si ninguna partida, personaje ni otro libro lo usa. */
  remove(user: { id: string; role: string }, id: string): void {
    if (this.builtIn.has(id)) throw conflict(`${id} es un libro de Vtt-4all y no se puede borrar`);
    const existing = this.imported.get(id);
    if (!existing) throw notFound('Libro no encontrado');
    if (existing.ownerId !== user.id && user.role !== 'admin') throw forbidden();
    const dependents = [...this.imported.values()].filter(({ file }) => file.book.requires.includes(id)).map(({ file }) => file.book.id);
    if (dependents.length > 0) throw conflict(`No se puede borrar: lo necesitan ${dependents.join(', ')}`);
    const quoted = `%"${id}"%`;
    const games = (this.db.prepare('SELECT COUNT(*) AS n FROM games WHERE rules LIKE ?').get(quoted) as { n: number }).n;
    const characters = (this.db.prepare("SELECT COUNT(*) AS n FROM characters WHERE json_extract(data, '$.rules.books') LIKE ?").get(quoted) as { n: number }).n;
    if (games + characters > 0) throw conflict(`No se puede borrar: lo usan ${games} partidas y ${characters} personajes`);
    this.db.prepare('DELETE FROM books WHERE id = ?').run(id);
    this.reload();
  }
}
