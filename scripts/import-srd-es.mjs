#!/usr/bin/env node
/**
 * Genera la versión en español del compendio (content/srd-2024/es) a partir de
 * la traducción comunitaria del SRD 5.2.1 para Foundry VTT:
 *   https://github.com/foundryvtt-sinregistrar/translate-dnd5e-sdr2-es  (CC BY 4.0, BSMasacre)
 *
 * Esa traducción usa los IDs de los compendios de Foundry, así que también se
 * necesitan las fuentes del sistema dnd5e para saber el nombre en inglés de cada ID:
 *   https://github.com/foundryvtt/dnd5e  (packs/_source)
 *
 * Uso:  npm run srd:import-es   (descarga ambos repos y ejecuta este script)
 *   o:  node scripts/import-srd-es.mjs <repo de la traducción> <repo dnd5e>
 *
 * Los archivos de salida son "capas": solo los campos traducidos de cada entrada.
 * El servidor los combina con el inglés y usa el inglés donde falte algo.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [translationRepo, dnd5eRepo] = process.argv.slice(2);
if (!translationRepo || !dnd5eRepo) {
  console.error('Uso: node scripts/import-srd-es.mjs <translate-dnd5e-sdr2-es> <dnd5e>');
  process.exit(1);
}

const bookDir = fileURLToPath(new URL('../content/books/srd-2024', import.meta.url));
const contentDir = join(bookDir, 'content');
// Capa de traducción del libro. Las de clases, especies y trasfondos se mantienen a mano.
const outDir = join(bookDir, 'i18n', 'es');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const norm = (text) => String(text).toLowerCase().replace(/’/g, "'").replace(/[^a-z0-9]/g, '');

// ---------- Diccionarios ----------

const ABILITY_ES = { str: 'Fuerza', dex: 'Destreza', con: 'Constitución', int: 'Inteligencia', wis: 'Sabiduría', cha: 'Carisma' };
const ABILITY_LONG = { strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };
const SKILL_ES = {
  acr: 'Acrobacias', ani: 'Trato con animales', arc: 'Arcanos', ath: 'Atletismo', dec: 'Engaño', his: 'Historia',
  ins: 'Perspicacia', itm: 'Intimidación', inv: 'Investigación', med: 'Medicina', nat: 'Naturaleza', prc: 'Percepción',
  prf: 'Interpretación', per: 'Persuasión', rel: 'Religión', slt: 'Juego de manos', ste: 'Sigilo', sur: 'Supervivencia',
};
const DAMAGE_ES = {
  acid: 'ácido', bludgeoning: 'contundente', cold: 'frío', fire: 'fuego', force: 'fuerza', lightning: 'relámpago',
  necrotic: 'necrótico', piercing: 'perforante', poison: 'veneno', psychic: 'psíquico', radiant: 'radiante',
  slashing: 'cortante', thunder: 'trueno',
};
const CONDITION_ES = {
  blinded: 'Cegado', charmed: 'Hechizado', deafened: 'Sordo', exhaustion: 'Agotamiento', frightened: 'Asustado',
  grappled: 'Agarrado', incapacitated: 'Incapacitado', invisible: 'Invisible', paralyzed: 'Paralizado',
  petrified: 'Petrificado', poisoned: 'Envenenado', prone: 'Derribado', restrained: 'Restringido', stunned: 'Aturdido',
  unconscious: 'Inconsciente',
};
const CREATURE_TYPE_ES = {
  aberration: 'aberración', beast: 'bestia', celestial: 'celestial', construct: 'constructo', dragon: 'dragón',
  elemental: 'elemental', fey: 'feérico', fiend: 'infernal', giant: 'gigante', humanoid: 'humanoide',
  monstrosity: 'monstruosidad', ooze: 'cieno', plant: 'planta', undead: 'muerto viviente',
};
const ALIGNMENT_ES = {
  'lawful good': 'legal bueno', 'neutral good': 'neutral bueno', 'chaotic good': 'caótico bueno',
  'lawful neutral': 'legal neutral', neutral: 'neutral', 'chaotic neutral': 'caótico neutral',
  'lawful evil': 'legal malvado', 'neutral evil': 'neutral malvado', 'chaotic evil': 'caótico malvado',
  unaligned: 'sin alineamiento', 'any alignment': 'cualquier alineamiento',
};
const WEAPON_PROPERTY_ES = {
  ammunition: 'Munición', finesse: 'Sutil', heavy: 'Pesada', light: 'Ligera', loading: 'Recarga', range: 'Distancia',
  reach: 'Alcance', thrown: 'Arrojadiza', 'two-handed': 'A dos manos', versatile: 'Versátil',
  cleave: 'Hender', graze: 'Rozar', nick: 'Mella', push: 'Empujar', sap: 'Debilitar', slow: 'Ralentizar',
  topple: 'Derribar', vex: 'Hostigar',
};
const LANGUAGE_ES = {
  Common: 'Común', 'Common Sign Language': 'Lengua de signos común', Draconic: 'Dracónico', Dwarvish: 'Enano',
  Elvish: 'Élfico', Giant: 'Gigante', Gnomish: 'Gnomo', Goblin: 'Goblin', Halfling: 'Mediano', Orc: 'Orco',
  Abyssal: 'Abisal', Celestial: 'Celestial', 'Deep Speech': 'Habla profunda', Druidic: 'Druídico', Infernal: 'Infernal',
  Primordial: 'Primordial', Sylvan: 'Silvano', "Thieves' Cant": 'Jerga de ladrones', Undercommon: 'Infracomún',
  telepathy: 'telepatía', understands: 'entiende', 'but can\'t speak': 'pero no puede hablar', all: 'todos', and: 'y',
};
const SENSE_ES = { Blindsight: 'Vista ciega', Darkvision: 'Visión en la oscuridad', Tremorsense: 'Sentido de la vibración', Truesight: 'Visión verdadera' };
const GIANT_ES = { cloud: 'de las nubes', fire: 'de fuego', frost: 'de escarcha', hill: 'de las colinas', stone: 'de piedra', storm: 'de las tormentas' };

/** Traduce términos sueltos de una lista ("Fire, Poison") con un diccionario. */
function translateList(text, dictionary) {
  if (!text) return text;
  let out = text;
  for (const [en, es] of Object.entries(dictionary).sort((a, b) => b[0].length - a[0].length)) {
    out = out.replace(new RegExp(`\\b${en.replace(/[.*+?^${}()|[\]\\']/g, '\\$&')}\\b`, 'gi'), es);
  }
  return out;
}

