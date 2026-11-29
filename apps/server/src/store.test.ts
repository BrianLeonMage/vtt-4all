import { describe, expect, it } from 'vitest';
import type { CharacterInput } from '@vtt4all/shared';
import { openDatabase, runMigrations } from './db.js';
import { Store } from './store.js';

function setup() {
  const db = openDatabase(':memory:');
  runMigrations(db);
  const store = new Store(db);
  const gm = store.createUser({ email: 'gm@example.com', displayName: 'GM', passwordHash: 'x', role: 'admin', locale: 'es' });
  const player = store.createUser({ email: 'pj@example.com', displayName: 'PJ', passwordHash: 'x', role: 'user', locale: 'en' });
  return { store, gm, player };
}

const character: CharacterInput = {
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
  inventory: [],
  currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  spells: [],
};

describe('Store', () => {
  it('las migraciones son idempotentes', () => {
    const db = openDatabase(':memory:');
    expect(runMigrations(db).length).toBeGreaterThan(0);
    expect(runMigrations(db)).toEqual([]);
  });

  it('busca usuarios por correo sin distinguir mayúsculas y por sesión', () => {
    const { store, player } = setup();
    expect(store.findUserByEmail('PJ@EXAMPLE.COM')?.id).toBe(player.id);
    const { token } = store.createSession(player.id);
    expect(store.findUserBySession(token)?.id).toBe(player.id);
    store.deleteSession(token);
    expect(store.findUserBySession(token)).toBeUndefined();
  });

  it('crea partidas con código y miembros', () => {
    const { store, gm, player } = setup();
    const created = store.createCharacter(player.id, character);
    const game = store.createGame(gm.id, 'Mesa');
    expect(game.inviteCode).toMatch(/^[A-Z2-9]{6}$/);
    store.addPlayer(game.id, player.id, created.id);
    expect(store.getMemberRole(game.id, gm.id)).toBe('gm');
    expect(store.countPlayers(game.id)).toBe(1);
    expect(store.isCharacterInGameOf(created.id, gm.id)).toBe(true);
    expect(store.listMembers(game.id).map((m) => m.characterName)).toEqual([null, 'Aldric']);
  });

  it('mueve tokens y el nombre sigue al personaje', () => {
    const { store, gm, player } = setup();
    const created = store.createCharacter(player.id, character);
    const game = store.createGame(gm.id, 'Mesa');
    const scene = store.createScene(game.id, 'Taberna');
    const token = store.createToken({
      sceneId: scene.id, characterId: created.id, ownerId: player.id, label: 'Aldric',
      image: null, x: 10, y: 20, size: 1, hidden: false, creatureKey: null, disposition: 'ally',
    });
    store.moveToken(token.id, 300.5, 120);
    expect(store.findToken(token.id)).toMatchObject({ x: 300.5, y: 120, gameId: game.id });
    store.updateCharacter(created.id, { ...character, name: 'Aldric II' });
    expect(store.listTokens(scene.id)[0]?.label).toBe('Aldric II');
  });

  it('los jugadores no ven las tiradas secretas de otros; el GM sí', () => {
    const { store, gm, player } = setup();
    const game = store.createGame(gm.id, 'Mesa');
    store.addMessage({ gameId: game.id, userId: player.id, kind: 'text', body: 'hola', roll: null, whisperTo: null });
    store.addMessage({ gameId: game.id, userId: gm.id, kind: 'text', body: 'secreto', roll: null, whisperTo: gm.id });
    expect(store.recentMessages(game.id, player.id, false).map((m) => m.body)).toEqual(['hola']);
    expect(store.recentMessages(game.id, gm.id, true).map((m) => m.body)).toEqual(['hola', 'secreto']);
  });

  it('borra los tokens de un personaje o de un jugador en toda la partida', () => {
    const { store, gm, player } = setup();
    const created = store.createCharacter(player.id, character);
    const game = store.createGame(gm.id, 'Mesa');
    const [a, b] = [store.createScene(game.id, 'A'), store.createScene(game.id, 'B')];
    for (const scene of [a, b]) {
      store.createToken({ sceneId: scene.id, characterId: created.id, ownerId: player.id, label: 'Aldric', image: null, x: 0, y: 0, size: 1, hidden: false, creatureKey: null, disposition: 'neutral' });
    }
    store.createToken({ sceneId: a.id, characterId: null, ownerId: null, label: 'Goblin', image: null, x: 0, y: 0, size: 1, hidden: false, creatureKey: null, disposition: 'neutral' });
    expect(store.deleteCharacterTokensInGame(game.id, created.id)).toHaveLength(2);
    expect(store.listTokens(a.id).map((t) => t.label)).toEqual(['Goblin']);
    store.createToken({ sceneId: b.id, characterId: created.id, ownerId: player.id, label: 'Aldric', image: null, x: 0, y: 0, size: 1, hidden: false, creatureKey: null, disposition: 'neutral' });
    expect(store.deleteOwnerTokensInGame(game.id, player.id)).toEqual([{ tokenId: expect.any(String), sceneId: b.id }]);
  });

  it('los personajes antiguos reciben inventario y conjuros vacíos', () => {
    const { store, player } = setup();
    const { inventory: _i, currency: _c, spells: _s, ...old } = character;
    const created = store.createCharacter(player.id, old as CharacterInput);
    expect(store.findCharacter(created.id)?.data.inventory).toEqual([]);
    expect(store.findCharacter(created.id)?.sheet.spellcasting).toBeNull();
  });

  it('los tokens llevan PV: propios o los de la hoja del personaje', () => {
    const { store, gm, player } = setup();
    const created = store.createCharacter(player.id, character);
    const game = store.createGame(gm.id, 'Mesa');
    const scene = store.createScene(game.id, 'Cueva');
    const goblin = store.createToken({
      sceneId: scene.id, characterId: null, ownerId: null, label: 'Goblin', image: null,
      x: 0, y: 0, size: 1, hidden: false, creatureKey: null, disposition: 'enemy', hpMax: 10,
    });
    expect(goblin.hp).toEqual({ current: 10, max: 10 });
    expect(store.setTokenHp(goblin.id, 5, 10)).toMatchObject({ bloodied: true, defeated: false });
    expect(store.setTokenHp(goblin.id, 0, 10)).toMatchObject({ bloodied: true, defeated: true });

    const pc = store.createToken({
      sceneId: scene.id, characterId: created.id, ownerId: player.id, label: 'Aldric', image: null,
      x: 0, y: 0, size: 1, hidden: false, creatureKey: null, disposition: 'ally',
    });
    expect(pc.hp).toEqual({ current: 12, max: 12 });
    store.updateCharacter(created.id, { ...created.data, currentHp: 3 });
    expect(store.listCharacterTokens(created.id)[0]?.hp).toEqual({ current: 3, max: 12 });

    const prop = store.createToken({
      sceneId: scene.id, characterId: null, ownerId: null, label: 'Barril', image: null,
      x: 0, y: 0, size: 1, hidden: false, creatureKey: null, disposition: 'neutral',
    });
    expect(prop.hp).toBeNull();
    expect(prop.defeated).toBe(false);
  });

  it('borrar la escena activa la desactiva', () => {
    const { store, gm } = setup();
    const game = store.createGame(gm.id, 'Mesa');
    const scene = store.createScene(game.id, 'Cueva');
    store.setActiveScene(game.id, scene.id);
    store.deleteScene(scene.id);
    expect(store.findGame(game.id)?.activeSceneId).toBeNull();
  });
});
