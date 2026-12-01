import { describe, expect, it } from 'vitest';
import {
  weaponAttack,
  characterExtrasSchema,
  characterInputSchema,
  computeSheet,
  formatModifier,
  withDefaults,
  type CharacterInput,
} from './character.js';
import { accessibleSpellLevels, canAccessSpell, maxSpellLevel, spellAccess, suggestClasses } from './srd.js';
import { hpState, redactTokenHp, type Token } from './api.js';

const fighter: CharacterInput = {
  name: 'Aldric',
  speciesId: 'human',
  size: 'medium',
  classId: 'fighter',
  backgroundId: 'soldier',
  scoreMethod: 'standard',
  baseScores: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
  backgroundBonus: { mode: '2-1', plus2: 'str', plus1: 'con' },
  classSkills: ['perception', 'survival'],
  notes: '',
  level: 1,
  subclassId: null,
  inventory: [],
  currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  spells: [],
};

describe('characterInputSchema', () => {
  it('acepta un personaje válido', () => {
    expect(characterInputSchema.safeParse(fighter).success).toBe(true);
  });

  it('rechaza un conjunto estándar mal usado', () => {
    const result = characterInputSchema.safeParse({ ...fighter, baseScores: { ...fighter.baseScores, int: 15 } });
    expect(result.success).toBe(false);
  });

  it('rechaza aumentar una característica que el trasfondo no permite', () => {
    const result = characterInputSchema.safeParse({
      ...fighter,
      backgroundBonus: { mode: '2-1', plus2: 'cha', plus1: 'con' },
    });
    expect(result.success).toBe(false);
  });

  it('rechaza habilidades fuera de la lista o repetidas con el trasfondo', () => {
    expect(characterInputSchema.safeParse({ ...fighter, classSkills: ['arcana', 'survival'] }).success).toBe(false);
    expect(characterInputSchema.safeParse({ ...fighter, classSkills: ['athletics', 'survival'] }).success).toBe(false);
    expect(characterInputSchema.safeParse({ ...fighter, classSkills: ['survival'] }).success).toBe(false);
  });

  it('valida la compra por puntos', () => {
    const pointBuy = { ...fighter, scoreMethod: 'pointBuy' as const };
    expect(characterInputSchema.safeParse({ ...pointBuy, baseScores: { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 } }).success).toBe(true);
    expect(characterInputSchema.safeParse({ ...pointBuy, baseScores: { str: 15, dex: 15, con: 15, int: 10, wis: 8, cha: 8 } }).success).toBe(false);
  });

  it('rechaza un tamaño que la especie no tiene', () => {
    expect(characterInputSchema.safeParse({ ...fighter, speciesId: 'gnome', size: 'medium' }).success).toBe(false);
  });
});

describe('computeSheet', () => {
  const sheet = computeSheet(fighter);

  it('aplica el aumento del trasfondo', () => {
    expect(sheet.scores.str).toBe(17);
    expect(sheet.scores.con).toBe(15);
    expect(sheet.modifiers.str).toBe(3);
  });

  it('calcula salvaciones, habilidades y valores derivados', () => {
    expect(sheet.proficiencyBonus).toBe(2);
    expect(sheet.saves.str).toEqual({ bonus: 5, proficient: true });
    expect(sheet.saves.dex).toEqual({ bonus: 1, proficient: false });
    expect(sheet.skills.athletics).toEqual({ bonus: 5, proficient: true });
    expect(sheet.skills.perception).toEqual({ bonus: 3, proficient: true });
    expect(sheet.maxHp).toBe(12);
    expect(sheet.armorClass).toBe(11);
    expect(sheet.initiative).toBe(1);
    expect(sheet.passivePerception).toBe(13);
    expect(sheet.speed).toBe(30);
  });

  it('con +1/+1/+1 sube las tres características del trasfondo', () => {
    const balanced = computeSheet({ ...fighter, backgroundBonus: { mode: '1-1-1' } });
    expect([balanced.scores.str, balanced.scores.dex, balanced.scores.con]).toEqual([16, 14, 15]);
  });
});

