/**
 * Esquemas y tipos de la API, compartidos por servidor y cliente.
 */
import { z } from 'zod';
import type { RollResult } from './dice.js';
import type { CharacterInput, ComputedSheet } from './character.js';
import type { GameRole, Locale, UserRole } from './types.js';
import type { BookCollection, BookManifest } from './book.js';
import { DEFAULT_RULES, rulesSelectionSchema, type RulesSelection } from './rules.js';

// ---------- Cuentas ----------

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  displayName: z.string().trim().min(1).max(40),
  password: z.string().min(8).max(128),
  locale: z.enum(['es', 'en']).default('es'),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  locale: Locale;
}

// ---------- Personajes ----------

export interface CharacterSummary {
  id: string;
  name: string;
  level: number;
  /** Reglas del personaje: no cambian después de crearlo. */
  rules: RulesSelection;
  speciesId: string;
  classId: string;
  subclassId: string | null;
  updatedAt: string;
}

export interface CharacterDetail extends CharacterSummary {
  ownerId: string;
  data: CharacterInput;
  sheet: ComputedSheet;
}

export const hpUpdateSchema = z.object({ currentHp: z.number().int().min(0).max(999) });

// ---------- Partidas ----------

export const createGameSchema = z.object({
  name: z.string().trim().min(1).max(60),
  /** Reglas de la partida. Después solo se pueden agregar libros, no quitar. */
  rules: rulesSelectionSchema.default(DEFAULT_RULES),
});

export const updateGameRulesSchema = z.object({ books: z.array(z.string().min(1).max(60)).min(1).max(20) });

export const joinGameSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6}$/, 'El código tiene 6 letras o números'),
  characterId: z.string().uuid().optional(),
});

export const setMemberCharacterSchema = z.object({ characterId: z.string().uuid().nullable() });

export interface GameSummary {
  id: string;
  name: string;
  rules: RulesSelection;
  role: GameRole;
  gmName: string;
  playerCount: number;
}

export interface GameMember {
  userId: string;
  displayName: string;
  role: GameRole;
  characterId: string | null;
  characterName: string | null;
}

export interface GameDetail {
  id: string;
  name: string;
  rules: RulesSelection;
  gmId: string;
  /** Solo lo recibe el GM. */
  inviteCode?: string;
  activeSceneId: string | null;
  members: GameMember[];
  scenes: SceneSummary[];
}

// ---------- Escenas y tokens ----------

export const createSceneSchema = z.object({ name: z.string().trim().min(1).max(60) });

export const updateSceneSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  pxPer5ft: z.number().positive().max(1000).optional(),
});

/** Relación del token con el grupo: define su color y si se le puede atacar. */
export const TOKEN_DISPOSITIONS = ['ally', 'neutral', 'enemy'] as const;
export type TokenDisposition = (typeof TOKEN_DISPOSITIONS)[number];

export const createTokenSchema = z.object({
  label: z.string().trim().min(1).max(40),
  characterId: z.string().uuid().nullable().optional(),
  x: z.number().finite(),
  y: z.number().finite(),
  size: z.number().min(0.25).max(10).default(1),
  hidden: z.boolean().default(false),
  /** Criatura del compendio (bestiario del GM). */
  creatureKey: z.string().max(80).nullable().optional(),
  disposition: z.enum(TOKEN_DISPOSITIONS).optional(),
});

export interface SceneSummary {
  id: string;
  name: string;
  background: string | null;
  width: number | null;
  height: number | null;
  pxPer5ft: number;
}

export interface Token {
  id: string;
  sceneId: string;
  characterId: string | null;
  ownerId: string | null;
  label: string;
  image: string | null;
  x: number;
  y: number;
  size: number;
  hidden: boolean;
  creatureKey: string | null;
  disposition: TokenDisposition;
  /** PV actuales y máximos. `null` si el token no tiene PV o si quien mira no puede verlos. */
  hp: { current: number; max: number } | null;
  /** Con la mitad de PV o menos. Lo ven todos, aunque no vean los números. */
  bloodied: boolean;
  /** Con 0 PV: el token se muestra en gris. */
  defeated: boolean;
}