function translateDamageList(text) {
  return translateList(text, { ...DAMAGE_ES, ...Object.fromEntries(Object.entries(CONDITION_ES).map(([k, v]) => [k, v.toLowerCase()])) });
}

function translateCastingTime(text) {
  return text
    .replace(/^1 action/, '1 acción')
    .replace(/^1 bonus action/, '1 acción adicional')
    .replace(/^1 reaction/, '1 reacción')
    .replace(/^(\d+) minutes?/, (_, n) => `${n} minuto${n === '1' ? '' : 's'}`)
    .replace(/^(\d+) hours?/, (_, n) => `${n} hora${n === '1' ? '' : 's'}`);
}

function translateRange(text) {
  return text
    .replace(/^Self/i, 'Personal')
    .replace(/^Touch/i, 'Toque')
    .replace(/^Sight/i, 'Visión')
    .replace(/^Unlimited/i, 'Ilimitado')
    .replace(/^Special/i, 'Especial')
    .replace(/(\d+)[- ]?(feet|foot)/gi, '$1 pies')
    .replace(/(\d+)[- ]?miles?/gi, (_, n) => `${n} milla${n === '1' ? '' : 's'}`)
    .replace(/radius/gi, 'de radio')
    .replace(/cone/gi, 'cono')
    .replace(/line/gi, 'línea')
    .replace(/sphere/gi, 'esfera')
    .replace(/cube/gi, 'cubo')
    .replace(/emanation/gi, 'emanación');
}

