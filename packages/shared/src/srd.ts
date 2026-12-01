/**
 * Datos mínimos del SRD 5.2 (reglas 2024) para el cuestionario del MVP.
 *
 * Solo incluye lo necesario para crear un personaje de nivel 1: clases,
 * especies, trasfondos y habilidades. El contenido completo (conjuros,
 * objetos, rasgos, monstruos) se empaquetará desde Open5e más adelante.
 *
 * Contenido del SRD 5.2 de Wizards of the Coast, bajo CC-BY-4.0.
 * Ver docs/contenido-y-licencias.md.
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

export interface ClassData {
  name: Localized;
  hitDie: 6 | 8 | 10 | 12;
  primary: AbilityKey[];
  saves: [AbilityKey, AbilityKey];
  skillChoices: number;
  /** `null` significa "cualquier habilidad". */
  skillOptions: SkillId[] | null;
  styles: PlayStyle[];
  /** Característica para lanzar conjuros, si la clase los lanza desde nivel 1 o 2. */
  spellcasting?: AbilityKey;
}

/**
 * Competencia con armas por clase (reglas 2024, nivel 1):
 * - martial: armas sencillas y marciales;
 * - simple: solo sencillas;
 * - simple+finesse-light: sencillas y marciales con la propiedad Sutil o Ligera (pícaro);
 * - simple+light: sencillas y marciales con la propiedad Ligera (monje).
 */
export const CLASS_WEAPON_PROFICIENCY: Record<string, 'martial' | 'simple' | 'simple+finesse-light' | 'simple+light'> = {
  barbarian: 'martial',
  fighter: 'martial',
  paladin: 'martial',
  ranger: 'martial',
  rogue: 'simple+finesse-light',
  monk: 'simple+light',
  bard: 'simple',
  cleric: 'simple',
  druid: 'simple',
  sorcerer: 'simple',
  warlock: 'simple',
  wizard: 'simple',
};