/** Lo que un jugador puede ver de un token que no es aliado ni suyo: sin números de PV. */
export function redactTokenHp(token: Token): Token {
  return token.disposition === 'ally' ? token : { ...token, hp: null };
}

/** Estado de salud a partir de los PV. */
export function hpState(hp: { current: number; max: number } | null): { bloodied: boolean; defeated: boolean } {
  if (!hp || hp.max <= 0) return { bloodied: false, defeated: false };
  return { bloodied: hp.current <= hp.max / 2, defeated: hp.current <= 0 };
}

export const tokenHpSchema = z
  .object({
    /** Positivo cura, negativo es daño. */
    delta: z.number().int().min(-9999).max(9999).optional(),
    current: z.number().int().min(0).max(99999).optional(),
    max: z.number().int().min(1).max(99999).optional(),
  })
  .refine((value) => value.delta !== undefined || value.current !== undefined || value.max !== undefined, 'Nada que cambiar');

export interface SceneDetail extends SceneSummary {
  tokens: Token[];
}

// ---------- Chat y tiradas ----------

export interface ChatMessage {
  id: string;
  gameId: string;
  userId: string | null;
  displayName: string;
  kind: 'text' | 'roll';
  body: string;
  roll: RollResult | null;
  /** Si existe, solo lo ven el autor, el destinatario y el GM. */
  whisperTo: string | null;
  /** Contexto de tiradas de ataque y daño. */
  meta: MessageMeta | null;
  createdAt: string;
}

export type MessageMeta =
  | {
      type: 'attack';
      attackId: string;
      attacker: string;
      target: string;
      spell: string;
      natural: number;
      /** null si no se conoce la CA del objetivo: decide el GM. */
      hit: boolean | null;
      crit: boolean;
    }
  | {
      type: 'damage';
      attackId: string;
      attacker: string;
      target: string;
      spell: string;
      damageType: string | null;
      crit: boolean;
      healing: boolean;
      /** PV que se restaron al objetivo; null si el objetivo no tiene PV (lo aplica el GM). */
      applied: number | null;
      adjustment: DamageAdjustment;
      targetDefeated: boolean;
    };

export type DamageAdjustment = 'resistant' | 'immune' | 'vulnerable' | null;

/** Lista de tipos de daño del compendio ("cold, fire, poison") a un conjunto. */
function damageTypeSet(list: string | null | undefined): Set<string> {
  return new Set((list ?? '').toLowerCase().split(/[,;]|\band\b/).map((part) => part.trim()).filter(Boolean));
}

/**
 * Aplica inmunidad (0), resistencia (mitad, redondeando hacia abajo) o vulnerabilidad (doble)
 * según el tipo de daño. Sin tipo, el daño no cambia.
 */
export function adjustDamage(
  total: number,
  damageType: string | null,
  defenses: { immunities?: string | null; resistances?: string | null; vulnerabilities?: string | null } | null,
): { amount: number; adjustment: DamageAdjustment } {
  const amount = Math.max(0, total);
  if (!damageType || !defenses) return { amount, adjustment: null };
  const type = damageType.toLowerCase();
  if (damageTypeSet(defenses.immunities).has(type)) return { amount: 0, adjustment: 'immune' };
  if (damageTypeSet(defenses.resistances).has(type)) return { amount: Math.floor(amount / 2), adjustment: 'resistant' };
  if (damageTypeSet(defenses.vulnerabilities).has(type)) return { amount: amount * 2, adjustment: 'vulnerable' };
  return { amount, adjustment: null };
}

// ---------- Ataques ----------

/** Algo con lo que se puede atacar: un conjuro de la hoja o una acción de ataque de una criatura. */
export interface AttackOption {
  optionId: string;
  kind: 'spell' | 'weapon' | 'action';
  name: string;
  /** Nivel del conjuro; null en las acciones de criaturas. */
  level: number | null;
  /** Niveles de espacio con los que se puede lanzar (vacío en los trucos). */
  slotLevels: number[];
  attackBonus: number;
  damage: string | null;
  damageType: string | null;
  healing: boolean;
}