function translateDuration(text) {
  return text
    .replace(/^instantaneous/i, 'Instantáneo')
    .replace(/until dispelled or triggered/i, 'hasta que se disipe o se active')
    .replace(/until dispelled/i, 'hasta que se disipe')
    .replace(/special/i, 'especial')
    .replace(/(\d+) rounds?/i, (_, n) => `${n} asalto${n === '1' ? '' : 's'}`)
    .replace(/(\d+) minutes?/i, (_, n) => `${n} minuto${n === '1' ? '' : 's'}`)
    .replace(/(\d+) hours?/i, (_, n) => `${n} hora${n === '1' ? '' : 's'}`)
    .replace(/(\d+) days?/i, (_, n) => `${n} día${n === '1' ? '' : 's'}`)
    .replace(/^up to /i, 'hasta ');
}

// ---------- Fuentes de Foundry: ID → nombre en inglés ----------

function walkYaml(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...walkYaml(path));
    else if (name.endsWith('.yml')) files.push(path);
  }
  return files;
}

const unquote = (value) => value.trim().replace(/^(['"])(.*)\1$/, '$2').replace(/''/g, "'");

/** Lee `_id` y `name` de nivel superior y, en actores, los de los objetos incrustados. */
function readPack(pack) {
  const dir = join(dnd5eRepo, 'packs', '_source', pack);
  const documents = new Map();
  for (const file of walkYaml(dir)) {
    const lines = readFileSync(file, 'utf8').split('\n');
    let id = null;
    let name = null;
    const embedded = new Map();
    let inItems = false;
    let current = null;
    const flush = () => {
      if (current?.id && current.name) embedded.set(current.id, current.name);
      current = null;
    };
    for (const line of lines) {
      let match;
      if ((match = /^_id: (.+)$/.exec(line))) id = unquote(match[1]);
      else if ((match = /^name: (.+)$/.exec(line))) name = unquote(match[1]);
      if (/^items:/.test(line)) {
        inItems = true;
        continue;
      }
      if (inItems && /^\S/.test(line)) {
        flush();
        inItems = false;
      }
      if (!inItems) continue;
      if ((match = /^ {2}- (_id|name): (.+)$/.exec(line))) {
        flush();
        current = { [match[1] === '_id' ? 'id' : 'name']: unquote(match[2]) };
      } else if (current && (match = /^ {4}(_id|name): (.+)$/.exec(line))) {
        current[match[1] === '_id' ? 'id' : 'name'] = unquote(match[2]);
      }
    }
    flush();
    if (id && name) documents.set(id, { name, embedded });
  }
  return documents;
}

// ---------- HTML de Foundry → texto de Vtt-4all ----------

function average(formula) {
  const match = /^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/.exec(formula.replace(/\s+/g, ' ').trim());
  if (!match) return null;
  const [, count, sides, sign, bonus] = match;
  const value = Math.floor((Number(count) * (Number(sides) + 1)) / 2) + (sign ? (sign === '-' ? -1 : 1) * Number(bonus) : 0);
  return value;
}

/** Datos de ataque de la versión en inglés (Open5e) de una acción, para sustituir [[/attack]] y [[/damage extended]]. */
function attackFromEnglish(desc) {
  if (!desc) return null;
  const attack = /(Melee or Ranged|Melee|Ranged) (Attack Roll|Spell Attack Roll|Weapon Attack Roll)?:?\s*\+?(-?\d+),\s*(.*?ft\.)/i.exec(desc);
  const damage = /(\d+) \(([^)]+)\) (\w+) damage/i.exec(desc);
  const damages = [...desc.matchAll(/(\d+) \(([^)]+)\) (\w+) damage/gi)].map((m) => ({ avg: m[1], dice: m[2], type: m[3].toLowerCase() }));
  const dcs = [...desc.matchAll(/DC (\d+)/g)].map((m) => m[1]);
  const areas = [...desc.matchAll(/(\d+)-foot(?:-long)?\s*(?:-radius\s*)?(Cone|Line|Sphere|Emanation|Cube|Cylinder)?/gi)].map((m) => ({ size: m[1], type: m[2]?.toLowerCase() ?? null }));
  const ranges = [...desc.matchAll(/within (\d+) feet/gi)].map((m) => m[1]);
  const widths = [...desc.matchAll(/(\d+) feet wide/gi)].map((m) => m[1]);
  if (!attack && !damage && dcs.length === 0) return null;
  let attackText = null;
  if (attack) {
    const kind = { melee: 'cuerpo a cuerpo', ranged: 'a distancia', 'melee or ranged': 'cuerpo a cuerpo o a distancia' }[attack[1].toLowerCase()];
    const reach = attack[4]
      .replace(/reach (\d+) ft\./gi, 'alcance $1 pies')
      .replace(/range (\d+)\/(\d+) ft\./gi, 'alcance $1/$2 pies')
      .replace(/range (\d+) ft\./gi, 'alcance $1 pies')
      .replace(/ or /g, ' o ');
    attackText = `Tirada de ataque ${kind}: ${Number(attack[3]) >= 0 ? '+' : ''}${attack[3]}, ${reach}`;
  }
  const damageText = damage ? `${damage[1]} (${damage[2]}) de daño ${DAMAGE_ES[damage[3].toLowerCase()] ?? damage[3]}` : null;
  return { attackText, damageText, damages, dcs, areas, ranges, widths };
}

const AREA_ES = { cone: 'Cono', line: 'Línea', sphere: 'Esfera', emanation: 'Emanación', cube: 'Cubo', cylinder: 'Cilindro' };

/** Rellena las marcas de "actividad" de Foundry con los valores del texto en inglés, en orden. */
function fillFromEnglish(text, attack) {
  const queue = (list) => {
    let index = 0;
    return () => (list.length ? list[Math.min(index++, list.length - 1)] : null);
  };
  const nextDamage = queue(attack.damages);
  const nextDc = queue(attack.dcs);
  const nextArea = queue(attack.areas);
  const nextRange = queue(attack.ranges);
  const nextWidth = queue(attack.widths);
  let lastArea = null;
  return text
    .replace(/\[\[\/damage(?: (?:extended|average))*(?: activity=\S+)?\s*\]\]( de daño)?/g, (whole, follows) => {
      const damage = nextDamage();
      if (!damage) return whole;
      const typeEs = DAMAGE_ES[damage.type] ?? damage.type;
      return follows ? `${damage.avg} (${damage.dice}) de daño` : `${damage.avg} (${damage.dice}) de daño ${typeEs}`;
    })
    .replace(/\[\[lookup @(?:save\.dc\.value|attributes\.spell\.dc|abilities\.\w+\.dc|skills\.\w+\.passive)[^\]]*\]\]/g, (whole) => nextDc() ?? whole)
    .replace(/\[\[lookup @target\.template\.size[^\]]*\]\]/g, (whole) => {
      lastArea = nextArea();
      return lastArea?.size ?? whole;
    })
    .replace(/\[\[lookup @target\.template\.type[^\]]*\]\]/g, (whole) => {
      const area = lastArea ?? nextArea();
      return area?.type ? AREA_ES[area.type] : whole;
    })
    .replace(/\[\[lookup @target\.template\.width[^\]]*\]\]/g, (whole) => nextWidth() ?? whole)
    .replace(/\[\[lookup @target\.affects\.type[^\]]*\]\]/g, 'criatura')
    .replace(/\[\[lookup @range\.value[^\]]*\]\]/g, (whole) => nextRange() ?? whole);
}

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * Convierte la descripción HTML de Foundry a nuestro texto (párrafos, listas, **negrita**, _itálica_).
 * Devuelve `unresolved: true` si queda alguna marca de Foundry que no supimos convertir.
 */
