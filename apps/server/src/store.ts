import type { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_RULES,
  computeSheet,
  hpState,
  type Rules,
  type RulesSelection,
  withDefaults,
  type CharacterDetail,
  type CharacterInput,
  type CharacterSummary,
  type ChatMessage,
  type MessageMeta,
  type TokenDisposition,
  type GameMember,
  type GameRole,
  type GameSummary,
  type Locale,
  type PublicUser,
  type RollResult,
  type SceneSummary,
  type Token,
  type UserRole,
} from '@vtt4all/shared';
import { newId, newInviteCode, newSessionToken } from './lib/ids.js';
import { Library } from './library.js';

/**
 * Acceso a la base de datos. Todas las consultas SQL del servidor viven aquí,
 * para que cambiar a Postgres más adelante sea cambiar este archivo.
 * Este módulo no revisa permisos: eso lo hacen las rutas.
 */

type Row = Record<string, unknown>;

const SESSION_DAYS = 30;

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  role: UserRole;
  locale: Locale;
}

interface CharacterRow {
  id: string;
  owner_id: string;
  name: string;
  level: number;
  data: string;
  updated_at: string;
}

interface GameRow {
  id: string;
  gm_id: string;
  name: string;
  invite_code: string;
  active_scene: string | null;
  rules: string | null;
}

interface SceneRow {
  id: string;
  game_id: string;
  name: string;
  background: string | null;
  width: number | null;
  height: number | null;
  px_per_5ft: number;
}

interface TokenRow {
  id: string;
  scene_id: string;
  character_id: string | null;
  owner_id: string | null;
  label: string;
  image: string | null;
  x: number;
  y: number;
  size: number;
  hidden: number;
  creature_key: string | null;
  disposition: TokenDisposition;
  hp_current: number | null;
  hp_max: number | null;
}

export type NewToken = Omit<Token, 'id' | 'hp' | 'bloodied' | 'defeated'> & { hpMax?: number | null };

interface MessageRow {
  id: string;
  game_id: string;
  user_id: string | null;
  display_name: string | null;
  kind: 'text' | 'roll';
  body: string;
  roll: string | null;
  whisper_to: string | null;
  meta: string | null;
  created_at: string;
}

export interface StoredUser extends PublicUser {
  passwordHash: string;
}

export interface StoredGame {
  id: string;
  gmId: string;
  name: string;
  inviteCode: string;
  activeSceneId: string | null;
  rules: RulesSelection;
}

export interface StoredScene extends SceneSummary {
  gameId: string;
}

const toUser = (row: UserRow): StoredUser => ({
  id: row.id,
  email: row.email,
  displayName: row.display_name,
  role: row.role,
  locale: row.locale,
  passwordHash: row.password_hash,
});

export const toPublicUser = ({ passwordHash: _hash, ...user }: StoredUser): PublicUser => user;

const toGame = (row: GameRow): StoredGame => ({
  id: row.id,
  gmId: row.gm_id,
  name: row.name,
  inviteCode: row.invite_code,
  activeSceneId: row.active_scene,
  rules: row.rules ? (JSON.parse(row.rules) as RulesSelection) : DEFAULT_RULES,
});

const toScene = (row: SceneRow): StoredScene => ({
  id: row.id,
  gameId: row.game_id,
  name: row.name,
  background: row.background,
  width: row.width,
  height: row.height,
  pxPer5ft: row.px_per_5ft,
});

const toToken = (row: TokenRow): Token => {
  const hp = row.hp_max !== null && row.hp_max !== undefined ? { current: row.hp_current ?? row.hp_max, max: row.hp_max } : null;
  return {
  id: row.id,
  sceneId: row.scene_id,
  characterId: row.character_id,
  ownerId: row.owner_id,
  label: row.label,
  image: row.image,
  x: row.x,
  y: row.y,
  size: row.size,
  hidden: row.hidden === 1,
  creatureKey: row.creature_key ?? null,
  disposition: row.disposition ?? 'neutral',
  hp,
  ...hpState(hp),
  };
};

const toMessage = (row: MessageRow): ChatMessage => ({
  id: row.id,
  gameId: row.game_id,
  userId: row.user_id,
  displayName: row.display_name ?? '—',
  kind: row.kind,
  body: row.body,
  roll: row.roll ? (JSON.parse(row.roll) as RollResult) : null,
  whisperTo: row.whisper_to,
  meta: row.meta ? (JSON.parse(row.meta) as MessageMeta) : null,
  createdAt: row.created_at,
});

export class Store {
  readonly library: Library;

