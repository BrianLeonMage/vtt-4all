import { describe, expect, it } from 'vitest';
import { DiceError, parseDice, roll, type RandomInt } from './dice.js';
import { abilityModifier, proficiencyBonus } from './types.js';

/** Devuelve los valores en orden, para pruebas predecibles. */
function sequence(...values: number[]): RandomInt {
  let index = 0;
  return () => {
    const value = values[index++];
    if (value === undefined) throw new Error('Se acabaron los valores de prueba');
    return value;
  };
}

describe('parseDice', () => {
  it('entiende un dado solo', () => {
    expect(parseDice('d20')).toEqual([{ kind: 'dice', sign: 1, count: 1, sides: 20 }]);
  });

  it('entiende dados con modificadores', () => {
    expect(parseDice('2d6 + 3 - 1')).toEqual([
      { kind: 'dice', sign: 1, count: 2, sides: 6 },
      { kind: 'constant', sign: 1, value: 3 },
      { kind: 'constant', sign: -1, value: 1 },
    ]);
  });

  it('entiende ventaja y desventaja', () => {
    expect(parseDice('2d20kh1')[0]).toMatchObject({ keep: { mode: 'highest', count: 1 } });
    expect(parseDice('2d20kl1')[0]).toMatchObject({ keep: { mode: 'lowest', count: 1 } });
  });

  it.each(['', 'abc', '2d', 'd1', '0d6', '101d6', '2d20kh3', '1d20++2'])('rechaza "%s"', (input) => {
    expect(() => parseDice(input)).toThrow(DiceError);
  });
});

describe('roll', () => {
  it('suma dados y modificadores', () => {
    const result = roll('2d6+3', sequence(4, 5));
    expect(result.total).toBe(12);
    expect(result.dice[0]?.rolls).toEqual([4, 5]);
    expect(result.modifier).toBe(3);
  });

  it('con ventaja se queda con el más alto', () => {
    const result = roll('2d20kh1+5', sequence(7, 18));
    expect(result.dice[0]?.kept).toEqual([1]);
    expect(result.total).toBe(23);
  });

  it('con desventaja se queda con el más bajo', () => {
    const result = roll('2d20kl1', sequence(7, 18));
    expect(result.total).toBe(7);
  });

  it('tira características con 4d6kh3', () => {
    const result = roll('4d6kh3', sequence(1, 6, 3, 5));
    expect(result.dice[0]?.kept).toEqual([1, 2, 3]);
    expect(result.total).toBe(14);
  });

  it('resta grupos de dados negativos', () => {
    expect(roll('1d8-1d4', sequence(6, 2)).total).toBe(4);
  });

  it('con el azar real siempre queda dentro del rango', () => {
    for (let i = 0; i < 1000; i++) {
      const { total } = roll('1d20');
      expect(total).toBeGreaterThanOrEqual(1);
      expect(total).toBeLessThanOrEqual(20);
    }
  });
});

describe('reglas básicas', () => {
  it('calcula modificadores de característica', () => {
    expect(abilityModifier(10)).toBe(0);
    expect(abilityModifier(8)).toBe(-1);
    expect(abilityModifier(15)).toBe(2);
    expect(abilityModifier(20)).toBe(5);
  });

  it('calcula el bonificador de competencia', () => {
    expect(proficiencyBonus(1)).toBe(2);
    expect(proficiencyBonus(4)).toBe(2);
    expect(proficiencyBonus(5)).toBe(3);
    expect(proficiencyBonus(17)).toBe(6);
    expect(proficiencyBonus(20)).toBe(6);
  });
});
