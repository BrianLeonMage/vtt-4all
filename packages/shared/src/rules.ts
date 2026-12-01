/**
 * Reglas resueltas: el contenido para crear y calcular personajes (clases, subclases,
 * especies, trasfondos y dotes) de una lista de libros, en un idioma, con todas las
 * referencias completas (`libro:clave`).
 *
 * Los conjuros, objetos y criaturas no van aquí: son muchos y se buscan en el servidor.
 */
import { z } from 'zod';
import {
  BOOK_COLLECTIONS,
  bookIdSchema,
  parseRef,
  SYSTEM_IDS,
  type BookBackground,
  type BookClass,
  type BookContent,
  type BookFile,
  type BookManifest,
  type BookSpecies,
  type BookSubclass,
  type SystemId,
} from './book.js';
import { maxSpellLevel, type PlayStyle } from './srd.js';
import type { Locale } from './types.js';

/** Libro que viene con Vtt-4all y que usan los personajes y partidas creados antes de los libros. */
export const DEFAULT_BOOK = 'srd-2024';

/** Reglas elegidas por una partida o un personaje: un sistema y sus libros. */
export const rulesSelectionSchema = z.object({
  system: z.enum(SYSTEM_IDS),
  books: z.array(bookIdSchema).min(1).max(20),
});
export type RulesSelection = z.infer<typeof rulesSelectionSchema>;

export const DEFAULT_RULES: RulesSelection = { system: 'dnd5e-2024', books: [DEFAULT_BOOK] };

/** Referencia completa (`libro:clave`) desde una referencia escrita dentro de `book`. */
export function toRef(ref: string, book: string): string {
  const { book: target, key } = parseRef(ref, book);
  return `${target}:${key}`;
}

/** Referencias guardadas antes de los libros (`fireball`) son del SRD. */
export function normalizeRef(ref: string): string {
  return ref.includes(':') ? ref : `${DEFAULT_BOOK}:${ref}`;
}

/** Libro al que pertenece una referencia completa. */
export function refBook(ref: string): string {
  return normalizeRef(ref).split(':')[0]!;
}

/** Si todos los libros de `inner` están en `outer` y el sistema coincide. */
export function rulesInclude(outer: RulesSelection, inner: RulesSelection): boolean {
  return outer.system === inner.system && inner.books.every((book) => outer.books.includes(book));
}

// ---------- Contenido resuelto ----------

interface Resolved {
  /** Referencia completa: `srd-2024:wizard`. */
  ref: string;
  book: string;
}

export type RulesClass = Omit<BookClass, 'key'> & Resolved;
export type RulesSubclass = Omit<BookSubclass, 'key'> & Resolved;
export type RulesSpecies = Omit<BookSpecies, 'key'> & Resolved;
export type RulesBackground = Omit<BookBackground, 'key'> & Resolved;
export interface RulesFeat extends Resolved {
  name: string;
  type: string;
  prerequisite: string;
  desc: string;
  benefits: { name: string; desc: string }[];
}

export type RulesBookInfo = Pick<BookManifest, 'id' | 'name' | 'version' | 'kind' | 'language' | 'description' | 'license' | 'attribution'>;

export interface Rules {
  system: SystemId;
  /** Libros en orden: primero las dependencias. */
  books: RulesBookInfo[];
  classes: Record<string, RulesClass>;
  subclasses: Record<string, RulesSubclass>;
  species: Record<string, RulesSpecies>;
  backgrounds: Record<string, RulesBackground>;
  feats: Record<string, RulesFeat>;
}

/** Contenido de un libro en un idioma: aplica la capa de traducción si existe. */
export function localizeContent(file: BookFile, locale: Locale): BookContent {
  if (locale === file.book.language) return file.content;
  const overlay = file.i18n[locale];
  if (!overlay) return file.content;
  const content = { ...file.content } as Record<string, { key: string }[]>;
  for (const collection of BOOK_COLLECTIONS) {
    const layer = overlay[collection];
    if (!layer) continue;
    content[collection] = content[collection]!.map((entry) => ({ ...entry, ...(layer[entry.key] ?? {}) }));
  }
  return content as unknown as BookContent;
}