export function isWeaponProficient(classId: string, weapon: { simple: boolean; finesse: boolean; light: boolean }): boolean {
  if (weapon.simple) return true;
  switch (CLASS_WEAPON_PROFICIENCY[classId]) {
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

export const CLASSES = {
  barbarian: {
    name: { es: 'Bárbaro', en: 'Barbarian' },
    hitDie: 12,
    primary: ['str'],
    saves: ['str', 'con'],
    skillChoices: 2,
    skillOptions: ['animalHandling', 'athletics', 'intimidation', 'nature', 'perception', 'survival'],
    styles: ['melee'],
  },
  bard: {
    name: { es: 'Bardo', en: 'Bard' },
    hitDie: 8,
    primary: ['cha'],
    saves: ['dex', 'cha'],
    skillChoices: 3,
    skillOptions: null,
    styles: ['magic', 'support'],
    spellcasting: 'cha',
  },
  cleric: {
    name: { es: 'Clérigo', en: 'Cleric' },
    hitDie: 8,
    primary: ['wis'],
    saves: ['wis', 'cha'],
    skillChoices: 2,
    skillOptions: ['history', 'insight', 'medicine', 'persuasion', 'religion'],
    styles: ['support', 'magic'],
    spellcasting: 'wis',
  },
  druid: {
    name: { es: 'Druida', en: 'Druid' },
    hitDie: 8,
    primary: ['wis'],
    saves: ['int', 'wis'],
    skillChoices: 2,
    skillOptions: ['arcana', 'animalHandling', 'insight', 'medicine', 'nature', 'perception', 'religion', 'survival'],
    styles: ['magic', 'support'],
    spellcasting: 'wis',
  },
  fighter: {
    name: { es: 'Guerrero', en: 'Fighter' },
    hitDie: 10,
    primary: ['str', 'dex'],
    saves: ['str', 'con'],
    skillChoices: 2,
    skillOptions: [
      'acrobatics', 'animalHandling', 'athletics', 'history', 'insight',
      'intimidation', 'persuasion', 'perception', 'survival',
    ],
    styles: ['melee', 'ranged'],
  },
  monk: {
    name: { es: 'Monje', en: 'Monk' },
    hitDie: 8,
    primary: ['dex', 'wis'],
    saves: ['str', 'dex'],
    skillChoices: 2,
    skillOptions: ['acrobatics', 'athletics', 'history', 'insight', 'religion', 'stealth'],
    styles: ['melee', 'stealth'],
  },
  paladin: {
    name: { es: 'Paladín', en: 'Paladin' },
    hitDie: 10,
    primary: ['str', 'cha'],
    saves: ['wis', 'cha'],
    skillChoices: 2,
    skillOptions: ['athletics', 'insight', 'intimidation', 'medicine', 'persuasion', 'religion'],
    styles: ['melee', 'support'],
    spellcasting: 'cha',
  },
  ranger: {
    name: { es: 'Explorador', en: 'Ranger' },
    hitDie: 10,
    primary: ['dex', 'wis'],
    saves: ['str', 'dex'],
    skillChoices: 3,
    skillOptions: [
      'animalHandling', 'athletics', 'insight', 'investigation',
      'nature', 'perception', 'stealth', 'survival',
    ],
    styles: ['ranged', 'stealth'],
    spellcasting: 'wis',
  },
  rogue: {
    name: { es: 'Pícaro', en: 'Rogue' },
    hitDie: 8,
    primary: ['dex'],
    saves: ['dex', 'int'],
    skillChoices: 4,
    skillOptions: [
      'acrobatics', 'athletics', 'deception', 'insight', 'intimidation',
      'investigation', 'perception', 'persuasion', 'sleightOfHand', 'stealth',
    ],
    styles: ['stealth', 'ranged'],
  },
  sorcerer: {
    name: { es: 'Hechicero', en: 'Sorcerer' },
    hitDie: 6,
    primary: ['cha'],
    saves: ['con', 'cha'],
    skillChoices: 2,
    skillOptions: ['arcana', 'deception', 'insight', 'intimidation', 'persuasion', 'religion'],
    styles: ['magic'],
    spellcasting: 'cha',
  },
  warlock: {
    name: { es: 'Brujo', en: 'Warlock' },
    hitDie: 8,
    primary: ['cha'],
    saves: ['wis', 'cha'],
    skillChoices: 2,
    skillOptions: ['arcana', 'deception', 'history', 'intimidation', 'investigation', 'nature', 'religion'],
    styles: ['magic', 'ranged'],
    spellcasting: 'cha',
  },
  wizard: {
    name: { es: 'Mago', en: 'Wizard' },
    hitDie: 6,
    primary: ['int'],
    saves: ['int', 'wis'],
    skillChoices: 2,
    skillOptions: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'nature', 'religion'],
    styles: ['magic'],
    spellcasting: 'int',
  },
} as const satisfies Record<string, ClassData>;

export type ClassId = keyof typeof CLASSES;
export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];

export interface SpeciesData {
  name: Localized;
  sizes: ('small' | 'medium')[];
  speed: number;
}

export const SPECIES = {
  dragonborn: { name: { es: 'Dracónido', en: 'Dragonborn' }, sizes: ['medium'], speed: 30 },
  dwarf: { name: { es: 'Enano', en: 'Dwarf' }, sizes: ['medium'], speed: 30 },
  elf: { name: { es: 'Elfo', en: 'Elf' }, sizes: ['medium'], speed: 30 },
  gnome: { name: { es: 'Gnomo', en: 'Gnome' }, sizes: ['small'], speed: 30 },
  goliath: { name: { es: 'Goliat', en: 'Goliath' }, sizes: ['medium'], speed: 35 },
  halfling: { name: { es: 'Mediano', en: 'Halfling' }, sizes: ['small'], speed: 30 },
  human: { name: { es: 'Humano', en: 'Human' }, sizes: ['medium', 'small'], speed: 30 },
  orc: { name: { es: 'Orco', en: 'Orc' }, sizes: ['medium'], speed: 30 },
  tiefling: { name: { es: 'Tiefling', en: 'Tiefling' }, sizes: ['medium', 'small'], speed: 30 },
} as const satisfies Record<string, SpeciesData>;

