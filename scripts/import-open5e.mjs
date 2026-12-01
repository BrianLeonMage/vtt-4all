#!/usr/bin/env node
/**
 * Importa el SRD 5.2 (reglas 2024) desde los datos de Open5e y lo guarda en
 * content/srd-2024 como JSON compacto. El servidor lee esos archivos: no hace
 * falta internet para usar el compendio.
 *
 * Uso:
 *   git clone --depth 1 --filter=blob:none --sparse https://github.com/open5e/open5e-api.git /tmp/open5e
 *   git -C /tmp/open5e sparse-checkout set data/v2/wizards-of-the-coast/srd-2024
 *   node scripts/import-open5e.mjs /tmp/open5e/data/v2/wizards-of-the-coast/srd-2024
 *
 * O simplemente:  npm run srd:import   (hace el clon por ti)
 *
 * Contenido: System Reference Document 5.2 de Wizards of the Coast, CC-BY-4.0.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOCUMENT = 'srd-2024';
const sourceDir = process.argv[2];
if (!sourceDir) {
  console.error('Uso: node scripts/import-open5e.mjs <carpeta de datos srd-2024 de open5e-api>');
  process.exit(1);
}
// Libro del SRD (docs/formato-libros.md). Clases, subclases, especies y trasfondos
// (content/classes.json…) se mantienen a mano: este script no los toca.
const bookDir = fileURLToPath(new URL(`../content/books/${DOCUMENT}`, import.meta.url));
const outDir = join(bookDir, 'content');

/** Lee un fixture de Django: [{ model, pk, fields }]. */
function load(name) {
  try {
    return JSON.parse(readFileSync(join(resolve(sourceDir), `${name}.json`), 'utf8'));
  } catch (error) {
    throw new Error(`No se pudo leer ${name}.json en ${sourceDir}: ${error.message}`);
  }
}

const stripDoc = (key) => String(key).replace(`${DOCUMENT}_`, '');
const num = (value) => (value === null || value === undefined || value === '' ? null : Number(value));
const byName = (a, b) => a.name.localeCompare(b.name, 'en');
const titleCase = (text) => text.replace(/\b\w/g, (letter) => letter.toUpperCase());
const ABILITY = { strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };

