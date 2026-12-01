import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, spellAccess } from '@vtt4all/shared';
import { openDatabase, runMigrations } from './db.js';
import { Library } from './library.js';

const db = openDatabase(':memory:');
runMigrations(db);
const library = new Library(db);
const compendium = library.compendium(DEFAULT_RULES);
const srd = library.rules(DEFAULT_RULES, 'en');

describe('Compendio SRD 5.2', () => {
  it('carga el contenido local', () => {
    expect(library.list().find((book) => book.id === 'srd-2024')?.license).toBe('CC-BY-4.0');
    expect(compendium.counts.spells).toBeGreaterThan(300);
  });

  it('busca conjuros por nombre, nivel y clase', () => {
    expect(compendium.searchSpells({ q: 'fireb' })[0]?.key).toBe('srd-2024:fireball');
    expect(compendium.searchSpells({ level: 0, classId: 'wizard' }).every((s) => s.level === 0 && s.classes.includes('srd-2024:wizard'))).toBe(true);
    expect(compendium.spell('fireball')?.damage).toBe('8d6');
  });

  it('filtra los conjuros a los que tiene acceso un personaje', () => {
    const access = spellAccess({ classId: 'srd-2024:wizard', backgroundId: 'srd-2024:acolyte', level: 3 }, srd);
    const spells = compendium.searchSpells({ access });
    expect(spells.length).toBeGreaterThan(0);
    expect(spells.every((s) => s.level <= 2 && (s.classes.includes('srd-2024:wizard') || (s.classes.includes('srd-2024:cleric') && s.level <= 1)))).toBe(true);
    expect(spells.some((s) => s.key === 'srd-2024:fireball')).toBe(false);
    expect(spells.some((s) => s.key === 'srd-2024:guiding-bolt')).toBe(true);
    expect(compendium.searchSpells({ q: 'fireb', access: spellAccess({ classId: 'srd-2024:wizard', backgroundId: 'srd-2024:sage', level: 5 }, srd) })[0]?.key).toBe('srd-2024:fireball');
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

  it('da la versión en español y busca también por el nombre en inglés', () => {
    expect(compendium.spell('fireball', 'es')?.name).toBe('Bola de fuego');
    expect(compendium.searchSpells({ q: 'bola de fu' }, 'es')[0]?.key).toBe('srd-2024:fireball');
    expect(compendium.searchSpells({ q: 'fireball' }, 'es')[0]?.name).toBe('Bola de fuego');
    expect(compendium.creature('goblin-boss', 'es')?.name).toBe('Jefe goblin');
    expect(compendium.conditions('es').find((c) => c.key === 'srd-2024:prone')?.name).toBe('Derribado');
    // La versión en inglés no cambia.
    expect(compendium.spell('fireball', 'en')?.name).toBe('Fireball');
  });

  it('lo que no está traducido sigue en inglés', () => {
    const english = compendium.searchItems({}, 'en').length;
    expect(compendium.searchItems({}, 'es').length).toBe(Math.min(english, 50));
    expect(compendium.item('longsword', 'es')?.weapon?.damage).toBe('1d8');
  });

  it('no falla si falta la carpeta de libros', () => {
    const empty = new Library(db, '/no/existe');
    expect(empty.list()).toEqual([]);
    expect(() => empty.compendium(DEFAULT_RULES)).toThrow();
  });
});
