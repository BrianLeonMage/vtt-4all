/**
 * Formato de libros de reglas, versión 1 (borrador). Ver docs/formato-libros.md.
 *
 * Un libro es un paquete de datos para un sistema. Estos esquemas validan un libro del
 * sistema `dnd5e-2024`; todavía no están conectados al servidor ni al compendio.
 */
import { z } from 'zod';
import { LOCALES, type AbilityKey } from './types.js';
import { SKILL_IDS, SPELL_SCHOOL_IDS, type SkillId, type SpellSchool } from './srd.js';

export const BOOK_FORMAT_VERSION = 1;

/** Sistemas que el código sabe manejar. */
export const SYSTEM_IDS = ['dnd5e-2024'] as const;
export type SystemId = (typeof SYSTEM_IDS)[number];

// ---------- Claves y referencias ----------

/** Clave de una entrada dentro de su libro: `fire-bolt`, `oath-of-glory`. */
export const entryKeySchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Usa minúsculas, números y guiones');

/** Id de un libro: mismas reglas que una clave. */
export const bookIdSchema = entryKeySchema;

/** Referencia a una entrada: `clave` (mismo libro) o `libro:clave` (otro libro). */
export const refSchema = z.string().regex(/^([a-z0-9]+(-[a-z0-9]+)*:)?[a-z0-9]+(-[a-z0-9]+)*$/, 'Referencia inválida');

/** Separa una referencia en libro y clave. Sin prefijo, es del libro `currentBook`. */
export function parseRef(ref: string, currentBook: string): { book: string; key: string } {
  const index = ref.indexOf(':');
  return index === -1 ? { book: currentBook, key: ref } : { book: ref.slice(0, index), key: ref.slice(index + 1) };
}

// ---------- Manifiesto ----------

const semver = z.string().regex(/^\d+\.\d+\.\d+$/, 'Usa una versión como 1.0.0');

export const bookManifestSchema = z
  .object({
    id: bookIdSchema,
    name: z.string().trim().min(1).max(120),
    version: semver,
    system: z.enum(SYSTEM_IDS),
    systemVersion: semver.optional(),
    kind: z.enum(['base', 'supplement']),
    requires: z.array(bookIdSchema).max(20).default([]),
    language: z.enum(LOCALES),
    description: z.string().max(4000).default(''),
    authors: z.array(z.string().max(120)).max(20).default([]),
    license: z.string().max(80).optional(),
    attribution: z.string().max(2000).optional(),
    url: z.string().url().max(500).optional(),
  })
  .superRefine((book, ctx) => {
    if (book.kind === 'supplement' && book.requires.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['requires'], message: 'Un suplemento depende de al menos un libro' });
    }
    if (book.requires.includes(book.id)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['requires'], message: 'Un libro no puede depender de sí mismo' });
    }
  });
export type BookManifest = z.infer<typeof bookManifestSchema>;

// ---------- Piezas comunes ----------

const ability = z.enum(['str', 'dex', 'con', 'int', 'wis', 'cha'] as [AbilityKey, ...AbilityKey[]]);
const skill = z.enum(SKILL_IDS as [SkillId, ...SkillId[]]);
const text = (max = 20000) => z.string().max(max).default('');
const name = z.string().trim().min(1).max(120);
const level = z.number().int().min(1).max(20);

/** Rasgo de texto. Los efectos mecánicos quedan fuera de la v1. */
export const featureSchema = z.object({
  level,
  name,
  desc: text(),
});
export type BookFeature = z.infer<typeof featureSchema>;

const namedText = z.object({ name: z.string().max(120).default(''), desc: text() });

// ---------- Contenido de personajes ----------