export const attackRollSchema = z.object({
  targetTokenId: z.string().uuid(),
  optionId: z.string().min(1).max(60),
  slotLevel: z.number().int().min(1).max(9).optional(),
  /** Solo el GM: token con el que ataca (criatura o personaje). Sin él, ataca el personaje propio. */
  attackerTokenId: z.string().uuid().optional(),
});

export const attackDamageSchema = z.object({ attackId: z.string().uuid() });

export interface DamageResult {
  roll: RollResult;
  /** Lo que se restó al objetivo; null si no tiene PV. */
  applied: { amount: number; adjustment: DamageAdjustment; defeated: boolean } | null;
}

export interface AttackResult {
  attackId: string;
  roll: RollResult;
  natural: number;
  hit: boolean | null;
  crit: boolean;
}

export const chatSendSchema = z.object({ body: z.string().trim().min(1).max(500) });

export const diceRollSchema = z.object({
  expression: z.string().trim().min(1).max(100),
  label: z.string().trim().max(60).optional(),
  /** Tirada oculta: solo la ve el GM (y quien tira). */
  secret: z.boolean().default(false),
});

export const tokenMoveSchema = z.object({
  tokenId: z.string().uuid(),
  x: z.number().finite(),
  y: z.number().finite(),
});

// ---------- Eventos de Socket.io ----------

export interface ServerToClientEvents {
  'chat:message': (message: ChatMessage) => void;
  'token:moved': (move: { tokenId: string; x: number; y: number }) => void;
  'token:created': (token: Token) => void;
  'token:updated': (token: Token) => void;
  'token:deleted': (payload: { tokenId: string; sceneId: string }) => void;
  'scene:activated': (payload: { sceneId: string | null }) => void;
  'scene:updated': (scene: SceneSummary) => void;
  'game:members': (members: GameMember[]) => void;
  /** El GM agregó libros a la partida. */
  'game:rules': (rules: RulesSelection) => void;
}

export type Ack<T> = (response: { ok: true; data: T } | { ok: false; error: string }) => void;

export interface ClientToServerEvents {
  'game:join': (gameId: string, ack: Ack<{ messages: ChatMessage[] }>) => void;
  'chat:send': (payload: z.input<typeof chatSendSchema>, ack: Ack<null>) => void;
  'dice:roll': (payload: z.input<typeof diceRollSchema>, ack: Ack<null>) => void;
  /** Durante el arrastre: se reenvía a los demás sin guardar. */
  'token:moving': (payload: z.input<typeof tokenMoveSchema>) => void;
  /** Al soltar: se guarda y se reenvía. */
  'token:move': (payload: z.input<typeof tokenMoveSchema>, ack: Ack<null>) => void;
  'attack:roll': (payload: z.input<typeof attackRollSchema>, ack: Ack<AttackResult>) => void;
  'attack:damage': (payload: z.input<typeof attackDamageSchema>, ack: Ack<DamageResult>) => void;
}

/** Formato de error de la API REST. */
export interface ApiError {
  error: string;
  details?: unknown;
}

// ---------- Libros de reglas ----------

/** Libro disponible en el servidor, sin su contenido. */
export interface BookInfo
  extends Pick<
    BookManifest,
    'id' | 'name' | 'version' | 'system' | 'kind' | 'requires' | 'language' | 'description' | 'authors' | 'license' | 'attribution' | 'url'
  > {
  /** Idiomas a los que está traducido, además del suyo. */
  translations: string[];
  counts: Record<BookCollection, number>;
  /** Viene con Vtt-4all: no se puede borrar ni reemplazar. */
  builtIn: boolean;
  /** Quién lo importó. */
  ownerId: string | null;
  ownerName: string | null;
  updatedAt: string | null;
}