/** Resuelve las reglas de varios libros, ya ordenados con las dependencias primero. */
export function buildRules(files: BookFile[], locale: Locale): Rules {
  const rules: Rules = {
    system: files[0]?.book.system ?? 'dnd5e-2024',
    books: [],
    classes: {},
    subclasses: {},
    species: {},
    backgrounds: {},
    feats: {},
  };
  for (const file of files) {
    const { id } = file.book;
    const { language, name, version, kind, description, license, attribution } = file.book;
    rules.books.push({ id, name, version, kind, language, description, license, attribution });
    const content = localizeContent(file, locale);
    const base = (key: string): Resolved => ({ ref: `${id}:${key}`, book: id });
    for (const { key, ...entry } of content.classes) rules.classes[`${id}:${key}`] = { ...entry, ...base(key) };
    for (const { key, ...entry } of content.species) rules.species[`${id}:${key}`] = { ...entry, ...base(key) };
    for (const { key, ...entry } of content.subclasses) {
      rules.subclasses[`${id}:${key}`] = {
        ...entry,
        ...base(key),
        class: toRef(entry.class, id),
        alwaysPrepared: entry.alwaysPrepared.map((group) => ({ ...group, spells: group.spells.map((ref) => toRef(ref, id)) })),
        spellListAdditions: entry.spellListAdditions.map((ref) => toRef(ref, id)),
      };
    }
    for (const { key, ...entry } of content.backgrounds) {
      rules.backgrounds[`${id}:${key}`] = {
        ...entry,
        ...base(key),
        feat: entry.feat ? toRef(entry.feat, id) : null,
        featOptions: entry.featOptions.spellList ? { spellList: toRef(entry.featOptions.spellList, id) } : {},
      };
    }
    for (const { key, ...entry } of content.feats) rules.feats[`${id}:${key}`] = { ...entry, ...base(key) };
  }
  return rules;
}

/** Subclases de una clase en estas reglas. */
export function subclassesOf(rules: Rules, classRef: string): RulesSubclass[] {
  return Object.values(rules.subclasses).filter((subclass) => subclass.class === classRef);
}

/** Sugiere clases según los estilos de juego elegidos en el cuestionario, de mejor a peor coincidencia. */
export function suggestClasses(rules: Rules, styles: PlayStyle[]): string[] {
  if (styles.length === 0) return [];
  return Object.values(rules.classes)
    .map((cls) => ({ ref: cls.ref, score: cls.styles.filter((style) => styles.includes(style)).length }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.ref);
}

// ---------- Acceso a conjuros ----------

/** Una lista de conjuros a la que el personaje tiene acceso. */
export interface SpellList {
  /** Clase cuya lista se usa (referencia completa). */
  classRef: string;
  cantrips: boolean;
  /** Nivel más alto (1 a 9); 0 si solo trucos. */
  maxLevel: number;
  /** Conjuros que se suman a esta lista (por ejemplo, de la subclase). */
  extraSpells: string[];
}

/**
 * Conjuros que un personaje puede ver y aprender: los de su clase hasta el nivel que puede
 * lanzar (más los que suma su subclase) y, si su trasfondo da una dote con lista de
 * conjuros (Iniciado en la magia), los trucos y conjuros de nivel 1 de esa lista.
 */
export function spellAccess(
  character: { classId: string; backgroundId: string; subclassId?: string | null; level: number },
  rules: Rules,
): SpellList[] {
  const lists: SpellList[] = [];
  const cls = rules.classes[character.classId];
  const casting = cls?.spellcasting ?? null;
  const max = maxSpellLevel(casting?.progression ?? null, character.level);
  if (cls && casting && max !== null) {
    const subclass = character.subclassId ? rules.subclasses[character.subclassId] : undefined;
    lists.push({ classRef: cls.ref, cantrips: casting.cantrips, maxLevel: max, extraSpells: subclass?.spellListAdditions ?? [] });
  }
  const featList = rules.backgrounds[character.backgroundId]?.featOptions.spellList;
  if (featList) lists.push({ classRef: featList, cantrips: true, maxLevel: 1, extraSpells: [] });
  return lists;
}

/** Si un conjuro (referencia, nivel y clases) está en alguna de las listas. */
export function canAccessSpell(lists: SpellList[], spell: { key: string; level: number; classes: readonly string[] }): boolean {
  return lists.some((list) => {
    const inList = spell.classes.includes(list.classRef) || list.extraSpells.includes(spell.key);
    return inList && (spell.level === 0 ? list.cantrips : spell.level <= list.maxLevel);
  });
}

/** Niveles de conjuro (0 = trucos) disponibles en las listas, de menor a mayor. */
export function accessibleSpellLevels(lists: SpellList[]): number[] {
  const levels = new Set<number>();
  for (const list of lists) {
    if (list.cantrips) levels.add(0);
    for (let level = 1; level <= list.maxLevel; level++) levels.add(level);
  }
  return [...levels].sort((a, b) => a - b);
}
