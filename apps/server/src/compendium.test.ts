import { describe, expect, it } from 'vitest';
import { Compendium } from './compendium.js';

const compendium = new Compendium();

describe('Compendio SRD 5.2', () => {
  it('carga el contenido local', () => {
    expect(compendium.loaded).toBe(true);
    expect(compendium.meta?.license).toBe('CC-BY-4.0');
    expect(compendium.meta?.counts.spells).toBeGreaterThan(300);
  });

  it('busca conjuros por nombre, nivel y clase', () => {
    expect(compendium.searchSpells({ q: 'fireb' })[0]?.key).toBe('fireball');
    expect(compendium.searchSpells({ level: 0, classId: 'wizard' }).every((s) => s.level === 0 && s.classes.includes('wizard'))).toBe(true);
    expect(compendium.spell('fireball')?.damage).toBe('8d6');
  });

  it('las búsquedas ponen primero lo que empieza con el texto', () => {
    const names = compendium.searchItems({ q: 'rope' }).map((item) => item.name);
    expect(names[0]?.toLowerCase().startsWith('rope')).toBe(true);
  });

  it('trae armas con propiedades y armaduras con CA', () => {
    expect(compendium.item('longsword')?.weapon?.damage).toBe('1d8');
    expect(compendium.item('chain-mail')?.armor?.acBase).toBe(16);
  });

  it('trae criaturas con acciones', () => {
    const goblin = compendium.searchCreatures({ q: 'goblin' })[0];
    expect(goblin).toBeDefined();
    expect(compendium.creature(goblin!.key)?.actions.length).toBeGreaterThan(0);
  });

  it('no falla si falta la carpeta', () => {
    const empty = new Compendium('/no/existe');
    expect(empty.loaded).toBe(false);
    expect(empty.searchSpells({ q: 'x' })).toEqual([]);
  });
});