function convertHtml(html, context = {}) {
  if (!html) return { text: '', unresolved: false };
  let text = html;
  // Notas internas de Foundry.
  text = text.replace(/<section class="secret"[\s\S]*?<\/section>/g, '');
  text = text.replace(/<p>\s*<strong>Nota de Foundry<\/strong>\s*<\/p>\s*<p>[\s\S]*?<\/p>/g, '');
  // Tiradas con etiqueta, propias de Foundry: [[2 + @item.level]]{Dardos}
  text = text.replace(/\[\[[^\]]*\]\]\{(?:[^{}]|\[\[[^\]]*\]\])*\}/g, '');
  text = decodeEntities(text);
  text = text.replace(/@UUID\[[^\]]*\]\{([^}]*)\}/g, '$1').replace(/@UUID\[[^\]]*\]/g, '');
  text = text.replace(/@Embed\[[^\]]*\]/g, '');
  text = text.replace(/&Reference\[[^\]]*\]\{([^}]*)\}/g, '$1');
  text = text.replace(/&Reference\[(\w+)[^\]]*\]/g, (_, key) => CONDITION_ES[key.toLowerCase()] ?? key);
  // Daño con tipo en la frase: "[[/damage 1d4 slashing average]] de daño" → "2 (1d4) de daño cortante"
  text = text.replace(/\[\[\/damage ([^\]\s]+)(?: type=)?\s*(\w+)?\s*(average)?[^\]]*\]\]( de daño)?/g, (whole, formula, type, avg, follows) => {
    if (formula === 'average' || formula === 'extended') return whole;
    const value = avg ? average(formula) : null;
    const dice = value !== null ? `${value} (${formula})` : formula;
    const typeEs = type && DAMAGE_ES[type] ? DAMAGE_ES[type] : null;
    if (follows && typeEs) return `${dice} de daño ${typeEs}`;
    return `${dice}${follows ?? ''}`;
  });
  if (context.attack) {
    text = text.replace(/\[\[\/attack[^\]]*\]\]/g, context.attack.attackText ?? '');
    text = fillFromEnglish(text, context.attack);
  }
  if (context.damage) text = text.replace(/\[\[\/damage\]\]/g, context.damage);
  text = text.replace(/\[\[lookup @name lowercase\]\]/g, context.nameLower ?? 'criatura');
  text = text.replace(/\[\[lookup @name\]\]/g, context.name ?? 'criatura');
  text = text.replace(/\[\[\/save (?:ability=)?(\w+)(?: dc=(\d+))?[^\]]*\]\]/g, (_, ability, dc) => {
    const name = ABILITY_ES[ability] ?? ABILITY_ES[ABILITY_LONG[ability]] ?? ability;
    return `tirada de salvación de ${name}${dc ? ` CD ${dc}` : ''}`;
  });
  text = text.replace(/\[\[\/check (?:ability=)?(\w+)(?: skill=(\w+))?(?: dc=(\d+))?[^\]]*\]\]/g, (_, first, skill, dc) => {
    const ability = ABILITY_ES[first];
    const skillName = SKILL_ES[skill ?? (ability ? '' : first)];
    const label = ability ? (skillName ? `${ability} (${skillName})` : ability) : skillName ?? first;
    return `prueba de ${label}${dc ? ` CD ${dc}` : ''}`;
  });
  text = text.replace(/\[\[\/check (\w+) (\d+)\]\]/g, (_, skill, dc) => `prueba de ${SKILL_ES[skill] ?? skill} CD ${dc}`);
  text = text.replace(/\[\[\/skill (\w+)(?: (\d+))?\]\]/g, (_, skill, dc) => `prueba de ${SKILL_ES[skill] ?? skill}${dc ? ` CD ${dc}` : ''}`);
  text = text.replace(/\[\[\/(?:r|roll|gmr|healing) ([^\]#]+)(?:#[^\]]*)?\]\]/g, (_, formula) => formula.trim());
  text = text.replace(/\[\[\/award ([^\]]+)\]\]/g, (_, amount) => amount.replace(/(\d+)\s*gp/gi, '$1 po'));
  text = text.replace(/\[\[\/item \.?([^\]]+?)(?: activity=[^\]]*)?\]\]/g, (_, ref) => context.items?.get(ref) ?? ref);
  // Formato.
  text = text
    .replace(/<\/?(strong|b)>/g, '**')
    .replace(/<\/?(em|i)>/g, '_')
    .replace(/<li[^>]*>/g, '\n* ')
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<\/(p|div|h\d|li|tr|table|ul|ol)>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\*\*\s*\*\*/g, '')
    .replace(/__/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  // Separa los párrafos con una línea en blanco (las listas quedan pegadas).
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  text = lines
    .map((line, index) => {
      if (index === 0) return line;
      const bothBullets = line.startsWith('* ') && lines[index - 1].startsWith('* ');
      return `${bothBullets ? '\n' : '\n\n'}${line}`;
    })
    .join('');
  // Notas de Foundry que quedaron fuera de una sección secreta.
  text = text.replace(/\n*(?:\*\*)?(?:Foundry Note|Nota de Foundry)(?:\*\*)?\n\n[^\n]*/g, '').trim();
  // Evita duplicados como "prueba prueba de Sabiduría".
  text = text
    .replace(/\b(pruebas?) prueba de /gi, '$1 de ')
    .replace(/\b(tiradas? de salvación) tirada de salvación de /gi, '$1 de ')
    .replace(/\b(salvación) tirada de salvación de /gi, '$1 de ');
  const unresolved = /\[\[|@\w+\[/.test(text);
  // Lo que no se pudo convertir se quita (en criaturas, quien llama usa el inglés en su lugar).
  if (unresolved) text = text.replace(/\[\[[^\]]*\]\]|@\w+\[[^\]]*\](?:\{([^}]*)\})?/g, (_, label) => label ?? '').replace(/ {2,}/g, ' ');
  return { text, unresolved };
}