  constructor(
    private readonly db: DatabaseSync,
    library?: Library,
  ) {
    this.library = library ?? new Library(db);
  }

  /** Reglas para calcular hojas. Si falta un libro, reglas vacías: la hoja se abre con valores de reemplazo. */
  private rulesFor(selection: RulesSelection): Rules {
    try {
      return this.library.rules(selection, 'en');
    } catch {
      return { system: selection.system, books: [], classes: {}, subclasses: {}, species: {}, backgrounds: {}, feats: {} };
    }
  }

  private get<T>(sql: string, ...params: (string | number | null)[]): T | undefined {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }

  private all<T>(sql: string, ...params: (string | number | null)[]): T[] {
    return this.db.prepare(sql).all(...params) as T[];
  }

  private run(sql: string, ...params: (string | number | null)[]): number {
    return Number(this.db.prepare(sql).run(...params).changes);
  }

  private count(sql: string, ...params: (string | number | null)[]): number {
    return Number(this.get<Row>(sql, ...params)?.n ?? 0);
  }

  /** Ejecuta varias escrituras como una sola transacción. */
  transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  // ---------- Usuarios y sesiones ----------

  countUsers(): number {
    return this.count('SELECT COUNT(*) AS n FROM users');
  }

  findUserByEmail(email: string): StoredUser | undefined {
    const row = this.get<UserRow>('SELECT * FROM users WHERE email = ?', email);
    return row && toUser(row);
  }

  findUserById(id: string): StoredUser | undefined {
    const row = this.get<UserRow>('SELECT * FROM users WHERE id = ?', id);
    return row && toUser(row);
  }

  createUser(input: { email: string; displayName: string; passwordHash: string; role: UserRole; locale: Locale }): StoredUser {
    const id = newId();
    this.run(
      'INSERT INTO users (id, email, display_name, password_hash, role, locale) VALUES (?, ?, ?, ?, ?, ?)',
      id,
      input.email,
      input.displayName,
      input.passwordHash,
      input.role,
      input.locale,
    );
    return this.findUserById(id)!;
  }

  updateUserLocale(userId: string, locale: Locale): void {
    this.run('UPDATE users SET locale = ? WHERE id = ?', locale, userId);
  }

  createSession(userId: string): { token: string; expiresAt: Date } {
    const token = newSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    this.run('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)', token, userId, expiresAt.toISOString());
    return { token, expiresAt };
  }