export type SpeciesId = keyof typeof SPECIES;
export const SPECIES_IDS = Object.keys(SPECIES) as SpeciesId[];

export interface BackgroundData {
  name: Localized;
  /** Las tres características que el trasfondo puede aumentar. */
  abilities: [AbilityKey, AbilityKey, AbilityKey];
  skills: [SkillId, SkillId];
  originFeat: Localized;
}

export const BACKGROUNDS = {
  acolyte: {
    name: { es: 'Acólito', en: 'Acolyte' },
    abilities: ['int', 'wis', 'cha'],
    skills: ['insight', 'religion'],
    originFeat: { es: 'Iniciado en la magia (Clérigo)', en: 'Magic Initiate (Cleric)' },
  },
  criminal: {
    name: { es: 'Criminal', en: 'Criminal' },
    abilities: ['dex', 'con', 'int'],
    skills: ['sleightOfHand', 'stealth'],
    originFeat: { es: 'Alerta', en: 'Alert' },
  },
  sage: {
    name: { es: 'Sabio', en: 'Sage' },
    abilities: ['con', 'int', 'wis'],
    skills: ['arcana', 'history'],
    originFeat: { es: 'Iniciado en la magia (Mago)', en: 'Magic Initiate (Wizard)' },
  },
  soldier: {
    name: { es: 'Soldado', en: 'Soldier' },
    abilities: ['str', 'dex', 'con'],
    skills: ['athletics', 'intimidation'],
    originFeat: { es: 'Atacante salvaje', en: 'Savage Attacker' },
  },
} as const satisfies Record<string, BackgroundData>;

export type BackgroundId = keyof typeof BACKGROUNDS;
export const BACKGROUND_IDS = Object.keys(BACKGROUNDS) as BackgroundId[];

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

