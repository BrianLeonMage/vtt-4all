import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type {
  CompendiumCondition,
  CompendiumCreature,
  CompendiumCreatureSummary,
  CompendiumFeat,
  CompendiumItem,
  CompendiumItemSummary,
  CompendiumMeta,
  CompendiumSpell,
  CompendiumSpellSummary,
  SpellList,
} from '@vtt4all/shared';
import { canAccessSpell } from '@vtt4all/shared';

/**
 * Compendio local: el SRD 5.2 importado de Open5e (scripts/import-open5e.mjs).
 * Se lee una vez al arrancar desde content/srd-2024; no necesita internet.
 */

const DEFAULT_DIR = fileURLToPath(new URL('../../../content/srd-2024', import.meta.url));
const MAX_RESULTS = 50;

export type CompendiumLocale = 'en' | 'es';

interface Collections {
  spells: CompendiumSpell[];
  items: CompendiumItem[];
  creatures: CompendiumCreature[];
  feats: CompendiumFeat[];
  conditions: CompendiumCondition[];
}

/** Aplica una capa de traducción (solo los campos traducidos) sobre la versión en inglés. */
function applyOverlay<T extends { key: string; name: string }>(list: T[], overlay: Record<string, Partial<T>>): T[] {
  return list
    .map((entry) => ({ ...entry, ...(overlay[entry.key] ?? {}) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Coincidencias por nombre: primero las que empiezan con el texto, luego las que lo contienen.
 * También busca por el nombre en inglés, para quien lo conozca así.
 */
function searchByName<T extends { key: string; name: string }>(list: T[], query: string | undefined, englishNames: Map<string, string>): T[] {
  const q = normalize(query?.trim() ?? '');
  if (!q) return list;
  const starts: T[] = [];
  const contains: T[] = [];
  for (const entry of list) {
    const names = [normalize(entry.name), normalize(englishNames.get(entry.key) ?? '')];
    if (names.some((name) => name.startsWith(q))) starts.push(entry);
    else if (names.some((name) => name.includes(q))) contains.push(entry);
  }
  return [...starts, ...contains];
}

export class Compendium {
  readonly meta: CompendiumMeta | null;
  /** Datos de la traducción al español, si existe content/srd-2024/es. */
  readonly translationMeta: Record<string, unknown> | null;
  private data: Record<CompendiumLocale, Collections>;
  private englishNames: Map<string, string>;

  constructor(dir = DEFAULT_DIR) {
    const read = <T>(name: string, fallback: T): T => {
      const file = `${dir}/${name}.json`;
      return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : fallback;
    };
    this.meta = read<CompendiumMeta | null>('meta', null);
    this.translationMeta = read<Record<string, unknown> | null>('es/meta', null);
    const en: Collections = {
      spells: read<CompendiumSpell[]>('spells', []),
      items: read<CompendiumItem[]>('items', []),
      creatures: read<CompendiumCreature[]>('creatures', []),
      feats: read<CompendiumFeat[]>('feats', []),
      conditions: read<CompendiumCondition[]>('conditions', []),
    };
    // Lo que no esté traducido sigue en inglés.
    const es: Collections = {
      spells: applyOverlay(en.spells, read('es/spells', {})),
      items: applyOverlay(en.items, read('es/items', {})),
      creatures: applyOverlay(en.creatures, read('es/creatures', {})),
      feats: applyOverlay(en.feats, read('es/feats', {})),
      conditions: applyOverlay(en.conditions, read('es/conditions', {})),
    };
    this.data = { en, es };
    this.englishNames = new Map(
      [...en.spells, ...en.items, ...en.creatures, ...en.feats, ...en.conditions].map((entry) => [entry.key, entry.name]),
    );
  }

  get loaded(): boolean {
    return this.meta !== null;
  }

  private find<T extends { key: string }>(list: T[], key: string): T | undefined {
    return list.find((entry) => entry.key === key);
  }

  feats(locale: CompendiumLocale = 'en'): CompendiumFeat[] {
    return this.data[locale].feats;
  }

  conditions(locale: CompendiumLocale = 'en'): CompendiumCondition[] {
    return this.data[locale].conditions;
  }

  searchSpells(filters: { q?: string; level?: number; classId?: string; access?: SpellList[] }, locale: CompendiumLocale = 'en'): CompendiumSpellSummary[] {
    return searchByName(this.data[locale].spells, filters.q, this.englishNames)
      .filter((spell) => filters.level === undefined || spell.level === filters.level)
      .filter((spell) => !filters.classId || spell.classes.includes(filters.classId))
      .filter((spell) => !filters.access || canAccessSpell(filters.access, spell))
      .slice(0, MAX_RESULTS)
      .map(({ key, name, level, school, classes, ritual, concentration }) => ({ key, name, level, school, classes, ritual, concentration }));
  }

  spell(key: string, locale: CompendiumLocale = 'en'): CompendiumSpell | undefined {
    return this.find(this.data[locale].spells, key);
  }

  searchItems(filters: { q?: string; kind?: CompendiumItem['kind'] }, locale: CompendiumLocale = 'en'): CompendiumItemSummary[] {
    return searchByName(this.data[locale].items, filters.q, this.englishNames)
      .filter((item) => !filters.kind || item.kind === filters.kind)
      .slice(0, MAX_RESULTS)
      .map(({ key, name, kind, category, weight, cost, rarity }) => ({ key, name, kind, category, weight, cost, rarity }));
  }

  item(key: string, locale: CompendiumLocale = 'en'): CompendiumItem | undefined {
    return this.find(this.data[locale].items, key);
  }

  searchCreatures(filters: { q?: string; type?: string }, locale: CompendiumLocale = 'en'): CompendiumCreatureSummary[] {
    return searchByName(this.data[locale].creatures, filters.q, this.englishNames)
      .filter((creature) => !filters.type || creature.type === filters.type)
      .slice(0, MAX_RESULTS)
      .map(({ key, name, size, type, challenge, hitPoints, armorClass }) => ({ key, name, size, type, challenge, hitPoints, armorClass }));
  }

  creature(key: string, locale: CompendiumLocale = 'en'): CompendiumCreature | undefined {
    return this.find(this.data[locale].creatures, key);
  }
}