// ---------- Mapeo por tipo ----------

function loadTranslation(name) {
  return readJson(join(translationRepo, 'compendium', `dnd5e.${name}.json`)).entries;
}

/** Une las entradas traducidas con las nuestras usando el nombre en inglés. */
function byEnglishName(pack, translationName) {
  const ids = readPack(pack);
  const entries = loadTranslation(translationName);
  const map = new Map();
  for (const [id, entry] of Object.entries(entries)) {
    const source = ids.get(id);
    if (source) map.set(norm(source.name), { entry, source });
  }
  return map;
}

const stats = {};
const debugCounts = new Map();
const debug = (kind, value) => {
  if (!process.env.DEBUG) return;
  const key = `${kind} ${value}`;
  debugCounts.set(key, (debugCounts.get(key) ?? 0) + 1);
};
const count = (kind, field) => {
  stats[kind] ??= { translated: 0, englishFallback: 0, total: 0 };
  stats[kind][field] += 1;
};

function spells() {
  const translated = byEnglishName('spells24', 'spells24');
  const out = {};
  for (const spell of readJson(join(contentDir, 'spells.json'))) {
    count('spells', 'total');
    const match = translated.get(norm(spell.name));
    if (!match) {
      count('spells', 'englishFallback');
      continue;
    }
    const { text, unresolved } = convertHtml(match.entry.description, { damage: spell.damage });
    // La descripción en español ya incluye el texto de nivel superior.
    const [main, higher] = text.split(/\n\n(?=\*\*Usar un espacio de conjuro de nivel superior\.?\*\*|\*\*Mejora de truco\.?\*\*)/);
    out[spell.key] = {
      name: match.entry.name,
      castingTime: translateCastingTime(spell.castingTime),
      range: translateRange(spell.range),
      duration: translateDuration(spell.duration),
      ...(match.entry.materials
        ? { components: { ...spell.components, material: match.entry.materials.replace(/(\p{Ll}) - (\p{Ll})/gu, '$1$2') } }
        : {}),
      desc: main ?? text,
      higherLevel: higher ? higher.replace(/^\*\*[^*]+\*\*\s*/, '') : null,
    };
    count('spells', 'translated');
    if (unresolved) stats.spells.unresolved = (stats.spells.unresolved ?? 0) + 1;
  }
  return out;
}

