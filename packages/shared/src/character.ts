import { z } from 'zod';
import {
  MAX_LEVEL,
  POINT_BUY_BUDGET,
  POINT_BUY_COST,
  SKILLS,
  SKILL_IDS,
  SPELL_SCHOOL_IDS,
  STANDARD_ARRAY,
  isWeaponProficient,
  type SpellSchool,
  type SkillId,
  type WeaponProficiency,
} from './srd.js';
import { DEFAULT_RULES, normalizeRef, rulesSelectionSchema, type Rules, type RulesClass } from './rules.js';
import { ABILITIES, abilityModifier, proficiencyBonus, type AbilityKey } from './types.js';

const abilityEnum = z.enum(['str', 'dex', 'con', 'int', 'wis', 'cha']);
const scoreSchema = z.number().int().min(3).max(20);

export const abilityScoresSchema = z.object({
  str: scoreSchema,
  dex: scoreSchema,
  con: scoreSchema,
  int: scoreSchema,
  wis: scoreSchema,
  cha: scoreSchema,
});
export type AbilityScores = z.infer<typeof abilityScoresSchema>;

export const backgroundBonusSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('2-1'), plus2: abilityEnum, plus1: abilityEnum }),
  z.object({ mode: z.literal('1-1-1') }),
]);
export type BackgroundBonus = z.infer<typeof backgroundBonusSchema>;

// ---------- Inventario y conjuros ----------

const entryId = z.string().min(1).max(40);

/** Referencia a contenido de un libro (`srd-2024:wizard`). Las viejas sin libro se completan al leer. */
const contentRef = z.string().min(1).max(120);

/**
 * Datos de juego de un objeto del compendio, guardados con el objeto del inventario.
 * Los rellena el servidor a partir del compendio (en inglés) cuando el objeto tiene `ref`.
 */
export const itemStatsSchema = z.object({
  weapon: z
    .object({
      damage: z.string().max(40),
      damageType: z.string().max(30).nullable(),
      simple: z.boolean(),
      finesse: z.boolean(),
      light: z.boolean(),
      thrown: z.boolean(),
      ranged: z.boolean(),
    })
    .optional(),
  armor: z
    .object({
      acBase: z.number().int().min(0).max(30),
      addDex: z.boolean(),
      dexCap: z.number().int().min(0).max(10).nullable(),
      shield: z.boolean(),
    })
    .optional(),
  /** +1, +2 o +3 de armas, armaduras y escudos mágicos. */
  magicBonus: z.number().int().min(0).max(3).optional(),
  /** Bono a las tiradas de ataque de conjuro (por ejemplo, Varita del mago de guerra). */
  spellAttackBonus: z.number().int().min(0).max(3).optional(),
});
export type ItemStats = z.infer<typeof itemStatsSchema>;

export const inventoryItemSchema = z.object({
  id: entryId,
  name: z.string().trim().min(1).max(80),
  quantity: z.number().int().min(0).max(9999).default(1),
  /** Peso unitario en libras. */
  weight: z.number().min(0).max(9999).default(0),
  equipped: z.boolean().default(false),
  notes: z.string().max(4000).default(''),
  /** Clave del objeto en el compendio, si se agregó desde ahí. */
  ref: z.string().max(80).optional(),
  stats: itemStatsSchema.optional(),
});
export type InventoryItem = z.infer<typeof inventoryItemSchema>;

const coins = z.number().int().min(0).max(9_999_999).default(0);
export const currencySchema = z.object({ cp: coins, sp: coins, ep: coins, gp: coins, pp: coins });
export type Currency = z.infer<typeof currencySchema>;
export const EMPTY_CURRENCY: Currency = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };

export const spellEntrySchema = z.object({
  id: entryId,
  name: z.string().trim().min(1).max(80),
  /** 0 = truco. */
  level: z.number().int().min(0).max(9),
  school: z.enum(SPELL_SCHOOL_IDS as [SpellSchool, ...SpellSchool[]]).nullable().default(null),
  prepared: z.boolean().default(false),
  notes: z.string().max(6000).default(''),
  /** Clave del conjuro en el compendio, si se agregó desde ahí. */
  ref: z.string().max(80).optional(),
});
export type SpellEntry = z.infer<typeof spellEntrySchema>;

