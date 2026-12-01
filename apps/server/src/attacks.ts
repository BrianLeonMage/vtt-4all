import {
  adjustDamage,
  doubleDice,
  roll,
  spellAccess,
  spellAttackBonus,
  spellDamageAt,
  weaponAttack,
  type AttackOption,
  type AttackResult,
  type CharacterDetail,
  type ChatMessage,
  type DamageAdjustment,
  type RollResult,
} from '@vtt4all/shared';
import type { CompendiumLocale } from './compendium.js';
import { compendiumOf, gameCompendium, type AppContext } from './context.js';
import { HttpError } from './lib/errors.js';
import { newId } from './lib/ids.js';
import { broadcastCharacterTokens, broadcastToken } from './tokens.js';

/**
 * Ataques.
 *
 * 1. El atacante elige un objetivo (token) y una opción de ataque: un conjuro con tirada de
 *    ataque de su hoja o, si es el GM atacando con una criatura, una acción de ataque.
 * 2. El servidor tira 1d20 + bonificador y lo compara con la CA del objetivo.
 * 3. Si impacta (o no se conoce la CA), se tira el daño y se resta de los PV del objetivo,
 *    con crítico (dados dobles) en 20 natural y las defensas de las criaturas.
 *
 * Todo se tira y se compara aquí, así que nadie puede alterar el resultado ni ver la CA.
 */

interface DamagePart {
  formula: string;
  type: string | null;
}

/** Una opción de ataque con lo necesario para tirar. */
interface ResolvedOption extends AttackOption {
  damageAt: (slotLevel: number | null) => DamagePart[];
}

interface Attacker {
  name: string;
  /** Personaje del atacante, para que no se ataque a sí mismo. */
  characterId: string | null;
  tokenId: string | null;
  options: ResolvedOption[];
}

interface PendingAttack {
  userId: string;
  gameId: string;
  targetTokenId: string;
  attacker: string;
  target: string;
  label: string;
  damage: DamagePart[];
  hit: boolean | null;
  crit: boolean;
  expiresAt: number;
}

export interface AppliedDamage {
  amount: number;
  adjustment: DamageAdjustment;
  defeated: boolean;
}

export interface AttackerInput {
  gameId: string;
  userId: string;
  isGm: boolean;
  attackerTokenId?: string;
}

const PENDING_TTL_MS = 10 * 60 * 1000;
const pending = new Map<string, PendingAttack>();

function prune(now = Date.now()): void {
  for (const [id, attack] of pending) if (attack.expiresAt < now) pending.delete(id);
}

/** Conjuros de la hoja con tirada de ataque (los agregados desde el compendio). */
function spellOptions(ctx: AppContext, character: CharacterDetail): ResolvedOption[] {
  const compendium = compendiumOf(ctx, character.data.rules);
  const attackBonus = spellAttackBonus(character.sheet);
  // Espacios de conjuro: hasta el nivel más alto que el personaje puede lanzar.
  const maxSlot = Math.max(0, ...spellAccess(character.data, ctx.store.library.rules(character.data.rules, 'en')).map((list) => list.maxLevel));
  return character.data.spells.flatMap((entry): ResolvedOption[] => {
    const spell = entry.ref ? compendium.spell(entry.ref) : undefined;
    if (!spell?.attack) return [];
    const type = spell.damageTypes[0] ?? null;
    const topSlot = Math.max(spell.level, maxSlot);
    const slotLevels = spell.level === 0 ? [] : Array.from({ length: topSlot - spell.level + 1 }, (_, index) => spell.level + index);
    return [
      {
        optionId: entry.id,
        kind: 'spell',
        name: entry.name,
        level: spell.level,
        slotLevels,
        attackBonus,
        damage: spellDamageAt(spell, null, character.sheet.level),
        damageType: type,
        healing: false,
        damageAt: (slotLevel) => {
          if (slotLevel !== null && (spell.level === 0 || slotLevel < spell.level || slotLevel > topSlot)) {
            throw new HttpError(400, 'Nivel de espacio de conjuro no válido');
          }
          const formula = spellDamageAt(spell, spell.level === 0 ? null : (slotLevel ?? spell.level), character.sheet.level);
          return formula ? [{ formula, type }] : [];
        },
      },
    ];
  });
}

/** Armas equipadas del inventario (con datos del compendio). */
function weaponOptions(character: CharacterDetail): ResolvedOption[] {
  return character.data.inventory.flatMap((item): ResolvedOption[] => {
    if (!item.equipped) return [];
    const attack = weaponAttack(character.data, character.sheet, item);
    if (!attack) return [];
    return [
      {
        optionId: `item:${item.id}`,
        kind: 'weapon',
        name: item.name,
        level: null,
        slotLevels: [],
        attackBonus: attack.attackBonus,
        damage: attack.damage,
        damageType: attack.damageType,
        healing: false,
        damageAt: () => [{ formula: attack.damage, type: attack.damageType }],
      },
    ];
  });
}

