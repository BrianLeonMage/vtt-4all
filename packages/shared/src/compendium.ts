/**
 * Tipos del compendio: el contenido del SRD 5.2 importado de Open5e
 * (scripts/import-open5e.mjs) y guardado en content/srd-2024.
 *
 * El texto está en inglés por ahora; las traducciones llegarán después.
 */
import type { AbilityKey } from './types.js';

export interface CompendiumMeta {
  document: string;
  name: string;
  license: string;
  attribution: string;
  source: string;
  importedAt: string;
  counts: Record<string, number>;
}

export interface CompendiumSpell {
  key: string;
  name: string;
  level: number;
  school: string;
  castingTime: string;
  ritual: boolean;
  concentration: boolean;
  range: string;
  components: { v: boolean; s: boolean; m: boolean; material: string | null };
  duration: string;
  /** Referencias a clases, p. ej. "srd-2024:wizard". */
  classes: string[];
  desc: string;
  higherLevel: string | null;
  attack: boolean;
  save: AbilityKey | null;
  damage: string | null;
  damageTypes: string[];
  /** Escalado: por nivel de espacio de conjuro o, en los trucos, por nivel de personaje. */
  castingOptions?: { slotLevel?: number; characterLevel?: number; damage: string | null; targets: number | null }[];
}

/** Dados de daño (o curación) de un conjuro al lanzarlo con un espacio o nivel de personaje dados. */
export function spellDamageAt(spell: CompendiumSpell, slotLevel: number | null, characterLevel: number): string | null {
  const options = spell.castingOptions ?? [];
  if (spell.level === 0) {
    const scaled = options
      .filter((option) => option.characterLevel !== undefined && option.characterLevel <= characterLevel && option.damage)
      .sort((a, b) => (b.characterLevel ?? 0) - (a.characterLevel ?? 0))[0];
    return scaled?.damage ?? spell.damage;
  }
  if (slotLevel && slotLevel > spell.level) {
    return options.find((option) => option.slotLevel === slotLevel)?.damage ?? spell.damage;
  }
  return spell.damage;
}

export type CompendiumSpellSummary = Pick<CompendiumSpell, 'key' | 'name' | 'level' | 'school' | 'classes' | 'ritual' | 'concentration'>;

export interface CompendiumItem {
  key: string;
  name: string;
  kind: 'gear' | 'weapon' | 'armor' | 'magic';
  category: string;
  /** En piezas de oro. */
  cost: number;
  /** En libras. */
  weight: number;
  desc: string;
  rarity: string | null;
  attunement: string | null;
  weapon: {
    damage: string;
    damageType: string;
    simple: boolean;
    range: number | null;
    longRange: number | null;
    properties: string[];
  } | null;
  armor: {
    acBase: number;
    addDex: boolean;
    dexCap: number | null;
    stealthDisadvantage: boolean;
    strength: number | null;
  } | null;
}

export type CompendiumItemSummary = Pick<CompendiumItem, 'key' | 'name' | 'kind' | 'category' | 'weight' | 'cost' | 'rarity'>;

export interface CompendiumCreatureAction {
  name: string;
  desc: string;
  /** ACTION, BONUS_ACTION, REACTION, LEGENDARY_ACTION… */
  type: string;
  legendaryCost: number | null;
  /** Datos de la tirada si la acción es un ataque. */
  attack?: {
    toHit: number;
    damage: string | null;
    damageType: string | null;
    extraDamage: string | null;
    extraDamageType: string | null;
    reach: number | null;
    range: number | null;
    longRange: number | null;
  } | null;
}

export interface CompendiumCreature {
  key: string;
  name: string;
  size: string;
  type: string;
  alignment: string;
  armorClass: number;
  armorDetail: string;
  hitPoints: number;
  hitDice: string | null;
  initiative: number | null;
  speed: Partial<Record<'walk' | 'fly' | 'swim' | 'climb' | 'burrow', number>> & { hover?: boolean };
  abilities: Record<AbilityKey, number>;
  saves: Partial<Record<AbilityKey, number>>;
  skills: Record<string, number>;
  senses: string;
  passivePerception: number | null;
  languages: string;
  /** "1/4", "10"… */
  challenge: string;
  vulnerabilities: string;
  resistances: string;
  immunities: string;
  conditionImmunities: string;
  traits: { name: string; desc: string }[];
  actions: CompendiumCreatureAction[];
}

export type CompendiumCreatureSummary = Pick<CompendiumCreature, 'key' | 'name' | 'size' | 'type' | 'challenge' | 'hitPoints' | 'armorClass'>;

export interface CompendiumFeat {
  key: string;
  name: string;
  type: string;
  prerequisite: string;
  desc: string;
  benefits: { name: string; desc: string }[];
}

export interface CompendiumCondition {
  key: string;
  name: string;
  desc: string;
}

/**
 * Datos de juego de un objeto del compendio para guardarlos en el inventario.
 * Usa la versión en inglés: los nombres de propiedades y el "+N" se leen de ahí.
 */
export function itemStatsFromCompendium(item: CompendiumItem): {
  weapon?: { damage: string; damageType: string | null; simple: boolean; finesse: boolean; light: boolean; thrown: boolean; ranged: boolean };
  armor?: { acBase: number; addDex: boolean; dexCap: number | null; shield: boolean };
  magicBonus?: number;
  spellAttackBonus?: number;
} | undefined {
  const plus = /\+(\d)/.exec(item.name);
  const bonus = plus ? Number(plus[1]) : 0;
  const stats: NonNullable<ReturnType<typeof itemStatsFromCompendium>> = {};
  if (item.weapon) {
    const properties = item.weapon.properties.map((property) => property.toLowerCase());
    const has = (name: string) => properties.some((property) => property.startsWith(name));
    stats.weapon = {
      damage: item.weapon.damage,
      damageType: item.weapon.damageType,
      simple: item.weapon.simple,
      finesse: has('finesse'),
      light: has('light'),
      thrown: has('thrown'),
      ranged: has('ammunition') || (item.weapon.range !== null && !has('thrown')),
    };
  }
  if (item.armor) {
    stats.armor = {
      acBase: item.armor.acBase,
      addDex: item.armor.addDex,
      dexCap: item.armor.dexCap,
      shield: /\bshield\b/i.test(item.name) && item.armor.acBase <= 3,
    };
  }
  if (bonus && (item.weapon || item.armor || item.category === 'ammunition')) stats.magicBonus = Math.min(bonus, 3);
  if (bonus && /war mage/i.test(item.name)) stats.spellAttackBonus = Math.min(bonus, 3);
  return Object.keys(stats).length ? stats : undefined;
}

/** Tamaño del token (en casillas de 5 pies) según el tamaño de la criatura. */
export const CREATURE_TOKEN_SIZE: Record<string, number> = {
  tiny: 0.5,
  small: 1,
  medium: 1,
  large: 2,
  huge: 3,
  gargantuan: 4,
};