  findUserBySession(token: string): StoredUser | undefined {
    const row = this.get<UserRow>(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.expires_at > ?`,
      token,
      new Date().toISOString(),
    );
    return row && toUser(row);
  }

  deleteSession(token: string): void {
    this.run('DELETE FROM sessions WHERE id = ?', token);
  }

  deleteExpiredSessions(): number {
    return this.run('DELETE FROM sessions WHERE expires_at <= ?', new Date().toISOString());
  }

  // ---------- Personajes ----------

  countCharacters(ownerId: string): number {
    return this.count('SELECT COUNT(*) AS n FROM characters WHERE owner_id = ?', ownerId);
  }

  listCharacters(ownerId: string): CharacterSummary[] {
    return this.all<CharacterRow>('SELECT * FROM characters WHERE owner_id = ? ORDER BY updated_at DESC', ownerId).map(
      (row) => {
        const data = withDefaults(JSON.parse(row.data) as CharacterInput);
        return {
          id: row.id,
          name: row.name,
          level: row.level,
          rules: data.rules,
          speciesId: data.speciesId,
          classId: data.classId,
          subclassId: data.subclassId,
          updatedAt: row.updated_at,
        };
      },
    );
  }

  findCharacter(id: string): CharacterDetail | undefined {
    const row = this.get<CharacterRow>('SELECT * FROM characters WHERE id = ?', id);
    if (!row) return undefined;
    const data = withDefaults(JSON.parse(row.data) as CharacterInput);
    return {
      id: row.id,
      ownerId: row.owner_id,
      name: row.name,
      level: row.level,
      rules: data.rules,
      speciesId: data.speciesId,
      classId: data.classId,
      subclassId: data.subclassId,
      updatedAt: row.updated_at,
      data,
      sheet: computeSheet(data, this.rulesFor(data.rules)),
    };
  }

  createCharacter(ownerId: string, data: CharacterInput): CharacterDetail {
    const id = newId();
    this.run(
      'INSERT INTO characters (id, owner_id, name, level, data) VALUES (?, ?, ?, ?, ?)',
      id,
      ownerId,
      data.name,
      data.level ?? 1,
      JSON.stringify(data),
    );
    return this.findCharacter(id)!;
  }

  updateCharacter(id: string, data: CharacterInput): CharacterDetail {
    this.run(
      "UPDATE characters SET name = ?, level = ?, data = ?, updated_at = datetime('now') WHERE id = ?",
      data.name,
      data.level ?? 1,
      JSON.stringify(data),
      id,
    );
    // El nombre del token sigue al del personaje.
    this.run('UPDATE tokens SET label = ? WHERE character_id = ?', data.name, id);
    return this.findCharacter(id)!;
  }

  /** Todos los personajes (para tareas de mantenimiento al arrancar). */
  allCharacters(): { id: string; data: CharacterInput }[] {
    return this.all<CharacterRow>('SELECT id, data FROM characters').map((row) => ({
      id: row.id,
      data: withDefaults(JSON.parse(row.data) as CharacterInput),
    }));
  }

  deleteCharacter(id: string): void {
    this.run('DELETE FROM characters WHERE id = ?', id);
  }

  /** ¿`gmId` dirige alguna partida en la que juega este personaje? */
  isCharacterInGameOf(characterId: string, gmId: string): boolean {
    return (
      this.count(
        `SELECT COUNT(*) AS n FROM game_members m JOIN games g ON g.id = m.game_id
         WHERE m.character_id = ? AND g.gm_id = ?`,
        characterId,
        gmId,
      ) > 0
    );
  }

  // ---------- Partidas ----------

  countOwnedGames(gmId: string): number {
    return this.count('SELECT COUNT(*) AS n FROM games WHERE gm_id = ?', gmId);
  }

  listGames(userId: string): GameSummary[] {
    return this.all<Row>(
      `SELECT g.id, g.name, g.rules, m.role, gm.display_name AS gm_name,
              (SELECT COUNT(*) FROM game_members x WHERE x.game_id = g.id AND x.role = 'player') AS player_count
       FROM game_members m
       JOIN games g ON g.id = m.game_id
       JOIN users gm ON gm.id = g.gm_id
       WHERE m.user_id = ?
       ORDER BY g.created_at DESC`,
      userId,
    ).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      rules: row.rules ? (JSON.parse(String(row.rules)) as RulesSelection) : DEFAULT_RULES,
      role: row.role as GameRole,
      gmName: String(row.gm_name),
      playerCount: Number(row.player_count),
    }));
  }

  findGame(id: string): StoredGame | undefined {
    const row = this.get<GameRow>('SELECT * FROM games WHERE id = ?', id);
    return row && toGame(row);
  }

  findGameByCode(code: string): StoredGame | undefined {
    const row = this.get<GameRow>('SELECT * FROM games WHERE invite_code = ?', code);
    return row && toGame(row);
  }

  private uniqueInviteCode(): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      const code = newInviteCode();
      if (!this.findGameByCode(code)) return code;
    }
    throw new Error('No se pudo generar un código de invitación único');
  }

  createGame(gmId: string, name: string, rules: RulesSelection = DEFAULT_RULES): StoredGame {
    const id = newId();
    this.transaction(() => {
      this.run(
        'INSERT INTO games (id, gm_id, name, invite_code, rules) VALUES (?, ?, ?, ?, ?)',
        id,
        gmId,
        name,
        this.uniqueInviteCode(),
        JSON.stringify(rules),
      );
      this.run("INSERT INTO game_members (game_id, user_id, role) VALUES (?, ?, 'gm')", id, gmId);
    });
    return this.findGame(id)!;
  }

  setGameRules(gameId: string, rules: RulesSelection): void {
    this.run('UPDATE games SET rules = ? WHERE id = ?', JSON.stringify(rules), gameId);
  }

  regenerateInviteCode(gameId: string): string {
    const code = this.uniqueInviteCode();
    this.run('UPDATE games SET invite_code = ? WHERE id = ?', code, gameId);
    return code;
  }

  deleteGame(id: string): void {
    this.run('DELETE FROM games WHERE id = ?', id);
  }

  setActiveScene(gameId: string, sceneId: string | null): void {
    this.run('UPDATE games SET active_scene = ? WHERE id = ?', sceneId, gameId);
  }

  getMemberRole(gameId: string, userId: string): GameRole | undefined {
    return this.get<{ role: GameRole }>('SELECT role FROM game_members WHERE game_id = ? AND user_id = ?', gameId, userId)
      ?.role;
  }

  countPlayers(gameId: string): number {
    return this.count("SELECT COUNT(*) AS n FROM game_members WHERE game_id = ? AND role = 'player'", gameId);
  }

  addPlayer(gameId: string, userId: string, characterId: string | null): void {
    this.run("INSERT INTO game_members (game_id, user_id, character_id, role) VALUES (?, ?, ?, 'player')", gameId, userId, characterId);
  }

  setMemberCharacter(gameId: string, userId: string, characterId: string | null): void {
    this.run('UPDATE game_members SET character_id = ? WHERE game_id = ? AND user_id = ?', characterId, gameId, userId);
  }

  removeMember(gameId: string, userId: string): void {
    this.run("DELETE FROM game_members WHERE game_id = ? AND user_id = ? AND role = 'player'", gameId, userId);
  }

  listMembers(gameId: string): GameMember[] {
    return this.all<Row>(
      `SELECT m.user_id, u.display_name, m.role, m.character_id, c.name AS character_name
       FROM game_members m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN characters c ON c.id = m.character_id
       WHERE m.game_id = ?
       ORDER BY m.role = 'gm' DESC, m.joined_at`,
      gameId,
    ).map((row) => ({
      userId: String(row.user_id),
      displayName: String(row.display_name),
      role: row.role as GameRole,
      characterId: (row.character_id as string | null) ?? null,
      characterName: (row.character_name as string | null) ?? null,
    }));
  }

  // ---------- Escenas ----------

  countScenes(gameId: string): number {
    return this.count('SELECT COUNT(*) AS n FROM scenes WHERE game_id = ?', gameId);
  }

  listScenes(gameId: string): StoredScene[] {
    return this.all<SceneRow>('SELECT * FROM scenes WHERE game_id = ? ORDER BY sort, created_at', gameId).map(toScene);
  }

  findScene(id: string): StoredScene | undefined {
    const row = this.get<SceneRow>('SELECT * FROM scenes WHERE id = ?', id);
    return row && toScene(row);
  }

  createScene(gameId: string, name: string): StoredScene {
    const id = newId();
    const sort = this.countScenes(gameId);
    this.run('INSERT INTO scenes (id, game_id, name, sort) VALUES (?, ?, ?, ?)', id, gameId, name, sort);
    return this.findScene(id)!;
  }

  updateScene(id: string, changes: { name?: string; pxPer5ft?: number }): StoredScene {
    if (changes.name !== undefined) this.run('UPDATE scenes SET name = ? WHERE id = ?', changes.name, id);
    if (changes.pxPer5ft !== undefined) this.run('UPDATE scenes SET px_per_5ft = ? WHERE id = ?', changes.pxPer5ft, id);
    return this.findScene(id)!;
  }

  setSceneBackground(id: string, background: string, width: number, height: number): StoredScene {
    this.run('UPDATE scenes SET background = ?, width = ?, height = ? WHERE id = ?', background, width, height, id);
    return this.findScene(id)!;
  }

  deleteScene(id: string): void {
    this.run('UPDATE games SET active_scene = NULL WHERE active_scene = ?', id);
    this.run('DELETE FROM scenes WHERE id = ?', id);
  }

  // ---------- Tokens ----------

  /** Los tokens de personajes toman los PV de la hoja. */
  private withCharacterHp<T extends Token>(token: T): T {
    if (!token.characterId) return token;
    const sheet = this.findCharacter(token.characterId)?.sheet;
    if (!sheet) return token;
    const hp = { current: sheet.currentHp, max: sheet.maxHp };
    return { ...token, hp, ...hpState(hp) };
  }

  listTokens(sceneId: string): Token[] {
    return this.all<TokenRow>('SELECT * FROM tokens WHERE scene_id = ? ORDER BY created_at', sceneId).map((row) =>
      this.withCharacterHp(toToken(row)),
    );
  }

  findToken(id: string): (Token & { gameId: string }) | undefined {
    const row = this.get<TokenRow & { game_id: string }>(
      'SELECT t.*, s.game_id FROM tokens t JOIN scenes s ON s.id = t.scene_id WHERE t.id = ?',
      id,
    );
    return row && this.withCharacterHp({ ...toToken(row), gameId: row.game_id });
  }

  /** Tokens de un personaje en todas las partidas (para avisar cuando cambian sus PV). */
  listCharacterTokens(characterId: string): (Token & { gameId: string })[] {
    return this.all<TokenRow & { game_id: string }>(
      'SELECT t.*, s.game_id FROM tokens t JOIN scenes s ON s.id = t.scene_id WHERE t.character_id = ?',
      characterId,
    ).map((row) => this.withCharacterHp({ ...toToken(row), gameId: row.game_id }));
  }

  setTokenHp(id: string, current: number, max: number): Token {
    this.run('UPDATE tokens SET hp_current = ?, hp_max = ? WHERE id = ?', current, max, id);
    return this.publicToken(id);
  }

  createToken(input: NewToken): Token {
    const id = newId();
    this.run(
      `INSERT INTO tokens (id, scene_id, character_id, owner_id, label, image, x, y, size, hidden, creature_key, disposition, hp_current, hp_max)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.sceneId,
      input.characterId,
      input.ownerId,
      input.label,
      input.image,
      input.x,
      input.y,
      input.size,
      input.hidden ? 1 : 0,
      input.creatureKey,
      input.disposition,
      input.hpMax ?? null,
      input.hpMax ?? null,
    );
    return this.publicToken(id);
  }

