import { describe, expect, it } from 'vitest';
import { adjustDamage, doubleDice, type CharacterInput } from '@vtt4all/shared';
import { applyDamage, attackOptions, rollAttack, rollDamage } from './attacks.js';
import { Compendium } from './compendium.js';
import { withItemStats } from './equipment.js';
import type { AppContext } from './context.js';
import { openDatabase, runMigrations } from './db.js';
import { Store } from './store.js';

const compendium = new Compendium();

function setup() {
  const db = openDatabase(':memory:');
  runMigrations(db);
  const store = new Store(db);
  // Socket.io falso: acepta las emisiones sin enviar nada.
  const emitter: Record<string, unknown> = {};
  emitter.to = () => emitter;
  emitter.except = () => emitter;
  emitter.emit = () => true;
  const ctx = { store, compendium, io: emitter, config: undefined } as unknown as AppContext;
  const gm = store.createUser({ email: 'gm@example.com', displayName: 'GM', passwordHash: 'x', role: 'admin', locale: 'es' });
  const player = store.createUser({ email: 'pj@example.com', displayName: 'PJ', passwordHash: 'x', role: 'user', locale: 'es' });
  const wizard: CharacterInput = {
    name: 'Mira',
    speciesId: 'elf',
    size: 'medium',
    classId: 'wizard',
    backgroundId: 'sage',
    scoreMethod: 'standard',
    baseScores: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    backgroundBonus: { mode: '2-1', plus2: 'int', plus1: 'con' },
    classSkills: ['investigation', 'insight'],
    notes: '',
    inventory: [],
    currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    spells: [
      { id: 'fb', name: 'Rayo de fuego', level: 0, school: 'evocation', prepared: true, notes: '', ref: 'fire-bolt' },
      { id: 'mm', name: 'Proyectil mágico', level: 1, school: 'evocation', prepared: true, notes: '', ref: 'magic-missile' },
      { id: 'manual', name: 'Inventado', level: 1, school: null, prepared: true, notes: '' },
    ],
  };
  const character = store.createCharacter(player.id, wizard);
  const game = store.createGame(gm.id, 'Mesa');
  store.addPlayer(game.id, player.id, character.id);
  const scene = store.createScene(game.id, 'Cueva');
  store.setActiveScene(game.id, scene.id);
  const goblin = store.createToken({
    sceneId: scene.id, characterId: null, ownerId: null, label: 'Goblin', image: null,
    x: 0, y: 0, size: 1, hidden: false, creatureKey: 'goblin-warrior', disposition: 'enemy', hpMax: 1000,
  });
  const dummy = store.createToken({
    sceneId: scene.id, characterId: null, ownerId: null, label: 'Muñeco', image: null,
    x: 0, y: 0, size: 1, hidden: false, creatureKey: null, disposition: 'neutral',
  });
  const base = { gameId: game.id, userId: player.id, isGm: false, activeSceneId: scene.id };
  return { ctx, store, base, goblin, dummy, character };
}