describe('inventario y conjuros', () => {
  it('un guerrero no lanza conjuros; un mago sí', () => {
    expect(computeSheet(fighter).spellcasting).toBeNull();
    const wizard = computeSheet({
      ...fighter,
      classId: 'wizard',
      backgroundId: 'sage',
      baseScores: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
      backgroundBonus: { mode: '2-1', plus2: 'int', plus1: 'con' },
      classSkills: ['investigation', 'insight'],
    });
    // INT 17 → +3; CD = 8 + 2 + 3; ataque = 2 + 3
    expect(wizard.spellcasting).toEqual({ ability: 'int', saveDc: 13, attackBonus: 5 });
  });

  it('suma el peso del inventario y calcula la capacidad de carga', () => {
    const sheet = computeSheet({
      ...fighter,
      inventory: [
        { id: 'a', name: 'Cuerda', quantity: 2, weight: 5, equipped: false, notes: '' },
        { id: 'b', name: 'Espada larga', quantity: 1, weight: 3, equipped: true, notes: '' },
      ],
    });
    expect(sheet.carriedWeight).toBe(13);
    expect(sheet.carryingCapacity).toBe(17 * 15);
  });

  it('completa los campos que faltan en personajes antiguos', () => {
    const { inventory: _i, currency: _c, spells: _s, ...old } = fighter;
    const filled = withDefaults(old);
    expect(filled.inventory).toEqual([]);
    expect(filled.currency.gp).toBe(0);
    expect(characterInputSchema.safeParse(filled).success).toBe(true);
  });

  it('valida conjuros e inventario', () => {
    expect(characterExtrasSchema.safeParse({ spells: [{ id: 'x', name: 'Bola de fuego', level: 3, school: 'evocation' }] }).success).toBe(true);
    expect(characterExtrasSchema.safeParse({ spells: [{ id: 'x', name: 'Raro', level: 10 }] }).success).toBe(false);
    expect(characterExtrasSchema.safeParse({ inventory: [{ id: 'y', name: '', quantity: 1 }] }).success).toBe(false);
    expect(characterExtrasSchema.safeParse({ currency: { gp: -1 } }).success).toBe(false);
  });
});

describe('utilidades', () => {
  it('da formato a modificadores', () => {
    expect(formatModifier(2)).toBe('+2');
    expect(formatModifier(0)).toBe('+0');
    expect(formatModifier(-1)).toBe('−1');
  });

  it('sugiere clases por estilo de juego', () => {
    const suggestions = suggestClasses(['magic', 'support']);
    expect(suggestions.slice(0, 4)).toEqual(expect.arrayContaining(['bard', 'cleric', 'druid']));
    expect(suggestions).not.toContain('barbarian');
  });
});

describe('PV de tokens', () => {
  it('calcula malherido y derrotado', () => {
    expect(hpState({ current: 10, max: 10 })).toEqual({ bloodied: false, defeated: false });
    expect(hpState({ current: 5, max: 10 })).toEqual({ bloodied: true, defeated: false });
    expect(hpState({ current: 0, max: 10 })).toEqual({ bloodied: true, defeated: true });
    expect(hpState(null)).toEqual({ bloodied: false, defeated: false });
  });

  it('oculta los números de PV de los no aliados', () => {
    const token = { disposition: 'enemy', hp: { current: 3, max: 10 }, bloodied: true, defeated: false } as Token;
    expect(redactTokenHp(token)).toMatchObject({ hp: null, bloodied: true });
    expect(redactTokenHp({ ...token, disposition: 'ally' }).hp).toEqual({ current: 3, max: 10 });
  });
});

describe('equipo', () => {
  const longsword = {
    id: 'w', name: 'Espada larga +1', quantity: 1, weight: 3, equipped: true, notes: '',
    stats: { weapon: { damage: '1d8', damageType: 'slashing', simple: false, finesse: false, light: false, thrown: false, ranged: false }, magicBonus: 1 },
  };
  const rapier = {
    id: 'r', name: 'Estoque', quantity: 1, weight: 2, equipped: true, notes: '',
    stats: { weapon: { damage: '1d8', damageType: 'piercing', simple: false, finesse: true, light: false, thrown: false, ranged: false } },
  };
  const chain = { id: 'a', name: 'Cota de malla', quantity: 1, weight: 55, equipped: true, notes: '', stats: { armor: { acBase: 16, addDex: false, dexCap: null, shield: false } } };
  const leather = { id: 'l', name: 'Cuero', quantity: 1, weight: 10, equipped: true, notes: '', stats: { armor: { acBase: 11, addDex: true, dexCap: null, shield: false } } };
  const shield = { id: 's', name: 'Escudo +1', quantity: 1, weight: 6, equipped: true, notes: '', stats: { armor: { acBase: 2, addDex: false, dexCap: null, shield: true }, magicBonus: 1 } };

  it('la armadura y el escudo equipados cambian la CA', () => {
    expect(computeSheet(fighter).armorClass).toBe(11); // 10 + DES 1
    expect(computeSheet({ ...fighter, inventory: [chain] }).armorClass).toBe(16);
    expect(computeSheet({ ...fighter, inventory: [chain, shield] }).armorClass).toBe(19);
    expect(computeSheet({ ...fighter, inventory: [leather] }).armorClass).toBe(12);
    // Sin equipar no cuenta.
    expect(computeSheet({ ...fighter, inventory: [{ ...chain, equipped: false }] }).armorClass).toBe(11);
  });

  it('calcula ataque y daño de armas con característica, competencia y bono mágico', () => {
    const sheet = computeSheet({ ...fighter, inventory: [longsword] });
    // FUE 17 (+3), competencia +2, +1 mágico
    expect(weaponAttack(fighter, sheet, longsword)).toMatchObject({ attackBonus: 6, damage: '1d8+4', damageType: 'slashing', ability: 'str', proficient: true });
  });

  it('las armas sutiles usan la mejor de FUE y DES y el mago no es competente con marciales', () => {
    const rogue = { ...fighter, classId: 'rogue' as const, scoreMethod: 'standard' as const, baseScores: { str: 8, dex: 15, con: 14, int: 13, wis: 12, cha: 10 }, backgroundBonus: { mode: '2-1' as const, plus2: 'dex' as const, plus1: 'con' as const }, classSkills: ['acrobatics', 'deception', 'insight', 'investigation'] as CharacterInput['classSkills'] };
    const sheet = computeSheet(rogue);
    expect(weaponAttack(rogue, sheet, rapier)).toMatchObject({ ability: 'dex', proficient: true, attackBonus: 5 });
    const wizard = { ...rogue, classId: 'wizard' as const };
    expect(weaponAttack(wizard, computeSheet(wizard), rapier)).toMatchObject({ proficient: false, attackBonus: 3 });
  });
});