  private publicToken(id: string): Token {
    const { gameId: _gameId, ...token } = this.findToken(id)!;
    return token;
  }

  moveToken(id: string, x: number, y: number): void {
    this.run('UPDATE tokens SET x = ?, y = ? WHERE id = ?', x, y, id);
  }

  updateToken(id: string, changes: { label?: string; size?: number; hidden?: boolean; disposition?: TokenDisposition }): Token {
    if (changes.disposition !== undefined) this.run('UPDATE tokens SET disposition = ? WHERE id = ?', changes.disposition, id);
    if (changes.label !== undefined) this.run('UPDATE tokens SET label = ? WHERE id = ?', changes.label, id);
    if (changes.size !== undefined) this.run('UPDATE tokens SET size = ? WHERE id = ?', changes.size, id);
    if (changes.hidden !== undefined) this.run('UPDATE tokens SET hidden = ? WHERE id = ?', changes.hidden ? 1 : 0, id);
    return this.publicToken(id);
  }

  deleteToken(id: string): void {
    this.run('DELETE FROM tokens WHERE id = ?', id);
  }

  /** Borra los tokens de un personaje en todas las escenas de una partida. Devuelve lo borrado. */
  deleteCharacterTokensInGame(gameId: string, characterId: string): { tokenId: string; sceneId: string }[] {
    return this.deleteTokensWhere(gameId, 't.character_id = ?', characterId);
  }