/** Armas equipadas y conjuros de ataque de un personaje. */
function characterOptions(ctx: AppContext, character: CharacterDetail): ResolvedOption[] {
  return [...weaponOptions(character), ...spellOptions(ctx, character)];
}

/** Acciones de ataque de una criatura del compendio. */
function creatureOptions(ctx: AppContext, gameId: string, creatureKey: string, locale: CompendiumLocale): ResolvedOption[] {
  const creature = gameCompendium(ctx, gameId).creature(creatureKey, locale);
  if (!creature) return [];
  return creature.actions.flatMap((action, index): ResolvedOption[] => {
    const attack = action.attack;
    if (!attack) return [];
    const parts: DamagePart[] = [];
    if (attack.damage) parts.push({ formula: attack.damage, type: attack.damageType });
    if (attack.extraDamage) parts.push({ formula: attack.extraDamage, type: attack.extraDamageType });
    return [
      {
        optionId: `action:${index}`,
        kind: 'action',
        name: action.name,
        level: null,
        slotLevels: [],
        attackBonus: attack.toHit,
        damage: parts.map((part) => part.formula).join(' + ') || null,
        damageType: attack.damageType,
        healing: false,
        damageAt: () => parts,
      },
    ];
  });
}

/**
 * Quién ataca. Un jugador, con su personaje en la partida. El GM puede elegir cualquier token:
 * una criatura del bestiario (sus acciones) o un personaje (sus conjuros).
 */
function resolveAttacker(ctx: AppContext, input: AttackerInput, locale: CompendiumLocale = 'en'): Attacker {
  if (input.attackerTokenId) {
    if (!input.isGm) throw new HttpError(403, 'Solo el GM puede atacar con otros tokens');
    const token = ctx.store.findToken(input.attackerTokenId);
    if (!token || token.gameId !== input.gameId) throw new HttpError(404, 'Atacante no encontrado');
    if (token.characterId) {
      const character = ctx.store.findCharacter(token.characterId);
      if (!character) throw new HttpError(404, 'Personaje no encontrado');
      return { name: token.label, characterId: character.id, tokenId: token.id, options: characterOptions(ctx, character) };
    }
    const options = token.creatureKey ? creatureOptions(ctx, input.gameId, token.creatureKey, locale) : [];
    return { name: token.label, characterId: null, tokenId: token.id, options };
  }

  const member = ctx.store.listMembers(input.gameId).find((candidate) => candidate.userId === input.userId);
  const character = member?.characterId ? ctx.store.findCharacter(member.characterId) : undefined;
  if (!character) throw new HttpError(400, 'Necesitas un personaje en esta partida para atacar');
  return { name: character.name, characterId: character.id, tokenId: null, options: characterOptions(ctx, character) };
}

/** Opciones de ataque para la ventana de ataque. */
export function attackOptions(ctx: AppContext, input: AttackerInput, locale: CompendiumLocale = 'en'): AttackOption[] {
  return resolveAttacker(ctx, input, locale).options.map(({ damageAt: _damageAt, ...option }) => option);
}

/** CA del objetivo, si se conoce: personaje (su hoja) o criatura del compendio. */
function targetArmorClass(ctx: AppContext, gameId: string, token: { characterId: string | null; creatureKey: string | null }): number | null {
  if (token.characterId) return ctx.store.findCharacter(token.characterId)?.sheet.armorClass ?? null;
  if (token.creatureKey) return gameCompendium(ctx, gameId).creature(token.creatureKey)?.armorClass ?? null;
  return null;
}

export function rollAttack(
  ctx: AppContext,
  input: AttackerInput & {
    activeSceneId: string | null;
    targetTokenId: string;
    optionId: string;
    slotLevel?: number;
    locale?: CompendiumLocale;
  },
): { result: AttackResult; message: ChatMessage } {
  prune();
  const attacker = resolveAttacker(ctx, input, input.locale);
  const token = ctx.store.findToken(input.targetTokenId);
  if (!token || token.gameId !== input.gameId || (!input.isGm && (token.hidden || token.sceneId !== input.activeSceneId))) {
    throw new HttpError(404, 'Objetivo no encontrado');
  }
  if (token.id === attacker.tokenId || (attacker.characterId && token.characterId === attacker.characterId)) {
    throw new HttpError(400, 'No puedes atacarte a ti mismo');
  }

  const option = attacker.options.find((candidate) => candidate.optionId === input.optionId);
  if (!option) throw new HttpError(400, 'Esa opción no hace tirada de ataque');
  const damage = option.damageAt(input.slotLevel ?? null);

  const bonus = option.attackBonus;
  const attackRoll = roll(`1d20${bonus >= 0 ? '+' : ''}${bonus}`);
  const natural = attackRoll.dice[0]?.rolls[0] ?? 0;
  const armorClass = targetArmorClass(ctx, input.gameId, token);
  const crit = natural === 20;
  // 20 natural siempre impacta y 1 natural siempre falla.
  const hit = natural === 20 ? true : natural === 1 ? false : armorClass === null ? null : attackRoll.total >= armorClass;

  const attackId = newId();
  pending.set(attackId, {
    userId: input.userId,
    gameId: input.gameId,
    targetTokenId: token.id,
    attacker: attacker.name,
    target: token.label,
    label: option.name,
    damage,
    hit,
    crit,
    expiresAt: Date.now() + PENDING_TTL_MS,
  });

  const message = ctx.store.addMessage({
    gameId: input.gameId,
    userId: input.userId,
    kind: 'roll',
    body: '',
    roll: attackRoll,
    whisperTo: null,
    meta: { type: 'attack', attackId, attacker: attacker.name, target: token.label, spell: option.name, natural, hit, crit },
  });
  return { result: { attackId, roll: attackRoll, natural, hit, crit }, message };
}