describe('niveles', () => {
  it('los PV usan el promedio del dado de golpe y la competencia sube cada 4 niveles', () => {
    // Guerrero d10 con CON 15 (+2): 12 a nivel 1 y 6 + 2 = 8 por cada nivel más.
    expect(computeSheet(fighter)).toMatchObject({ level: 1, maxHp: 12, proficiencyBonus: 2 });
    expect(computeSheet({ ...fighter, level: 5 })).toMatchObject({ level: 5, maxHp: 44, proficiencyBonus: 3 });
    expect(computeSheet({ ...fighter, level: 20 })).toMatchObject({ maxHp: 164, proficiencyBonus: 6 });
  });

  it('cada nivel da al menos 1 PV aunque la Constitución sea muy baja', () => {
    const frail = { ...fighter, classId: 'wizard' as const, baseScores: { ...fighter.baseScores, con: 3 }, backgroundBonus: { mode: '2-1' as const, plus2: 'str' as const, plus1: 'dex' as const } };
    // d6 con CON 3 (−4): 6 − 4 = 2 a nivel 1, y 3 + 1 − 4 = 0 → 1 por nivel.
    expect(computeSheet({ ...frail, level: 3 }).maxHp).toBe(4);
  });

  it('los personajes guardados sin nivel son de nivel 1', () => {
    const { level: _level, ...old } = fighter;
    expect(withDefaults(old).level).toBe(1);
    expect(characterInputSchema.parse(old).level).toBe(1);
  });

  it('el nivel va de 1 a 20', () => {
    expect(characterInputSchema.safeParse({ ...fighter, level: 0 }).success).toBe(false);
    expect(characterInputSchema.safeParse({ ...fighter, level: 21 }).success).toBe(false);
    expect(characterInputSchema.safeParse({ ...fighter, level: 20 }).success).toBe(true);
  });
});

describe('acceso a conjuros por nivel', () => {
  it('nivel de conjuro más alto según el tipo de lanzador', () => {
    expect([1, 2, 3, 5, 17, 20].map((level) => maxSpellLevel('wizard', level))).toEqual([1, 1, 2, 3, 9, 9]);
    expect([1, 4, 5, 9, 17, 20].map((level) => maxSpellLevel('paladin', level))).toEqual([1, 1, 2, 3, 5, 5]);
    expect([1, 9, 10, 11, 13, 15, 17].map((level) => maxSpellLevel('warlock', level))).toEqual([1, 5, 5, 6, 7, 8, 9]);
    expect(maxSpellLevel('fighter', 20)).toBeNull();
  });

  it('un mago de nivel 3 ve trucos y conjuros de nivel 1 y 2 de mago', () => {
    const lists = spellAccess({ classId: 'wizard', backgroundId: 'soldier', level: 3 });
    expect(accessibleSpellLevels(lists)).toEqual([0, 1, 2]);
    expect(canAccessSpell(lists, { level: 2, classes: ['wizard', 'sorcerer'] })).toBe(true);
    expect(canAccessSpell(lists, { level: 3, classes: ['wizard'] })).toBe(false);
    expect(canAccessSpell(lists, { level: 1, classes: ['cleric'] })).toBe(false);
  });

  it('los medio lanzadores no tienen trucos de clase', () => {
    const lists = spellAccess({ classId: 'ranger', backgroundId: 'soldier', level: 5 });
    expect(accessibleSpellLevels(lists)).toEqual([1, 2]);
    expect(canAccessSpell(lists, { level: 0, classes: ['ranger'] })).toBe(false);
  });

  it('Iniciado en la magia da trucos y nivel 1 de su lista, aunque la clase no lance conjuros', () => {
    const lists = spellAccess({ classId: 'fighter', backgroundId: 'acolyte', level: 10 });
    expect(accessibleSpellLevels(lists)).toEqual([0, 1]);
    expect(canAccessSpell(lists, { level: 1, classes: ['cleric'] })).toBe(true);
    expect(canAccessSpell(lists, { level: 2, classes: ['cleric'] })).toBe(false);
    expect(spellAccess({ classId: 'fighter', backgroundId: 'soldier', level: 20 })).toEqual([]);
  });
});
