import {
  LOCALES,
  canAccessSpell,
  localizeContent,
  normalizeRef,
  toRef,
  type BookFile,
  type CompendiumCondition,
  type CompendiumCreature,
  type CompendiumCreatureSummary,
  type CompendiumFeat,
  type CompendiumItem,
  type CompendiumItemSummary,
  type CompendiumSpell,
  type CompendiumSpellSummary,
  type Locale,
  type SpellList,
} from '@vtt4all/shared';

/**
 * Compendio de unas reglas: conjuros, objetos, criaturas, dotes y estados de una lista
 * de libros, en cada idioma. Las claves son referencias completas (`srd-2024:fireball`).
 * Lo arma la biblioteca (library.ts) y lo guarda en caché por lista de libros.
 */

const MAX_RESULTS = 50;

export type CompendiumLocale = Locale;

interface Collections {
  spells: CompendiumSpell[];
  items: CompendiumItem[];
  creatures: CompendiumCreature[];
  feats: CompendiumFeat[];
  conditions: CompendiumCondition[];
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Coincidencias por nombre: primero las que empiezan con el texto, luego las que lo contienen.
 * También busca por el nombre en los otros idiomas, para quien lo conozca así.
 */
function searchByName<T extends { key: string; name: string }>(list: T[], query: string | undefined, otherNames: Map<string, string[]>): T[] {
  const q = normalize(query?.trim() ?? '');
  if (!q) return list;
  const starts: T[] = [];
  const contains: T[] = [];
  for (const entry of list) {
    const names = [entry.name, ...(otherNames.get(entry.key) ?? [])].map(normalize);
    if (names.some((name) => name.startsWith(q))) starts.push(entry);
    else if (names.some((name) => name.includes(q))) contains.push(entry);
  }
  return [...starts, ...contains];
}

/** Colecciones de un libro en un idioma, con claves y referencias completas. */
function collectionsOf(file: BookFile, locale: Locale): Collections {
  const id = file.book.id;
  const content = localizeContent(file, locale);
  const withRef = <T extends { key: string }>(entry: T): T => ({ ...entry, key: `${id}:${entry.key}` });
  return {
    spells: content.spells.map((spell) => ({ ...withRef(spell), classes: spell.classes.map((ref) => toRef(ref, id)) })) as CompendiumSpell[],
    items: content.items.map(withRef) as CompendiumItem[],
    creatures: content.creatures.map(withRef) as CompendiumCreature[],
    feats: content.feats.map(withRef) as CompendiumFeat[],
    conditions: content.conditions.map(withRef),
  };
}

export class Compendium {
  private data = {} as Record<Locale, Collections>;
  private otherNames = new Map<string, string[]>();

  /** `files` en orden, con las dependencias primero. */
  constructor(readonly files: BookFile[]) {
    for (const locale of LOCALES) {
      const merged: Collections = { spells: [], items: [], creatures: [], feats: [], conditions: [] };
      for (const file of files) {
        const collections = collectionsOf(file, locale);
        for (const name of Object.keys(merged) as (keyof Collections)[]) {
          (merged[name] as { key: string }[]).push(...collections[name]);
        }
      }
      for (const name of Object.keys(merged) as (keyof Collections)[]) {
        (merged[name] as { name: string }[]).sort((a, b) => a.name.localeCompare(b.name, locale));
      }
      this.data[locale] = merged;
    }
    // Nombres en los otros idiomas, para buscar por cualquiera.
    for (const locale of LOCALES) {
      for (const entries of Object.values(this.data[locale])) {
        for (const entry of entries as { key: string; name: string }[]) {
          const names = this.otherNames.get(entry.key) ?? [];
          if (!names.includes(entry.name)) names.push(entry.name);
          this.otherNames.set(entry.key, names);
        }
      }
    }
  }

  /** Cantidad de entradas por colección. */
  get counts(): Record<keyof Collections, number> {
    const en = this.data.en;
    return { spells: en.spells.length, items: en.items.length, creatures: en.creatures.length, feats: en.feats.length, conditions: en.conditions.length };
  }

  private find<T extends { key: string }>(list: T[], key: string): T | undefined {
    const ref = normalizeRef(key);
    return list.find((entry) => entry.key === ref);
  }

  feats(locale: CompendiumLocale = 'en'): CompendiumFeat[] {
    return this.data[locale].feats;
  }

  conditions(locale: CompendiumLocale = 'en'): CompendiumCondition[] {
    return this.data[locale].conditions;
  }

  searchSpells(filters: { q?: string; level?: number; classId?: string; access?: SpellList[] }, locale: CompendiumLocale = 'en'): CompendiumSpellSummary[] {
    const classRef = filters.classId ? normalizeRef(filters.classId) : undefined;
    return searchByName(this.data[locale].spells, filters.q, this.otherNames)
      .filter((spell) => filters.level === undefined || spell.level === filters.level)
      .filter((spell) => !classRef || spell.classes.includes(classRef))
      .filter((spell) => !filters.access || canAccessSpell(filters.access, spell))
      .slice(0, MAX_RESULTS)
      .map(({ key, name, level, school, classes, ritual, concentration }) => ({ key, name, level, school, classes, ritual, concentration }));
  }

  spell(key: string, locale: CompendiumLocale = 'en'): CompendiumSpell | undefined {
    return this.find(this.data[locale].spells, key);
  }

  searchItems(filters: { q?: string; kind?: CompendiumItem['kind'] }, locale: CompendiumLocale = 'en'): CompendiumItemSummary[] {
    return searchByName(this.data[locale].items, filters.q, this.otherNames)
      .filter((item) => !filters.kind || item.kind === filters.kind)
      .slice(0, MAX_RESULTS)
      .map(({ key, name, kind, category, weight, cost, rarity }) => ({ key, name, kind, category, weight, cost, rarity }));
  }

  item(key: string, locale: CompendiumLocale = 'en'): CompendiumItem | undefined {
    return this.find(this.data[locale].items, key);
  }

  searchCreatures(filters: { q?: string; type?: string }, locale: CompendiumLocale = 'en'): CompendiumCreatureSummary[] {
    return searchByName(this.data[locale].creatures, filters.q, this.otherNames)
      .filter((creature) => !filters.type || creature.type === filters.type)
      .slice(0, MAX_RESULTS)
      .map(({ key, name, size, type, challenge, hitPoints, armorClass }) => ({ key, name, size, type, challenge, hitPoints, armorClass }));
  }

  creature(key: string, locale: CompendiumLocale = 'en'): CompendiumCreature | undefined {
    return this.find(this.data[locale].creatures, key);
  }
}