function groupBy(rows, field) {
  const map = new Map();
  for (const row of rows) {
    const key = row.fields[field];
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
}

function castingTime(value) {
  const map = { action: '1 action', 'bonus-action': '1 bonus action', reaction: '1 reaction' };
  if (map[value]) return map[value];
  const match = /^(\d+)(minute|hour)s?$/.exec(value ?? '');
  if (match) return `${match[1]} ${match[2]}${match[1] === '1' ? '' : 's'}`;
  return value ?? '';
}

function challenge(value) {
  const cr = Number(value);
  if (cr === 0.125) return '1/8';
  if (cr === 0.25) return '1/4';
  if (cr === 0.5) return '1/2';
  return String(cr);
}

// ---------- Conjuros ----------

function importSpells() {
  const options = groupBy(load('SpellCastingOption'), 'parent');
  const castingOptions = (pk) =>
    (options.get(pk) ?? [])
      .map(({ fields }) => {
        const match = /^(slot|player)_level_(\d+)$/.exec(fields.type ?? '');
        if (!match || (!fields.damage_roll && !fields.target_count)) return null;
        return {
          ...(match[1] === 'slot' ? { slotLevel: Number(match[2]) } : { characterLevel: Number(match[2]) }),
          damage: fields.damage_roll || null,
          targets: num(fields.target_count),
        };
      })
      .filter(Boolean)
      .sort((a, b) => (a.slotLevel ?? a.characterLevel) - (b.slotLevel ?? b.characterLevel));

  return load('Spell')
    .map(({ pk, fields: f }) => ({
      key: stripDoc(pk),
      name: f.name,
      level: f.level,
      school: f.school,
      castingTime: castingTime(f.casting_time) + (f.reaction_condition ? `, ${f.reaction_condition}` : ''),
      ritual: Boolean(f.ritual),
      concentration: Boolean(f.concentration),
      range: f.range_text ?? (f.range ? `${f.range} ${f.range_unit}` : ''),
      components: {
        v: Boolean(f.verbal),
        s: Boolean(f.somatic),
        m: Boolean(f.material),
        material: f.material ? f.material_specified || null : null,
      },
      duration: f.duration ?? '',
      classes: (f.classes ?? []).map(stripDoc),
      desc: f.desc ?? '',
      higherLevel: f.higher_level || null,
      attack: Boolean(f.attack_roll),
      save: ABILITY[f.saving_throw_ability] ?? null,
      damage: f.damage_roll || null,
      damageTypes: f.damage_types ?? [],
      castingOptions: castingOptions(pk),
    }))
    .sort(byName);
}

// ---------- Objetos ----------

function importItems() {
  const weapons = new Map(load('Weapon').map((row) => [row.pk, row.fields]));
  const armors = new Map(load('Armor').map((row) => [row.pk, row.fields]));
  const propertyNames = new Map(load('WeaponProperty').map((row) => [row.pk, row.fields.name]));
  const propertiesByWeapon = groupBy(load('WeaponPropertyAssignment'), 'weapon');

  function weaponInfo(key) {
    const w = key && weapons.get(key);
    if (!w) return null;
    const properties = (propertiesByWeapon.get(key) ?? []).map(({ fields }) => {
      const name = propertyNames.get(fields.property) ?? stripDoc(fields.property);
      return fields.detail ? `${name} (${fields.detail})` : name;
    });
    return {
      damage: w.damage_dice,
      damageType: w.damage_type,
      simple: Boolean(w.is_simple),
      range: num(w.range) || null,
      longRange: num(w.long_range) || null,
      properties,
    };
  }

  function armorInfo(key) {
    const a = key && armors.get(key);
    if (!a) return null;
    return {
      acBase: a.ac_base,
      addDex: Boolean(a.ac_add_dexmod),
      dexCap: num(a.ac_cap_dexmod),
      stealthDisadvantage: Boolean(a.grants_stealth_disadvantage),
      strength: num(a.strength_score_required),
    };
  }

  const convert = (magic) => ({ pk, fields: f }) => {
    const weapon = weaponInfo(f.weapon);
    const armor = armorInfo(f.armor);
    return {
      key: stripDoc(pk),
      name: f.name,
      kind: magic ? 'magic' : weapon ? 'weapon' : armor ? 'armor' : 'gear',
      category: f.category ?? '',
      cost: Number(f.cost ?? 0),
      weight: Number(f.weight ?? 0),
      desc: f.desc ?? '',
      rarity: magic ? f.rarity ?? null : null,
      attunement: magic && f.requires_attunement ? f.attunement_detail || 'requires attunement' : null,
      weapon,
      armor,
    };
  };

  return [...load('Item').map(convert(false)), ...load('MagicItem').map(convert(true))].sort(byName);
}

// ---------- Criaturas ----------

function importCreatures() {
  const actions = groupBy(load('CreatureAction'), 'parent');
  const attacks = new Map(load('CreatureActionAttack').map((row) => [row.fields.parent, row.fields]));
  const dice = (count, die, bonus) => {
    if (!count || !die) return bonus ? String(bonus) : null;
    const base = `${count}${String(die).toLowerCase()}`;
    return bonus ? `${base}${bonus > 0 ? '+' : ''}${bonus}` : base;
  };
  /** Datos de la tirada de ataque de una acción, si la tiene. */
  const attackOf = (actionPk) => {
    const a = attacks.get(actionPk);
    if (!a) return null;
    return {
      toHit: a.to_hit_mod,
      damage: dice(a.damage_die_count, a.damage_die_type, a.damage_bonus),
      damageType: a.damage_type ?? null,
      extraDamage: dice(a.extra_damage_die_count, a.extra_damage_die_type, a.extra_damage_bonus),
      extraDamageType: a.extra_damage_type ?? null,
      reach: num(a.reach),
      range: num(a.range),
      longRange: num(a.long_range),
    };
  };
  const traits = groupBy(load('CreatureTrait'), 'parent');
  const skillNames = {
    acrobatics: 'acrobatics', animal_handling: 'animalHandling', arcana: 'arcana', athletics: 'athletics',
    deception: 'deception', history: 'history', insight: 'insight', intimidation: 'intimidation',
    investigation: 'investigation', medicine: 'medicine', nature: 'nature', perception: 'perception',
    performance: 'performance', persuasion: 'persuasion', religion: 'religion',
    sleight_of_hand: 'sleightOfHand', stealth: 'stealth', survival: 'survival',
  };

  return load('Creature')
    .map(({ pk, fields: f }) => {
      const abilities = {};
      const saves = {};
      for (const [long, short] of Object.entries(ABILITY)) {
        abilities[short] = f[`ability_score_${long}`];
        if (f[`saving_throw_${long}`] !== null && f[`saving_throw_${long}`] !== undefined) saves[short] = f[`saving_throw_${long}`];
      }
      const skills = {};
      for (const [field, id] of Object.entries(skillNames)) {
        if (f[`skill_bonus_${field}`] !== null && f[`skill_bonus_${field}`] !== undefined) skills[id] = f[`skill_bonus_${field}`];
      }
      const speed = {};
      for (const mode of ['walk', 'fly', 'swim', 'climb', 'burrow']) if (f[mode]) speed[mode] = Number(f[mode]);
      if (f.hover) speed.hover = true;
      const senses = [
        ['Blindsight', f.blindsight_range],
        ['Darkvision', f.darkvision_range],
        ['Tremorsense', f.tremorsense_range],
        ['Truesight', f.truesight_range],
      ]
        .filter(([, range]) => range)
        .map(([name, range]) => `${name} ${range} ft.`)
        .join(', ');

      return {
        key: stripDoc(pk),
        name: f.name,
        size: f.size,
        type: f.type,
        alignment: f.alignment ?? '',
        armorClass: f.armor_class,
        armorDetail: f.armor_detail ?? '',
        hitPoints: f.hit_points,
        hitDice: f.hit_dice || null,
        initiative: num(f.initiative_bonus),
        speed,
        abilities,
        saves,
        skills,
        senses,
        passivePerception: num(f.passive_perception),
        languages: f.languages_desc ?? '',
        challenge: challenge(f.challenge_rating),
        vulnerabilities: f.damage_vulnerabilities_display ?? '',
        resistances: f.damage_resistances_display ?? '',
        immunities: f.damage_immunities_display ?? '',
        conditionImmunities: f.condition_immunities_display ?? '',
        traits: (traits.get(pk) ?? []).map(({ fields }) => ({ name: fields.name, desc: fields.desc })),
        actions: (actions.get(pk) ?? [])
          .sort((a, b) => (a.fields.order_in_statblock ?? 0) - (b.fields.order_in_statblock ?? 0))
          .map(({ pk: actionPk, fields }) => ({
            name: fields.name,
            desc: fields.desc,
            type: fields.action_type,
            legendaryCost: num(fields.legendary_action_cost),
            attack: attackOf(actionPk),
          })),
      };
    })
    .sort(byName);
}

// ---------- Dotes y condiciones ----------

function importFeats() {
  const benefits = groupBy(load('FeatBenefit'), 'parent');
  return load('Feat')
    .map(({ pk, fields: f }) => ({
      key: stripDoc(pk),
      name: f.name,
      type: f.type ?? '',
      prerequisite: f.prerequisite ?? '',
      desc: f.desc ?? '',
      benefits: (benefits.get(pk) ?? []).map(({ fields }) => ({ name: fields.name, desc: fields.desc })),
    }))
    .sort(byName);
}

function importConditions() {
  return load('ConditionDescription')
    .map(({ pk, fields: f }) => ({ key: stripDoc(pk), name: titleCase(String(f.describes)), desc: f.desc ?? '' }))
    .sort(byName);
}

// ---------- Escritura ----------

const data = {
  spells: importSpells(),
  items: importItems(),
  creatures: importCreatures(),
  feats: importFeats(),
  conditions: importConditions(),
};

const [documentRow] = load('Document');
const meta = {
  document: DOCUMENT,
  name: documentRow?.fields.name ?? 'System Reference Document 5.2',
  license: 'CC-BY-4.0',
  attribution:
    'This work includes material from the System Reference Document 5.2 ("SRD 5.2") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.',
  source: 'Open5e (https://open5e.com), https://github.com/open5e/open5e-api',
  importedAt: new Date().toISOString().slice(0, 10),
  counts: Object.fromEntries(Object.entries(data).map(([name, list]) => [name, list.length])),
};

mkdirSync(outDir, { recursive: true });
for (const [name, list] of Object.entries(data)) {
  // Una entrada por línea: diffs legibles en Git sin inflar el tamaño.
  writeFileSync(join(outDir, `${name}.json`), `[\n${list.map((entry) => JSON.stringify(entry)).join(',\n')}\n]\n`);
}
writeFileSync(join(bookDir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`);

console.log(`SRD 5.2 importado en ${outDir}`);
for (const [name, count] of Object.entries(meta.counts)) console.log(`  ${name}: ${count}`);