/** Partes de la hoja que el jugador edita durante la partida, sin pasar por el cuestionario. */
export const characterExtrasSchema = z.object({
  inventory: z.array(inventoryItemSchema).max(200).optional(),
  currency: currencySchema.optional(),
  spells: z.array(spellEntrySchema).max(300).optional(),
});
export type CharacterExtras = z.infer<typeof characterExtrasSchema>;

/** Lo que el jugador elige en el cuestionario. Es lo que se guarda en `characters.data`. */
export const characterInputSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    /** Reglas del personaje: sistema y libros. No cambian después de crearlo. */
    rules: rulesSelectionSchema.default(DEFAULT_RULES),
    /** Referencias a los libros: `srd-2024:elf`. */
    speciesId: contentRef,
    size: z.enum(['tiny', 'small', 'medium', 'large']),
    classId: contentRef,
    backgroundId: contentRef,
    scoreMethod: z.enum(['standard', 'pointBuy']),
    baseScores: abilityScoresSchema,
    backgroundBonus: backgroundBonusSchema,
    classSkills: z.array(z.enum(SKILL_IDS as [SkillId, ...SkillId[]])),
    notes: z.string().max(4000).default(''),
    /** Nivel del personaje (1 a 20). */
    level: z.number().int().min(1).max(MAX_LEVEL).default(1),
    /** Subclase, elegida desde el nivel 3. */
    subclassId: contentRef.nullable().default(null),
    /** PV actuales; si falta, se usa el máximo. */
    currentHp: z.number().int().min(0).optional(),
    inventory: z.array(inventoryItemSchema).max(200).default([]),
    currency: currencySchema.default(EMPTY_CURRENCY),
    spells: z.array(spellEntrySchema).max(300).default([]),
  })
;

/** Problema con la subclase elegida, o `null` si es válida (o no hay ninguna). */
export function subclassIssueFor(rules: Rules, classId: string, level: number, subclassId: string | null | undefined): string | null {
  if (!subclassId) return null;
  const subclass = rules.subclasses[subclassId];
  if (!subclass) return 'Esa subclase no está en las reglas del personaje';
  if (subclass.class !== classId) return 'La subclase no es de tu clase';
  const minLevel = rules.classes[classId]?.subclassLevel ?? 3;
  if (level < minLevel) return `La subclase se elige a partir del nivel ${minLevel}`;
  return null;
}

export const subclassUpdateSchema = z.object({ subclassId: contentRef.nullable() });

export type CharacterInput = z.infer<typeof characterInputSchema>;

export interface RuleIssue {
  path: string[];
  message: string;
}

/**
 * Reglas de creación según los libros del personaje. Se usan en el servidor (validación)
 * y en el cuestionario (avisos).
 */
