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
} from '@vtt4all/shared';

/**
 * Compendio local: el SRD 5.2 importado de Open5e (scripts/import-open5e.mjs).
 * Se lee una vez al arrancar desde content/srd-2024; no necesita internet.
 */

const DEFAULT_DIR = fileURLToPath(new URL('../../../content/srd-2024', import.meta.url));
const MAX_RESULTS = 50;

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Coincidencias por nombre: primero las que empiezan con el texto, luego las que lo contienen. */
function searchByName<T extends { name: string }>(list: T[], query: string | undefined): T[] {
  const q = normalize(query?.trim() ?? '');
  if (!q) return list;
  const starts: T[] = [];
  const contains: T[] = [];
  for (const entry of list) {
    const name = normalize(entry.name);
    if (name.startsWith(q)) starts.push(entry);
    else if (name.includes(q)) contains.push(entry);
  }
  return [...starts, ...contains];
}

export class Compendium {
  readonly meta: CompendiumMeta | null;
  private spells: CompendiumSpell[];
  private items: CompendiumItem[];
  private creatures: CompendiumCreature[];
  readonly feats: CompendiumFeat[];
  readonly conditions: CompendiumCondition[];
  private spellIndex: Map<string, CompendiumSpell>;
  private itemIndex: Map<string, CompendiumItem>;
  private creatureIndex: Map<string, CompendiumCreature>;

  constructor(dir = DEFAULT_DIR) {
    const read = <T>(name: string, fallback: T): T => {
      const file = `${dir}/${name}.json`;
      return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : fallback;
    };
    this.meta = read<CompendiumMeta | null>('meta', null);
    this.spells = read<CompendiumSpell[]>('spells', []);
    this.items = read<CompendiumItem[]>('items', []);
    this.creatures = read<CompendiumCreature[]>('creatures', []);
    this.feats = read<CompendiumFeat[]>('feats', []);
    this.conditions = read<CompendiumCondition[]>('conditions', []);
    this.spellIndex = new Map(this.spells.map((entry) => [entry.key, entry]));
    this.itemIndex = new Map(this.items.map((entry) => [entry.key, entry]));
    this.creatureIndex = new Map(this.creatures.map((entry) => [entry.key, entry]));
  }

  get loaded(): boolean {
    return this.meta !== null;
  }

  searchSpells(filters: { q?: string; level?: number; classId?: string }): CompendiumSpellSummary[] {
    return searchByName(this.spells, filters.q)
      .filter((spell) => filters.level === undefined || spell.level === filters.level)
      .filter((spell) => !filters.classId || spell.classes.includes(filters.classId))
      .slice(0, MAX_RESULTS)
      .map(({ key, name, level, school, classes, ritual, concentration }) => ({ key, name, level, school, classes, ritual, concentration }));
  }

  spell(key: string): CompendiumSpell | undefined {
    return this.spellIndex.get(key);
  }

  searchItems(filters: { q?: string; kind?: CompendiumItem['kind'] }): CompendiumItemSummary[] {
    return searchByName(this.items, filters.q)
      .filter((item) => !filters.kind || item.kind === filters.kind)
      .slice(0, MAX_RESULTS)
      .map(({ key, name, kind, category, weight, cost, rarity }) => ({ key, name, kind, category, weight, cost, rarity }));
  }

  item(key: string): CompendiumItem | undefined {
    return this.itemIndex.get(key);
  }

  searchCreatures(filters: { q?: string; type?: string }): CompendiumCreatureSummary[] {
    return searchByName(this.creatures, filters.q)
      .filter((creature) => !filters.type || creature.type === filters.type)
      .slice(0, MAX_RESULTS)
      .map(({ key, name, size, type, challenge, hitPoints, armorClass }) => ({ key, name, size, type, challenge, hitPoints, armorClass }));
  }

  creature(key: string): CompendiumCreature | undefined {
    return this.creatureIndex.get(key);
  }
}
