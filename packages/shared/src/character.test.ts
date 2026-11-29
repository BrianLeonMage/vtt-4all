import { describe, expect, it } from 'vitest';
import { characterInputSchema, computeSheet, formatModifier, type CharacterInput } from './character.js';
import { suggestClasses } from './srd.js';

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