export const bookClassSchema = z.object({
  key: entryKeySchema,
  name,
  desc: text(),
  hitDie: z.union([z.literal(6), z.literal(8), z.literal(10), z.literal(12)]),
  primary: z.array(ability).min(1).max(3),
  saves: z.tuple([ability, ability]),
  skillChoices: z.number().int().min(0).max(18),
  /** `null` = cualquier habilidad. */
  skillOptions: z.array(skill).nullable(),
  weaponProficiency: z.enum(['martial', 'simple', 'simple+finesse-light', 'simple+light']),
  armorProficiency: z.array(z.enum(['light', 'medium', 'heavy', 'shields'])).default([]),
  spellcasting: z
    .object({
      ability,
      progression: z.enum(['full', 'half', 'pact']),
      /** Si la clase aprende trucos de su lista. */
      cantrips: z.boolean(),
    })
    .nullable()
    .default(null),
  subclassLevel: level.default(3),
  styles: z.array(z.enum(['melee', 'ranged', 'magic', 'support', 'stealth'])).default([]),
  features: z.array(featureSchema).max(200).default([]),
});
export type BookClass = z.infer<typeof bookClassSchema>;

export const bookSubclassSchema = z.object({
  key: entryKeySchema,
  name,
  desc: text(),
  /** Clase a la que pertenece: `wizard` o `srd-2024:wizard`. */
  class: refSchema,
  features: z.array(featureSchema).max(200).default([]),
  /** Conjuros siempre preparados desde un nivel de personaje. */
  alwaysPrepared: z.array(z.object({ level, spells: z.array(refSchema).max(20) })).max(20).default([]),
  /** Conjuros que se suman a la lista de la clase. */
  spellListAdditions: z.array(refSchema).max(100).default([]),
});
export type BookSubclass = z.infer<typeof bookSubclassSchema>;

export const bookSpeciesSchema = z.object({
  key: entryKeySchema,
  name,
  desc: text(),
  sizes: z.array(z.enum(['tiny', 'small', 'medium', 'large'])).min(1),
  speed: z.number().int().min(0).max(120),
  traits: z.array(namedText).max(40).default([]),
});
export type BookSpecies = z.infer<typeof bookSpeciesSchema>;

export const bookBackgroundSchema = z.object({
  key: entryKeySchema,
  name,
  desc: text(),
  abilities: z.tuple([ability, ability, ability]),
  skills: z.tuple([skill, skill]),
  tools: z.string().max(200).default(''),
  equipment: text(2000),
  /** Dote de origen: `magic-initiate` o `srd-2024:magic-initiate`. */
  feat: refSchema.nullable().default(null),
  featOptions: z
    .object({
      /** Clase cuya lista de conjuros usa la dote (Iniciado en la magia). */
      spellList: refSchema.optional(),
    })
    .default({}),
});
export type BookBackground = z.infer<typeof bookBackgroundSchema>;

// ---------- Compendio (mismos campos que hoy en compendium.ts) ----------

export const bookFeatSchema = z.object({
  key: entryKeySchema,
  name,
  type: z.string().max(40),
  prerequisite: z.string().max(200).default(''),
  desc: text(),
  benefits: z.array(namedText).max(40).default([]),
});

export const bookSpellSchema = z.object({
  key: entryKeySchema,
  name,
  level: z.number().int().min(0).max(9),
  school: z.enum(SPELL_SCHOOL_IDS as [SpellSchool, ...SpellSchool[]]),
  castingTime: z.string().max(300),
  ritual: z.boolean().default(false),
  concentration: z.boolean().default(false),
  range: z.string().max(300),
  components: z.object({ v: z.boolean(), s: z.boolean(), m: z.boolean(), material: z.string().max(300).nullable().default(null) }),
  duration: z.string().max(300),
  /** Referencias a clases: `wizard`, `srd-2024:wizard`. */
  classes: z.array(refSchema).max(20),
  desc: text(),
  higherLevel: z.string().max(4000).nullable().default(null),
  attack: z.boolean().default(false),
  save: ability.nullable().default(null),
  damage: z.string().max(40).nullable().default(null),
  damageTypes: z.array(z.string().max(30)).max(10).default([]),
  castingOptions: z
    .array(
      z.object({
        slotLevel: z.number().int().min(1).max(9).optional(),
        characterLevel: level.optional(),
        damage: z.string().max(40).nullable(),
        targets: z.number().int().min(0).max(100).nullable(),
      }),
    )
    .max(40)
    .optional(),
});