/** Sugiere clases según los estilos de juego elegidos en el cuestionario, de mejor a peor coincidencia. */
export function suggestClasses(styles: PlayStyle[]): ClassId[] {
  if (styles.length === 0) return [];
  return CLASS_IDS.map((id) => ({
    id,
    score: (CLASSES[id].styles as readonly PlayStyle[]).filter((style) => styles.includes(style)).length,
  }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.id);
}

// ---------- Niveles y acceso a conjuros ----------

export const MAX_LEVEL = 20;

/**
 * Cómo progresa la magia de cada clase (reglas 2024):
 * - full: lanzadores completos (bardo, clérigo, druida, hechicero, mago);
 * - half: medio lanzadores (paladín, explorador), sin trucos de clase;
 * - pact: magia de pacto del brujo (hasta nivel 5) y Arcanum místico (6 a 9);
 * - null: la clase no lanza conjuros.
 */
export const CLASS_CASTER: Record<ClassId, 'full' | 'half' | 'pact' | null> = {
  barbarian: null,
  bard: 'full',
  cleric: 'full',
  druid: 'full',
  fighter: null,
  monk: null,
  paladin: 'half',
  ranger: 'half',
  rogue: null,
  sorcerer: 'full',
  warlock: 'pact',
  wizard: 'full',
};

/** Nivel de conjuro más alto que la clase puede lanzar a un nivel de personaje, o `null` si no lanza conjuros. */
export function maxSpellLevel(classId: ClassId, level: number): number | null {
  const lvl = Math.max(1, Math.min(level, MAX_LEVEL));
  switch (CLASS_CASTER[classId]) {
    case 'full':
      return Math.min(9, Math.ceil(lvl / 2));
    case 'half':
      return Math.min(5, Math.ceil(lvl / 4));
    case 'pact':
      if (lvl >= 17) return 9;
      if (lvl >= 15) return 8;
      if (lvl >= 13) return 7;
      if (lvl >= 11) return 6;
      return Math.min(5, Math.ceil(lvl / 2));
    default:
      return null;
  }
}

/** Una lista de conjuros a la que el personaje tiene acceso. */
export interface SpellList {
  /** Clase cuya lista de conjuros se usa. */
  classId: ClassId;
  cantrips: boolean;
  /** Nivel más alto (1 a 9); 0 si solo trucos. */
  maxLevel: number;
}

/** Listas de conjuro de la dote de origen Iniciado en la magia, según el trasfondo. */
const MAGIC_INITIATE: Partial<Record<BackgroundId, ClassId>> = { acolyte: 'cleric', sage: 'wizard' };

/**
 * Conjuros que un personaje puede ver y aprender: los de su clase hasta el nivel que
 * puede lanzar, más los trucos y conjuros de nivel 1 de Iniciado en la magia.
 */
export function spellAccess(character: { classId: ClassId; backgroundId: BackgroundId; level: number }): SpellList[] {
  const lists: SpellList[] = [];
  const max = maxSpellLevel(character.classId, character.level);
  if (max !== null) {
    lists.push({ classId: character.classId, cantrips: CLASS_CASTER[character.classId] !== 'half', maxLevel: max });
  }
  const initiate = MAGIC_INITIATE[character.backgroundId];
  if (initiate) lists.push({ classId: initiate, cantrips: true, maxLevel: 1 });
  return lists;
}

/** Si un conjuro (por nivel y clases) está en alguna de las listas. */
export function canAccessSpell(lists: SpellList[], spell: { level: number; classes: readonly string[] }): boolean {
  return lists.some(
    (list) =>
      spell.classes.includes(list.classId) && (spell.level === 0 ? list.cantrips : spell.level <= list.maxLevel),
  );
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

// ---------- Subclases ----------

/** Nivel en el que todas las clases eligen subclase (reglas 2024). */
export const SUBCLASS_LEVEL = 3;

export interface SubclassData {
  classId: ClassId;
  name: Localized;
}

/** Subclases del SRD 5.2 (una por clase). Se pueden agregar más con una clave nueva. */
export const SUBCLASSES = {
  berserker: { classId: 'barbarian', name: { es: 'Senda del Berserker', en: 'Path of the Berserker' } },
  lore: { classId: 'bard', name: { es: 'Colegio del Conocimiento', en: 'College of Lore' } },
  life: { classId: 'cleric', name: { es: 'Dominio de la Vida', en: 'Life Domain' } },
  land: { classId: 'druid', name: { es: 'Círculo de la Tierra', en: 'Circle of the Land' } },
  champion: { classId: 'fighter', name: { es: 'Campeón', en: 'Champion' } },
  openHand: { classId: 'monk', name: { es: 'Guerrero de la Mano Abierta', en: 'Warrior of the Open Hand' } },
  devotion: { classId: 'paladin', name: { es: 'Juramento de Devoción', en: 'Oath of Devotion' } },
  hunter: { classId: 'ranger', name: { es: 'Cazador', en: 'Hunter' } },
  thief: { classId: 'rogue', name: { es: 'Ladrón', en: 'Thief' } },
  draconic: { classId: 'sorcerer', name: { es: 'Hechicería Dracónica', en: 'Draconic Sorcery' } },
  fiend: { classId: 'warlock', name: { es: 'Patrón Infernal', en: 'Fiend Patron' } },
  evoker: { classId: 'wizard', name: { es: 'Evocador', en: 'Evoker' } },
} as const satisfies Record<string, SubclassData>;

export type SubclassId = keyof typeof SUBCLASSES;
export const SUBCLASS_IDS = Object.keys(SUBCLASSES) as SubclassId[];

/** Subclases que puede elegir una clase. */
export function subclassesOf(classId: ClassId): SubclassId[] {
  return SUBCLASS_IDS.filter((id) => SUBCLASSES[id].classId === classId);
}