export function characterRuleIssues(
  input: Omit<CharacterInput, 'notes' | 'level' | 'subclassId' | 'currentHp' | 'inventory' | 'currency' | 'spells'>,
  rules: Rules,
): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const species = rules.species[input.speciesId];
  const cls = rules.classes[input.classId];
  const background = rules.backgrounds[input.backgroundId];
  if (!species) issues.push({ path: ['speciesId'], message: 'Esa especie no está en las reglas elegidas' });
  if (!cls) issues.push({ path: ['classId'], message: 'Esa clase no está en las reglas elegidas' });
  if (!background) issues.push({ path: ['backgroundId'], message: 'Ese trasfondo no está en las reglas elegidas' });
  if (!species || !cls || !background) return issues;

  if (!species.sizes.includes(input.size)) {
    issues.push({ path: ['size'], message: 'Tamaño no disponible para esta especie' });
  }

  const scores = ABILITIES.map((key) => input.baseScores[key]);
  if (input.scoreMethod === 'standard') {
    const sorted = [...scores].sort((a, b) => b - a);
    if (sorted.join(',') !== STANDARD_ARRAY.join(',')) {
      issues.push({ path: ['baseScores'], message: 'Usa cada valor del conjunto estándar una vez: 15, 14, 13, 12, 10, 8' });
    }
  } else {
    const outOfRange = scores.some((score) => POINT_BUY_COST[score] === undefined);
    const spent = scores.reduce((sum, score) => sum + (POINT_BUY_COST[score] ?? 0), 0);
    if (outOfRange) issues.push({ path: ['baseScores'], message: 'Con compra por puntos cada puntuación va de 8 a 15' });
    else if (spent > POINT_BUY_BUDGET) issues.push({ path: ['baseScores'], message: `Gastaste ${spent} de ${POINT_BUY_BUDGET} puntos` });
  }

  const allowed: readonly AbilityKey[] = background.abilities;
  if (input.backgroundBonus.mode === '2-1') {
    const { plus2, plus1 } = input.backgroundBonus;
    if (plus2 === plus1) issues.push({ path: ['backgroundBonus'], message: 'El +2 y el +1 van en características distintas' });
    if (!allowed.includes(plus2) || !allowed.includes(plus1)) {
      issues.push({ path: ['backgroundBonus'], message: 'Solo puedes aumentar las características de tu trasfondo' });
    }
  }

  const backgroundSkills: readonly SkillId[] = background.skills;
  const options: readonly SkillId[] | null = cls.skillOptions;
  const unique = new Set(input.classSkills);
  if (unique.size !== input.classSkills.length) issues.push({ path: ['classSkills'], message: 'Habilidades repetidas' });
  if (input.classSkills.length !== cls.skillChoices) {
    issues.push({ path: ['classSkills'], message: `Elige ${cls.skillChoices} habilidades de clase` });
  }
  for (const skill of input.classSkills) {
    if (options && !options.includes(skill)) issues.push({ path: ['classSkills'], message: `${skill} no está en la lista de la clase` });
    if (backgroundSkills.includes(skill)) issues.push({ path: ['classSkills'], message: `${skill} ya te la da el trasfondo` });
  }

  return issues;
}

export interface ComputedSheet {
  level: number;
  proficiencyBonus: number;
  scores: AbilityScores;
  modifiers: Record<AbilityKey, number>;
  saves: Record<AbilityKey, { bonus: number; proficient: boolean }>;
  skills: Record<SkillId, { bonus: number; proficient: boolean }>;
  maxHp: number;
  currentHp: number;
  armorClass: number;
  initiative: number;
  speed: number;
  passivePerception: number;
  hitDie: number;
  /** Capacidad de carga en libras (Fuerza × 15). */
  carryingCapacity: number;
  /** Peso total del inventario en libras. */
  carriedWeight: number;
  spellcasting: { ability: AbilityKey; saveDc: number; attackBonus: number } | null;
  /** Bono a los ataques de conjuro por objetos equipados. */
  spellAttackItemBonus: number;
  /** Competencia con armas de la clase. */
  weaponProficiency: WeaponProficiency;
  /** Referencias que el personaje usa y que no están en sus libros (por ejemplo, un libro borrado). */
  missingContent: string[];
}

/**
 * CA según el equipo puesto: la mejor armadura equipada (o 10 sin armadura) con la
 * Destreza que permita, más el escudo y los bonos mágicos.
 */
function armorClassFrom(equipped: InventoryItem[], dexMod: number): number {
  let body = 10 + dexMod;
  let shield = 0;
  for (const item of equipped) {
    const armor = item.stats?.armor;
    if (!armor) continue;
    const bonus = item.stats?.magicBonus ?? 0;
    if (armor.shield) {
      shield = Math.max(shield, armor.acBase + bonus);
      continue;
    }
    const dex = armor.addDex ? (armor.dexCap !== null ? Math.min(dexMod, armor.dexCap) : dexMod) : 0;
    body = Math.max(body, armor.acBase + dex + bonus);
  }
  return body + shield;
}