export const bookItemSchema = z.object({
  key: entryKeySchema,
  name,
  kind: z.enum(['gear', 'weapon', 'armor', 'magic']),
  category: z.string().max(60),
  cost: z.number().min(0),
  weight: z.number().min(0),
  desc: text(),
  rarity: z.string().max(40).nullable().default(null),
  attunement: z.string().max(200).nullable().default(null),
  weapon: z
    .object({
      damage: z.string().max(40),
      damageType: z.string().max(30),
      simple: z.boolean(),
      range: z.number().int().min(0).nullable(),
      longRange: z.number().int().min(0).nullable(),
      properties: z.array(z.string().max(40)).max(20),
    })
    .nullable()
    .default(null),
  armor: z
    .object({
      acBase: z.number().int().min(0).max(30),
      addDex: z.boolean(),
      dexCap: z.number().int().min(0).max(10).nullable(),
      stealthDisadvantage: z.boolean(),
      strength: z.number().int().min(0).max(30).nullable(),
    })
    .nullable()
    .default(null),
});

const creatureAction = z.object({
  name,
  desc: text(),
  type: z.string().max(40),
  legendaryCost: z.number().int().min(0).max(10).nullable().default(null),
  attack: z
    .object({
      toHit: z.number().int(),
      damage: z.string().max(40).nullable(),
      damageType: z.string().max(30).nullable(),
      extraDamage: z.string().max(40).nullable(),
      extraDamageType: z.string().max(30).nullable(),
      reach: z.number().int().nullable(),
      range: z.number().int().nullable(),
      longRange: z.number().int().nullable(),
    })
    .nullable()
    .optional(),
});

const abilityRecord = z.object({ str: z.number(), dex: z.number(), con: z.number(), int: z.number(), wis: z.number(), cha: z.number() });

export const bookCreatureSchema = z.object({
  key: entryKeySchema,
  name,
  size: z.string().max(20),
  type: z.string().max(40),
  alignment: z.string().max(60).default(''),
  armorClass: z.number().int().min(0).max(40),
  armorDetail: z.string().max(120).default(''),
  hitPoints: z.number().int().min(1),
  hitDice: z.string().max(40).nullable().default(null),
  initiative: z.number().int().nullable().default(null),
  speed: z.record(z.string(), z.union([z.number(), z.boolean()])),
  abilities: abilityRecord,
  saves: abilityRecord.partial().default({}),
  skills: z.record(z.string(), z.number()).default({}),
  senses: z.string().max(300).default(''),
  passivePerception: z.number().int().nullable().default(null),
  languages: z.string().max(300).default(''),
  challenge: z.string().max(10),
  vulnerabilities: z.string().max(300).default(''),
  resistances: z.string().max(300).default(''),
  immunities: z.string().max(300).default(''),
  conditionImmunities: z.string().max(300).default(''),
  traits: z.array(namedText).max(40).default([]),
  actions: z.array(creatureAction).max(60).default([]),
});

export const bookConditionSchema = z.object({ key: entryKeySchema, name, desc: text() });

// ---------- Libro completo ----------

export const BOOK_COLLECTIONS = [
  'classes',
  'subclasses',
  'species',
  'backgrounds',
  'feats',
  'spells',
  'items',
  'creatures',
  'conditions',
] as const;
export type BookCollection = (typeof BOOK_COLLECTIONS)[number];

const MAX_ENTRIES = 5000;