function items() {
  const translated = byEnglishName('equipment24', 'equipment24');
  const find = (name) => translated.get(norm(name));
  const nameEs = (name) => find(name)?.entry.name;
  const out = {};

  for (const item of readJson(join(contentDir, 'items.json'))) {
    count('items', 'total');
    let match = find(item.name);
    let name = match?.entry.name;

    // Variantes: "Longsword (+1)", "Defender (Longsword)", "Ammunition of Fiend Slaying"…
    if (!match) {
      const variant = /^(.*) \((.*)\)$/.exec(item.name);
      if (variant) {
        const [, base, detail] = variant;
        const plus = /^\+(\d)$/.exec(detail);
        if (plus) {
          const generic = item.weapon ? 'Weapon, +1, +2, or +3' : base === 'Shield' ? 'Shield, +1, +2, or +3' : base === 'Ammunition' ? 'Ammunition, +1, +2, or +3' : 'Armor, +1, +2, or +3';
          match = find(generic);
          const baseEs = nameEs(base) ?? { Ammunition: 'Munición', Shield: 'Escudo' }[base] ?? base;
          name = `${baseEs} +${plus[1]}`;
        } else {
          match = find(base) ?? find(`${base} (${detail})`);
          const detailEs = nameEs(detail) ?? GIANT_ES[detail.toLowerCase()] ?? CREATURE_TYPE_ES[detail.toLowerCase()] ?? detail.replace(/(\d+) GP/, '$1 po');
          if (match) name = `${match.entry.name} (${detailEs})`;
        }
      }
      const slaying = /^Ammunition of (\w+) Slaying$/.exec(item.name);
      if (!match && slaying) {
        match = find('Ammunition of Slaying');
        if (match) name = `${match.entry.name} (${CREATURE_TYPE_ES[slaying[1].toLowerCase()] ?? slaying[1]})`;
      }
    }

    const properties = item.weapon?.properties.map((property) => {
      const [, base, detail] = /^([^(]+?)(?: \((.*)\))?$/.exec(property) ?? [null, property, null];
      const es = WEAPON_PROPERTY_ES[base.trim().toLowerCase()] ?? base;
      return detail ? `${es} (${detail.replace(/ft\./g, 'pies').replace(/Range/i, 'Distancia')})` : es;
    });

    if (!match) {
      if (properties) out[item.key] = { weapon: { ...item.weapon, properties } };
      count('items', 'englishFallback');
      continue;
    }
    const { text } = convertHtml(match.entry.description);
    out[item.key] = {
      name,
      ...(text ? { desc: text } : {}),
      ...(properties ? { weapon: { ...item.weapon, properties, damageType: DAMAGE_ES[item.weapon.damageType] ?? item.weapon.damageType } } : {}),
    };
    count('items', 'translated');
  }
  return out;
}

function creatures() {
  const ids = readPack('actors24');
  const entries = loadTranslation('actors24');
  const byName = new Map();
  for (const [id, entry] of Object.entries(entries)) {
    const source = ids.get(id);
    if (source) byName.set(norm(source.name), { entry, source });
  }

  const out = {};
  for (const creature of readJson(join(contentDir, 'creatures.json'))) {
    count('creatures', 'total');
    const match = byName.get(norm(creature.name));
    if (!match) {
      count('creatures', 'englishFallback');
      continue;
    }
    const name = match.entry.name;
    const context = { name, nameLower: name.toLowerCase() };
    const itemNames = new Map(Object.entries(match.entry.items ?? {}).map(([id, item]) => [id, item.name]));

    // Objetos incrustados (acciones y rasgos) por nombre en inglés.
    const embeddedByName = new Map();
    for (const [embeddedId, translatedItem] of Object.entries(match.entry.items ?? {})) {
      const englishName = match.source.embedded.get(embeddedId);
      if (englishName) embeddedByName.set(norm(englishName), translatedItem);
    }
    const translatePart = (part, isAction) => {
      const found = embeddedByName.get(norm(part.name)) ?? embeddedByName.get(norm(part.name.replace(/\s*\(.*\)$/, '')));
      if (!found) {
        debug('sin-traduccion', `${creature.name}: ${part.name}`);
        return part;
      }
      const converted = convertHtml(found.description, { ...context, items: itemNames, attack: attackFromEnglish(part.desc) });
      if (converted.unresolved) for (const mark of converted.text.match(/\[\[[^\]]*\]\]|@\w+\[[^\]]*\]/g) ?? []) debug('marca', mark.replace(/\d+/g, 'N'));
      const suffix = /(\s*\(.*\))$/.exec(part.name)?.[1] ?? '';
      const translatedSuffix = suffix
        .replace(/Recharge/i, 'Recarga')
        .replace(/(\d+)\/Day/i, '$1/día')
        .replace(/Costs (\d+) Actions/i, 'Cuesta $1 acciones');
      return {
        ...part,
        name: `${found.name.replace(/\s*\(.*\)$/, '')}${translatedSuffix}`,
        // Si quedó alguna marca que no supimos convertir, se conserva el texto en inglés.
        desc: converted.unresolved || !converted.text ? part.desc : converted.text,
      };
    };

    out[creature.key] = {
      name,
      type: CREATURE_TYPE_ES[creature.type] ?? creature.type,
      alignment: ALIGNMENT_ES[creature.alignment.toLowerCase()] ?? creature.alignment,
      armorDetail: translateList(creature.armorDetail, { 'natural armor': 'armadura natural' }),
      senses: translateList(creature.senses.replace(/ft\./g, 'pies'), SENSE_ES),
      languages: translateList(creature.languages.replace(/ft\./g, 'pies'), LANGUAGE_ES),
      vulnerabilities: translateDamageList(creature.vulnerabilities),
      resistances: translateDamageList(creature.resistances),
      immunities: translateDamageList(creature.immunities),
      conditionImmunities: translateDamageList(creature.conditionImmunities),
      traits: creature.traits.map((trait) => translatePart(trait, false)),
      actions: creature.actions.map((action) => translatePart(action, true)),
    };
    count('creatures', 'translated');
  }
  return out;
}