/** Tirada de ataque y daño de un arma del inventario para un personaje. */
export function weaponAttack(
  input: CharacterInput,
  sheet: ComputedSheet,
  item: InventoryItem,
): { attackBonus: number; damage: string; damageType: string | null; ability: AbilityKey; proficient: boolean } | null {
  const weapon = item.stats?.weapon;
  if (!weapon) return null;
  // Sutil: la mejor de FUE y DES. A distancia (no arrojadiza): DES. Cuerpo a cuerpo: FUE.
  const ability: AbilityKey = weapon.finesse
    ? sheet.modifiers.dex > sheet.modifiers.str
      ? 'dex'
      : 'str'
    : weapon.ranged
      ? 'dex'
      : 'str';
  const proficient = isWeaponProficient(sheet.weaponProficiency, weapon);
  const bonus = item.stats?.magicBonus ?? 0;
  const damageMod = sheet.modifiers[ability] + bonus;
  return {
    attackBonus: sheet.modifiers[ability] + (proficient ? sheet.proficiencyBonus : 0) + bonus,
    damage: damageMod === 0 ? weapon.damage : `${weapon.damage}${damageMod > 0 ? '+' : ''}${damageMod}`,
    damageType: weapon.damageType,
    ability,
    proficient,
  };
}

/** Completa los campos que agregaron versiones más nuevas, para personajes guardados antes. */
/** Subclases guardadas con su id anterior a los libros. */
const LEGACY_SUBCLASS: Record<string, string> = { openHand: 'open-hand' };

/**
 * Completa los campos que agregaron versiones más nuevas, para personajes guardados antes.
 * Los personajes anteriores a los libros usan el SRD y sus referencias no tienen libro.
 */
export function withDefaults(
  data: Omit<CharacterInput, 'rules' | 'level' | 'subclassId' | 'inventory' | 'currency' | 'spells'> & Partial<CharacterInput>,
): CharacterInput {
  const subclass = data.subclassId ? (LEGACY_SUBCLASS[data.subclassId] ?? data.subclassId) : null;
  return {
    ...data,
    rules: data.rules ?? DEFAULT_RULES,
    speciesId: normalizeRef(data.speciesId),
    classId: normalizeRef(data.classId),
    backgroundId: normalizeRef(data.backgroundId),
    subclassId: subclass ? normalizeRef(subclass) : null,
    level: data.level ?? 1,
    inventory: (data.inventory ?? []).map((item) => (item.ref ? { ...item, ref: normalizeRef(item.ref) } : item)),
    currency: { ...EMPTY_CURRENCY, ...data.currency },
    spells: (data.spells ?? []).map((spell) => (spell.ref ? { ...spell, ref: normalizeRef(spell.ref) } : spell)),
  };
}

/** Clase de reemplazo cuando la del personaje no está en sus libros: la hoja se puede abrir igual. */
const MISSING_CLASS: RulesClass = {
  ref: '',
  book: '',
  name: '?',
  desc: '',
  hitDie: 8,
  primary: ['str'],
  saves: ['str', 'con'],
  skillChoices: 0,
  skillOptions: null,
  weaponProficiency: 'simple',
  armorProficiency: [],
  spellcasting: null,
  subclassLevel: 3,
  styles: [],
  features: [],
};

/**
 * PV máximos con PV promedio: el dado de golpe completo a nivel 1 y, en cada nivel
 * siguiente, la mitad del dado más 1. Cada nivel suma la Constitución (mínimo 1 PV por nivel).
 */
export function maxHitPoints(hitDie: number, level: number, conMod: number): number {
  const first = Math.max(1, hitDie + conMod);
  const perLevel = Math.max(1, hitDie / 2 + 1 + conMod);
  return first + (level - 1) * perLevel;
}

export const levelUpdateSchema = z.object({ level: z.number().int().min(1).max(MAX_LEVEL) });