export const bookContentSchema = z.object({
  classes: z.array(bookClassSchema).max(100).default([]),
  subclasses: z.array(bookSubclassSchema).max(500).default([]),
  species: z.array(bookSpeciesSchema).max(200).default([]),
  backgrounds: z.array(bookBackgroundSchema).max(200).default([]),
  feats: z.array(bookFeatSchema).max(1000).default([]),
  spells: z.array(bookSpellSchema).max(MAX_ENTRIES).default([]),
  items: z.array(bookItemSchema).max(MAX_ENTRIES).default([]),
  creatures: z.array(bookCreatureSchema).max(MAX_ENTRIES).default([]),
  conditions: z.array(bookConditionSchema).max(100).default([]),
});
export type BookContent = z.infer<typeof bookContentSchema>;

/** Capa de traducción: idioma → colección → clave → campos traducidos. */
const translationSchema = z.record(z.enum(LOCALES), z.record(z.enum(BOOK_COLLECTIONS), z.record(entryKeySchema, z.record(z.string(), z.unknown()))));

export const bookFileSchema = z
  .object({
    format: z.literal(BOOK_FORMAT_VERSION),
    book: bookManifestSchema,
    content: bookContentSchema.default({}),
    i18n: translationSchema.default({}),
  })
  .superRefine((file, ctx) => {
    for (const issue of bookContentIssues(file.book, file.content)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: issue.path, message: issue.message });
    }
  });
export type BookFile = z.infer<typeof bookFileSchema>;

/**
 * Revisiones que no dependen de otros libros: claves repetidas y referencias internas
 * rotas. Las referencias a otros libros se revisan al importar, con los libros del servidor.
 */
export function bookContentIssues(book: BookManifest, content: BookContent): { path: (string | number)[]; message: string }[] {
  const issues: { path: (string | number)[]; message: string }[] = [];
  const keys = {} as Record<BookCollection, Set<string>>;
  for (const collection of BOOK_COLLECTIONS) {
    keys[collection] = new Set();
    content[collection].forEach((entry, index) => {
      if (keys[collection].has(entry.key)) issues.push({ path: ['content', collection, index, 'key'], message: `Clave repetida: ${entry.key}` });
      keys[collection].add(entry.key);
    });
  }

  const allowedBooks = new Set([book.id, ...book.requires]);
  const check = (ref: string, collection: BookCollection, path: (string | number)[]) => {
    const { book: target, key } = parseRef(ref, book.id);
    if (!allowedBooks.has(target)) issues.push({ path, message: `${ref}: el libro ${target} no está en "requires"` });
    else if (target === book.id && !keys[collection].has(key)) issues.push({ path, message: `${ref}: no existe en ${collection}` });
  };

  content.subclasses.forEach((sub, i) => {
    check(sub.class, 'classes', ['content', 'subclasses', i, 'class']);
    sub.alwaysPrepared.forEach((group, j) => group.spells.forEach((ref, k) => check(ref, 'spells', ['content', 'subclasses', i, 'alwaysPrepared', j, 'spells', k])));
    sub.spellListAdditions.forEach((ref, j) => check(ref, 'spells', ['content', 'subclasses', i, 'spellListAdditions', j]));
  });
  content.backgrounds.forEach((bg, i) => {
    if (bg.feat) check(bg.feat, 'feats', ['content', 'backgrounds', i, 'feat']);
    if (bg.featOptions.spellList) check(bg.featOptions.spellList, 'classes', ['content', 'backgrounds', i, 'featOptions', 'spellList']);
  });
  content.spells.forEach((spell, i) => spell.classes.forEach((ref, j) => check(ref, 'classes', ['content', 'spells', i, 'classes', j])));

  if (book.kind === 'base') {
    for (const collection of ['classes', 'species', 'backgrounds'] as const) {
      if (content[collection].length === 0) issues.push({ path: ['content', collection], message: `Un libro base necesita al menos una entrada en ${collection}` });
    }
  }
  return issues;
}
