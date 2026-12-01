/**
 * Definiciones del sistema D&D 5e (reglas 2024) que usa el código: habilidades,
 * características, escuelas de magia, competencias y generación de puntuaciones.
 *
 * El contenido (clases, especies, trasfondos, subclases, conjuros…) no va aquí:
 * viene de los libros de reglas (ver docs/formato-libros.md y content/books).
 */
import type { AbilityKey } from './types.js';

export interface Localized {
  es: string;
  en: string;
}

export const SKILLS = {
  acrobatics: { ability: 'dex', name: { es: 'Acrobacias', en: 'Acrobatics' } },
  animalHandling: { ability: 'wis', name: { es: 'Trato con animales', en: 'Animal Handling' } },
  arcana: { ability: 'int', name: { es: 'Arcanos', en: 'Arcana' } },
  athletics: { ability: 'str', name: { es: 'Atletismo', en: 'Athletics' } },
  deception: { ability: 'cha', name: { es: 'Engaño', en: 'Deception' } },
  history: { ability: 'int', name: { es: 'Historia', en: 'History' } },
  insight: { ability: 'wis', name: { es: 'Perspicacia', en: 'Insight' } },
  intimidation: { ability: 'cha', name: { es: 'Intimidación', en: 'Intimidation' } },
  investigation: { ability: 'int', name: { es: 'Investigación', en: 'Investigation' } },
  medicine: { ability: 'wis', name: { es: 'Medicina', en: 'Medicine' } },
  nature: { ability: 'int', name: { es: 'Naturaleza', en: 'Nature' } },
  perception: { ability: 'wis', name: { es: 'Percepción', en: 'Perception' } },
  performance: { ability: 'cha', name: { es: 'Interpretación', en: 'Performance' } },
  persuasion: { ability: 'cha', name: { es: 'Persuasión', en: 'Persuasion' } },
  religion: { ability: 'int', name: { es: 'Religión', en: 'Religion' } },
  sleightOfHand: { ability: 'dex', name: { es: 'Juego de manos', en: 'Sleight of Hand' } },
  stealth: { ability: 'dex', name: { es: 'Sigilo', en: 'Stealth' } },
  survival: { ability: 'wis', name: { es: 'Supervivencia', en: 'Survival' } },
} as const satisfies Record<string, { ability: AbilityKey; name: Localized }>;

export type SkillId = keyof typeof SKILLS;
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

export const ABILITY_NAMES: Record<AbilityKey, Localized> = {
  str: { es: 'Fuerza', en: 'Strength' },
  dex: { es: 'Destreza', en: 'Dexterity' },
  con: { es: 'Constitución', en: 'Constitution' },
  int: { es: 'Inteligencia', en: 'Intelligence' },
  wis: { es: 'Sabiduría', en: 'Wisdom' },
  cha: { es: 'Carisma', en: 'Charisma' },
};

/** Estilo de juego, usado por el cuestionario para sugerir clases. */
export type PlayStyle = 'melee' | 'ranged' | 'magic' | 'support' | 'stealth';
export const PLAY_STYLES: PlayStyle[] = ['melee', 'ranged', 'magic', 'support', 'stealth'];

/**
 * Competencia con armas de una clase (reglas 2024, nivel 1):
 * - martial: armas sencillas y marciales;
 * - simple: solo sencillas;
 * - simple+finesse-light: sencillas y marciales con la propiedad Sutil o Ligera (pícaro);
 * - simple+light: sencillas y marciales con la propiedad Ligera (monje).
 */
export type WeaponProficiency = 'martial' | 'simple' | 'simple+finesse-light' | 'simple+light';
export const WEAPON_PROFICIENCIES: WeaponProficiency[] = ['martial', 'simple', 'simple+finesse-light', 'simple+light'];

export function isWeaponProficient(proficiency: WeaponProficiency, weapon: { simple: boolean; finesse: boolean; light: boolean }): boolean {
  if (weapon.simple) return true;
  switch (proficiency) {
    case 'martial':
      return true;
    case 'simple+finesse-light':
      return weapon.finesse || weapon.light;
    case 'simple+light':
      return weapon.light;
    default:
      return false;
  }
}

/** Cómo progresa la magia de una clase: completa, media (paladín, explorador) o de pacto (brujo). */
export type CasterProgression = 'full' | 'half' | 'pact';
export const CASTER_PROGRESSIONS: CasterProgression[] = ['full', 'half', 'pact'];

/** Nivel de conjuro más alto que se puede lanzar con una progresión a un nivel de personaje. */
export function maxSpellLevel(progression: CasterProgression | null, level: number): number | null {
  const lvl = Math.max(1, Math.min(level, MAX_LEVEL));
  switch (progression) {
    case 'full':
      return Math.min(9, Math.ceil(lvl / 2));
    case 'half':
      return Math.min(5, Math.ceil(lvl / 4));
    case 'pact':
      // Magia de pacto hasta nivel 5 y Arcanum místico de 6 a 9.
      if (lvl >= 17) return 9;
      if (lvl >= 15) return 8;
      if (lvl >= 13) return 7;
      if (lvl >= 11) return 6;
      return Math.min(5, Math.ceil(lvl / 2));
    default:
      return null;
  }
}

export const MAX_LEVEL = 20;

export const SPELL_SCHOOLS = {
  abjuration: { es: 'Abjuración', en: 'Abjuration' },
  conjuration: { es: 'Conjuración', en: 'Conjuration' },
  divination: { es: 'Adivinación', en: 'Divination' },
  enchantment: { es: 'Encantamiento', en: 'Enchantment' },
  evocation: { es: 'Evocación', en: 'Evocation' },
  illusion: { es: 'Ilusión', en: 'Illusion' },
  necromancy: { es: 'Nigromancia', en: 'Necromancy' },
  transmutation: { es: 'Transmutación', en: 'Transmutation' },
} as const satisfies Record<string, Localized>;

export type SpellSchool = keyof typeof SPELL_SCHOOLS;
export const SPELL_SCHOOL_IDS = Object.keys(SPELL_SCHOOLS) as SpellSchool[];

/** Conjunto estándar de puntuaciones. */
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;

/** Coste de compra por puntos (27 puntos, puntuaciones de 8 a 15). */
export const POINT_BUY_COST: Record<number, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
export const POINT_BUY_BUDGET = 27;