/** Calcula la hoja a partir de lo elegido en el cuestionario y del nivel. */
export function computeSheet(input: CharacterInput, rules: Rules): ComputedSheet {
  const level = Math.max(1, Math.min(input.level ?? 1, MAX_LEVEL));
  const pb = proficiencyBonus(level);
  const cls = rules.classes[input.classId] ?? MISSING_CLASS;
  const background = rules.backgrounds[input.backgroundId];
  const species = rules.species[input.speciesId];
  const missingContent = [
    rules.classes[input.classId] ? null : input.classId,
    background ? null : input.backgroundId,
    species ? null : input.speciesId,
    input.subclassId && !rules.subclasses[input.subclassId] ? input.subclassId : null,
  ].filter((ref): ref is string => ref !== null);

  const scores = { ...input.baseScores };
  if (input.backgroundBonus.mode === '2-1') {
    scores[input.backgroundBonus.plus2] += 2;
    scores[input.backgroundBonus.plus1] += 1;
  } else {
    for (const key of background?.abilities ?? []) scores[key] += 1;
  }
  for (const key of ABILITIES) scores[key] = Math.min(scores[key], 20);

  const modifiers = Object.fromEntries(ABILITIES.map((key) => [key, abilityModifier(scores[key])])) as Record<AbilityKey, number>;

  const saveProficiencies: readonly AbilityKey[] = cls.saves;
  const saves = Object.fromEntries(
    ABILITIES.map((key) => {
      const proficient = saveProficiencies.includes(key);
      return [key, { bonus: modifiers[key] + (proficient ? pb : 0), proficient }];
    }),
  ) as ComputedSheet['saves'];

  const proficientSkills = new Set<SkillId>([...input.classSkills, ...(background?.skills ?? [])]);
  const skills = Object.fromEntries(
    SKILL_IDS.map((id) => {
      const proficient = proficientSkills.has(id);
      return [id, { bonus: modifiers[SKILLS[id].ability] + (proficient ? pb : 0), proficient }];
    }),
  ) as ComputedSheet['skills'];

  const maxHp = maxHitPoints(cls.hitDie, level, modifiers.con);
  const equipped = (input.inventory ?? []).filter((item) => item.equipped && item.stats);
  const spellAttackItemBonus = Math.max(0, ...equipped.map((item) => item.stats?.spellAttackBonus ?? 0));
  const castingAbility = cls.spellcasting?.ability;
  const carriedWeight = (input.inventory ?? []).reduce((sum, item) => sum + item.weight * item.quantity, 0);

  return {
    level,
    proficiencyBonus: pb,
    scores,
    modifiers,
    saves,
    skills,
    maxHp,
    currentHp: Math.min(input.currentHp ?? maxHp, maxHp),
    armorClass: armorClassFrom(equipped, modifiers.dex),
    initiative: modifiers.dex,
    speed: species?.speed ?? 30,
    passivePerception: 10 + skills.perception.bonus,
    hitDie: cls.hitDie,
    carryingCapacity: scores.str * 15,
    carriedWeight: Math.round(carriedWeight * 100) / 100,
    spellcasting: castingAbility
      ? {
          ability: castingAbility,
          saveDc: 8 + pb + modifiers[castingAbility],
          attackBonus: pb + modifiers[castingAbility] + spellAttackItemBonus,
        }
      : null,
    spellAttackItemBonus,
    weaponProficiency: cls.weaponProficiency,
    missingContent,
  };
}

/**
 * Bonificador de ataque de conjuro. Si la clase no lanza conjuros (por ejemplo, un
 * guerrero con la dote Iniciado en la magia), se usa la mejor de INT, SAB y CAR.
 */
export function spellAttackBonus(sheet: ComputedSheet): number {
  if (sheet.spellcasting) return sheet.spellcasting.attackBonus;
  return sheet.proficiencyBonus + Math.max(sheet.modifiers.int, sheet.modifiers.wis, sheet.modifiers.cha) + sheet.spellAttackItemBonus;
}

/** Da formato a un modificador: 2 → "+2", -1 → "−1". */
export function formatModifier(value: number): string {
  return value >= 0 ? `+${value}` : `−${Math.abs(value)}`;
}