function feats() {
  const translated = byEnglishName('feats24', 'feats24');
  const out = {};
  for (const feat of readJson(join(contentDir, 'feats.json'))) {
    count('feats', 'total');
    const match = translated.get(norm(feat.name));
    if (!match) {
      count('feats', 'englishFallback');
      continue;
    }
    // La descripción en español ya incluye los beneficios.
    out[feat.key] = { name: match.entry.name, desc: convertHtml(match.entry.description).text, benefits: [] };
    count('feats', 'translated');
  }
  return out;
}

function conditions() {
  const manual = readJson(fileURLToPath(new URL('./data/conditions-es.json', import.meta.url)));
  const out = {};
  for (const condition of readJson(join(contentDir, 'conditions.json'))) {
    count('conditions', 'total');
    const entry = manual[condition.key];
    if (!entry) {
      count('conditions', 'englishFallback');
      continue;
    }
    out[condition.key] = entry;
    count('conditions', 'translated');
  }
  return out;
}

// ---------- Escritura ----------

if (!existsSync(join(translationRepo, 'compendium'))) throw new Error(`No encuentro ${translationRepo}/compendium`);
if (!existsSync(join(dnd5eRepo, 'packs', '_source'))) throw new Error(`No encuentro ${dnd5eRepo}/packs/_source`);