/** Tira cada parte del daño y las junta en un solo resultado para mostrar. */
function rollParts(parts: DamagePart[], crit: boolean): { combined: RollResult; perPart: { total: number; type: string | null }[] } {
  const rolls = parts.map((part) => ({ result: roll(crit ? doubleDice(part.formula) : part.formula), type: part.type }));
  return {
    combined: {
      expression: rolls.map(({ result }) => result.expression).join('+'),
      total: rolls.reduce((sum, { result }) => sum + result.total, 0),
      dice: rolls.flatMap(({ result }) => result.dice),
      modifier: rolls.reduce((sum, { result }) => sum + result.modifier, 0),
    },
    perPart: rolls.map(({ result, type }) => ({ total: result.total, type })),
  };
}

export function rollDamage(
  ctx: AppContext,
  input: { gameId: string; userId: string; attackId: string },
): { roll: RollResult; message: ChatMessage; applied: AppliedDamage | null } {
  prune();
  const attack = pending.get(input.attackId);
  if (!attack || attack.userId !== input.userId || attack.gameId !== input.gameId) {
    throw new HttpError(404, 'Ese ataque ya no está disponible');
  }
  if (attack.hit === false) throw new HttpError(400, 'El ataque falló: no hay daño que tirar');
  if (attack.damage.length === 0) throw new HttpError(400, 'Este ataque no tiene dados de daño');
  pending.delete(input.attackId);

  const { combined, perPart } = rollParts(attack.damage, attack.crit);
  const applied = applyDamage(ctx, attack.gameId, attack.targetTokenId, perPart);

  const message = ctx.store.addMessage({
    gameId: attack.gameId,
    userId: attack.userId,
    kind: 'roll',
    body: '',
    roll: combined,
    whisperTo: null,
    meta: {
      type: 'damage',
      attackId: input.attackId,
      attacker: attack.attacker,
      target: attack.target,
      spell: attack.label,
      damageType: attack.damage[0]?.type ?? null,
      crit: attack.crit,
      healing: false,
      applied: applied?.amount ?? null,
      adjustment: applied?.adjustment ?? null,
      targetDefeated: applied?.defeated ?? false,
    },
  });
  return { roll: combined, message, applied };
}

/**
 * Resta el daño de los PV del objetivo y avisa a la partida.
 * Personajes: PV de su hoja. Criaturas y tokens a mano: PV del token, con las
 * resistencias, inmunidades y vulnerabilidades de la criatura del compendio, por tipo de daño.
 * Devuelve null si el objetivo ya no existe o no tiene PV.
 */
export function applyDamage(
  ctx: AppContext,
  gameId: string,
  tokenId: string,
  parts: { total: number; type: string | null }[],
): AppliedDamage | null {
  const token = ctx.store.findToken(tokenId);
  if (!token || token.gameId !== gameId || !token.hp) return null;

  // Las defensas se leen en inglés: los tipos de daño del compendio están en inglés.
  const creature = token.creatureKey ? gameCompendium(ctx, gameId).creature(token.creatureKey, 'en') : undefined;
  let amount = 0;
  let adjustment: DamageAdjustment = null;
  for (const part of parts) {
    const adjusted = adjustDamage(part.total, part.type, creature ?? null);
    amount += adjusted.amount;
    adjustment ??= adjusted.adjustment;
  }
  const current = Math.max(0, token.hp.current - amount);

  if (token.characterId) {
    const character = ctx.store.findCharacter(token.characterId);
    if (!character) return null;
    ctx.store.updateCharacter(character.id, { ...character.data, currentHp: current });
    broadcastCharacterTokens(ctx, character.id);
  } else {
    const updated = ctx.store.setTokenHp(token.id, current, token.hp.max);
    broadcastToken(ctx, gameId, 'token:updated', updated);
  }
  return { amount, adjustment, defeated: current === 0 };
}