  /** Borra los tokens de un jugador en todas las escenas de una partida. Devuelve lo borrado. */
  deleteOwnerTokensInGame(gameId: string, ownerId: string): { tokenId: string; sceneId: string }[] {
    return this.deleteTokensWhere(gameId, 't.owner_id = ?', ownerId);
  }

  private deleteTokensWhere(gameId: string, condition: string, value: string): { tokenId: string; sceneId: string }[] {
    const rows = this.all<{ id: string; scene_id: string }>(
      `SELECT t.id, t.scene_id FROM tokens t JOIN scenes s ON s.id = t.scene_id WHERE s.game_id = ? AND ${condition}`,
      gameId,
      value,
    );
    for (const row of rows) this.deleteToken(row.id);
    return rows.map((row) => ({ tokenId: row.id, sceneId: row.scene_id }));
  }

  // ---------- Mensajes ----------

  addMessage(input: {
    gameId: string;
    userId: string;
    kind: 'text' | 'roll';
    body: string;
    roll: RollResult | null;
    whisperTo: string | null;
    meta?: MessageMeta | null;
  }): ChatMessage {
    const id = newId();
    this.run(
      'INSERT INTO messages (id, game_id, user_id, kind, body, roll, whisper_to, meta) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      input.gameId,
      input.userId,
      input.kind,
      input.body,
      input.roll ? JSON.stringify(input.roll) : null,
      input.whisperTo,
      input.meta ? JSON.stringify(input.meta) : null,
    );
    const row = this.get<MessageRow>(
      'SELECT m.*, u.display_name FROM messages m LEFT JOIN users u ON u.id = m.user_id WHERE m.id = ?',
      id,
    );
    return toMessage(row!);
  }

  /** Últimos mensajes que `viewerId` puede ver. El GM ve también los susurros. */
  recentMessages(gameId: string, viewerId: string, isGm: boolean, limit = 50): ChatMessage[] {
    return this.all<MessageRow>(
      `SELECT * FROM (
         SELECT m.*, m.rowid AS seq, u.display_name FROM messages m LEFT JOIN users u ON u.id = m.user_id
         WHERE m.game_id = ? AND (? = 1 OR m.whisper_to IS NULL OR m.whisper_to = ? OR m.user_id = ?)
         ORDER BY m.rowid DESC LIMIT ?
       ) ORDER BY seq`,
      gameId,
      isGm ? 1 : 0,
      viewerId,
      viewerId,
      limit,
    ).map(toMessage);
  }
}