const overlays = { spells: spells(), items: items(), creatures: creatures(), feats: feats(), conditions: conditions() };

mkdirSync(outDir, { recursive: true });
for (const [name, overlay] of Object.entries(overlays)) {
  const lines = Object.entries(overlay).map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  writeFileSync(join(outDir, `${name}.json`), `{\n${lines.join(',\n')}\n}\n`);
}
writeFileSync(
  join(outDir, 'meta.json'),
  `${JSON.stringify(
    {
      locale: 'es',
      translation: 'Traducción comunitaria del SRD 5.2.1 por BSMasacre (foundryvtt-sinregistrar/translate-dnd5e-sdr2-es), CC BY 4.0. Adaptada al formato de Vtt-4all; las condiciones y algunos términos los tradujo el proyecto.',
      source: 'https://github.com/foundryvtt-sinregistrar/translate-dnd5e-sdr2-es',
      license: 'CC-BY-4.0',
      importedAt: new Date().toISOString().slice(0, 10),
      stats,
    },
    null,
    2,
  )}\n`,
);

if (process.env.DEBUG) {
  for (const [key, n] of [...debugCounts].sort((a, b) => b[1] - a[1]).slice(0, 60)) console.log(n, key);
}
console.log(`Traducción al español generada en ${outDir}`);
for (const [kind, value] of Object.entries(stats)) {
  console.log(`  ${kind}: ${value.translated}/${value.total} traducidos${value.unresolved ? `, ${value.unresolved} con marcas sin convertir` : ''}`);
}