describe('Ataques con conjuros', () => {
  it('solo ofrece conjuros del compendio con tirada de ataque', () => {
    const { ctx, base } = setup();
    const options = attackOptions(ctx, base);
    expect(options.map((option) => option.optionId)).toEqual(['fb']);
    // INT 17 → +3, competencia +2
    expect(options[0]?.attackBonus).toBe(5);
    expect(options[0]?.damage).toBe('1d10');
  });

  it('los espacios de conjuro llegan hasta el nivel que el personaje puede lanzar y los trucos escalan', () => {
    const { ctx, store, base, character } = setup();
    const orb = { id: 'orb', name: 'Orbe cromático', level: 1, school: 'evocation' as const, prepared: true, notes: '', ref: 'chromatic-orb' };
    store.updateCharacter(character.id, { ...character.data, spells: [...character.data.spells, orb] });
    expect(attackOptions(ctx, base).find((option) => option.optionId === 'orb')?.slotLevels).toEqual([1]);
    store.updateCharacter(character.id, { ...store.findCharacter(character.id)!.data, level: 5 });
    const options = attackOptions(ctx, base);
    expect(options.find((option) => option.optionId === 'orb')?.slotLevels).toEqual([1, 2, 3]);
    expect(options.find((option) => option.optionId === 'fb')?.damage).toBe('2d10');
  });

  it('compara la tirada con la CA del objetivo y respeta 1 y 20 naturales', () => {
    const { ctx, base, goblin } = setup();
    const ac = ctx.compendium.creature('goblin-warrior')!.armorClass;
    for (let i = 0; i < 200; i++) {
      const { result } = rollAttack(ctx, { ...base, targetTokenId: goblin.id, optionId: 'fb' });
      if (result.natural === 20) expect(result.hit).toBe(true);
      else if (result.natural === 1) expect(result.hit).toBe(false);
      else expect(result.hit).toBe(result.roll.total >= ac);
      expect(result.crit).toBe(result.natural === 20);
    }
  });

  it('sin CA conocida el resultado queda para el GM', () => {
    const { ctx, base, dummy } = setup();
    for (let i = 0; i < 50; i++) {
      const { result } = rollAttack(ctx, { ...base, targetTokenId: dummy.id, optionId: 'fb' });
      if (result.natural !== 1 && result.natural !== 20) expect(result.hit).toBeNull();
    }
  });

  it('el daño se tira una sola vez y solo si no falló', () => {
    const { ctx, base, goblin } = setup();
    let checkedHit = false;
    let checkedMiss = false;
    for (let i = 0; i < 300 && !(checkedHit && checkedMiss); i++) {
      const { result } = rollAttack(ctx, { ...base, targetTokenId: goblin.id, optionId: 'fb' });
      if (result.hit === false) {
        expect(() => rollDamage(ctx, { gameId: base.gameId, userId: base.userId, attackId: result.attackId })).toThrow();
        checkedMiss = true;
      } else {
        const { roll, message } = rollDamage(ctx, { gameId: base.gameId, userId: base.userId, attackId: result.attackId });
        expect(roll.dice[0]?.rolls.length).toBe(result.crit ? 2 : 1);
        expect(message.meta?.type).toBe('damage');
        expect(() => rollDamage(ctx, { gameId: base.gameId, userId: base.userId, attackId: result.attackId })).toThrow();
        checkedHit = true;
      }
    }
    expect(checkedHit && checkedMiss).toBe(true);
  });

  it('rechaza conjuros sin ataque y objetivos ocultos para jugadores', () => {
    const { ctx, store, base, goblin } = setup();
    expect(() => rollAttack(ctx, { ...base, targetTokenId: goblin.id, optionId: 'mm' })).toThrow();
    store.updateToken(goblin.id, { hidden: true });
    expect(() => rollAttack(ctx, { ...base, targetTokenId: goblin.id, optionId: 'fb' })).toThrow();
  });

  it('el daño se resta de los PV del objetivo', () => {
    const { ctx, store, base, goblin } = setup();
    for (let i = 0; i < 300; i++) {
      const before = store.findToken(goblin.id)!.hp!.current;
      const { result } = rollAttack(ctx, { ...base, targetTokenId: goblin.id, optionId: 'fb' });
      if (result.hit === false) continue;
      const { roll, applied } = rollDamage(ctx, { gameId: base.gameId, userId: base.userId, attackId: result.attackId });
      expect(applied?.amount).toBe(roll.total);
      expect(store.findToken(goblin.id)!.hp!.current).toBe(before - roll.total);
      return;
    }
    throw new Error('Ningún ataque impactó en 300 intentos');
  });

  it('a los personajes se les resta de la hoja y nunca baja de 0', () => {
    const { ctx, store, base, character } = setup();
    const scene = store.findGame(base.gameId)!.activeSceneId!;
    const token = store.createToken({
      sceneId: scene, characterId: character.id, ownerId: base.userId, label: 'Mira', image: null,
      x: 0, y: 0, size: 1, hidden: false, creatureKey: null, disposition: 'ally',
    });
    const result = applyDamage(ctx, base.gameId, token.id, [{ total: 999, type: 'fire' }]);
    expect(result).toMatchObject({ defeated: true });
    expect(store.findCharacter(character.id)!.sheet.currentHp).toBe(0);
  });

  it('el GM ataca con una criatura usando sus acciones de ataque', () => {
    const { ctx, store, base, goblin, character } = setup();
    const scene = store.findGame(base.gameId)!.activeSceneId!;
    const pc = store.createToken({
      sceneId: scene, characterId: character.id, ownerId: base.userId, label: 'Mira', image: null,
      x: 0, y: 0, size: 1, hidden: false, creatureKey: null, disposition: 'ally',
    });
    const gmId = store.findGame(base.gameId)!.gmId;
    const gm = { gameId: base.gameId, userId: gmId, isGm: true, activeSceneId: scene };
    const options = attackOptions(ctx, { ...gm, attackerTokenId: goblin.id });
    expect(options.map((option) => option.kind)).toEqual(['action', 'action']);
    expect(options[0]).toMatchObject({ attackBonus: 4, damage: '1d6+2', damageType: 'slashing' });

    // Un jugador no puede atacar con tokens ajenos.
    expect(() => attackOptions(ctx, { ...base, attackerTokenId: goblin.id })).toThrow();
    // Ni el goblin puede atacarse a sí mismo.
    expect(() => rollAttack(ctx, { ...gm, attackerTokenId: goblin.id, targetTokenId: goblin.id, optionId: 'action:0' })).toThrow();

    for (let i = 0; i < 300; i++) {
      const before = store.findCharacter(character.id)!.sheet.currentHp;
      if (before === 0) store.updateCharacter(character.id, { ...store.findCharacter(character.id)!.data, currentHp: 99 });
      const { result } = rollAttack(ctx, { ...gm, attackerTokenId: goblin.id, targetTokenId: pc.id, optionId: 'action:0' });
      expect(result.hit === null).toBe(false); // la CA del personaje se conoce
      if (!result.hit) continue;
      const hpBefore = store.findCharacter(character.id)!.sheet.currentHp;
      const { roll, applied } = rollDamage(ctx, { gameId: base.gameId, userId: gmId, attackId: result.attackId });
      expect(roll.total).toBeGreaterThanOrEqual(result.crit ? 4 : 3);
      expect(store.findCharacter(character.id)!.sheet.currentHp).toBe(Math.max(0, hpBefore - applied!.amount));
      return;
    }
    throw new Error('El goblin nunca impactó');
  });

  it('las armas equipadas del compendio aparecen como ataque con sus modificadores', () => {
    const { ctx, store, base, character } = setup();
    const data = store.findCharacter(character.id)!.data;
    const { data: withStats } = withItemStats(compendium, {
      ...data,
      inventory: [
        { id: 'd', name: 'Daga +1', quantity: 1, weight: 1, equipped: true, notes: '', ref: 'dagger-plus-1' },
        { id: 'b', name: 'Arco largo', quantity: 1, weight: 2, equipped: false, notes: '', ref: 'longbow' },
      ],
    });
    store.updateCharacter(character.id, withStats);
    const options = attackOptions(ctx, base);
    const dagger = options.find((option) => option.optionId === 'item:d');
    // DES 14 (+2) por ser sutil, competente (sencilla), +1 mágico
    expect(dagger).toMatchObject({ kind: 'weapon', attackBonus: 5, damage: '1d4+3', damageType: 'piercing' });
    // El arco no está equipado.
    expect(options.some((option) => option.optionId === 'item:b')).toBe(false);
  });

  it('aplica inmunidad, resistencia y vulnerabilidad', () => {
    const defenses = { immunities: 'poison', resistances: 'cold, fire', vulnerabilities: 'radiant' };
    expect(adjustDamage(9, 'poison', defenses)).toEqual({ amount: 0, adjustment: 'immune' });
    expect(adjustDamage(9, 'fire', defenses)).toEqual({ amount: 4, adjustment: 'resistant' });
    expect(adjustDamage(9, 'radiant', defenses)).toEqual({ amount: 18, adjustment: 'vulnerable' });
    expect(adjustDamage(9, 'acid', defenses)).toEqual({ amount: 9, adjustment: null });
    expect(adjustDamage(9, null, defenses)).toEqual({ amount: 9, adjustment: null });
  });

  it('el crítico duplica los dados', () => {
    expect(doubleDice('1d10')).toBe('2d10');
    expect(doubleDice('2d6 + 3')).toBe('4d6+3');
    expect(doubleDice('1d8-1d4+2')).toBe('2d8-2d4+2');
  });
});
