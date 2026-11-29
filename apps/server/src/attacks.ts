import {
  doubleDice,
  roll,
  spellAttackBonus,
  spellDamageAt,
  adjustDamage,
  type AttackOption,
  type AttackResult,
  type CharacterDetail,
  type ChatMessage,
  type RollResult,
} from '@vtt4all/shared';
import type { AppContext } from './context.js';
import { HttpError } from './lib/errors.js';
import { newId } from './lib/ids.js';
import { broadcastCharacterTokens, broadcastToken } from './tokens.js';

/**
 * Ataques con conjuros.
 *
 * 1. El atacante elige un objetivo (token) y un conjuro con tirada de ataque.
 * 2. El servidor tira 1d20 + bonificador y lo compara con la CA del objetivo.
 * 3. Si impacta (o no se conoce la CA), puede tirar el daño; con 20 natural, crítico.
 *
 * Todo se tira y se compara aquí, así que nadie puede alterar el resultado ni ver la CA.
 */

interface PendingAttack {
  userId: string;
  gameId: string;
  characterId: string;
  spellId: string;
  slotLevel: number | null;
  targetTokenId: string;
  attacker: string;
  target: string;
  spell: string;
  hit: boolean | null;
  crit: boolean;
  expiresAt: number;
}

const PENDING_TTL_MS = 10 * 60 * 1000;
const pending = new Map<string, PendingAttack>();

function prune(now = Date.now()): void {
  for (const [id, attack] of pending) if (attack.expiresAt < now) pending.delete(id);
}

/** Personaje con el que juega el usuario en la partida. */
function playerCharacter({ store }: AppContext, gameId: string, userId: string): CharacterDetail {
  const member = store.listMembers(gameId).find((candidate) => candidate.userId === userId);
  const character = member?.characterId ? store.findCharacter(member.characterId) : undefined;
  if (!character) throw new HttpError(400, 'Necesitas un personaje en esta partida para atacar');
  return character;
}

/** Conjuros de la hoja que hacen tirada de ataque (los agregados desde el compendio). */
export function attackOptions(ctx: AppContext, gameId: string, userId: string): AttackOption[] {
  const character = playerCharacter(ctx, gameId, userId);
  const attackBonus = spellAttackBonus(character.sheet);
  return character.data.spells.flatMap((entry) => {
    const spell = entry.ref ? ctx.compendium.spell(entry.ref) : undefined;
    if (!spell?.attack) return [];
    const slotLevels = spell.level === 0 ? [] : Array.from({ length: 10 - spell.level }, (_, index) => spell.level + index);
    return [
      {
        spellId: entry.id,
        name: entry.name,
        level: spell.level,
        slotLevels,
        attackBonus,
        damage: spellDamageAt(spell, null, character.sheet.level),
        damageType: spell.damageTypes[0] ?? null,
        healing: false,
      },
    ];
  });
}

/** CA del objetivo, si se conoce: personaje (su hoja) o criatura del compendio. */
function targetArmorClass({ store, compendium }: AppContext, token: { characterId: string | null; creatureKey: string | null }): number | null {
  if (token.characterId) return store.findCharacter(token.characterId)?.sheet.armorClass ?? null;
  if (token.creatureKey) return compendium.creature(token.creatureKey)?.armorClass ?? null;
  return null;
}

export function rollAttack(
  ctx: AppContext,
  input: { gameId: string; userId: string; isGm: boolean; activeSceneId: string | null; targetTokenId: string; spellId: string; slotLevel?: number },
): { result: AttackResult; message: ChatMessage } {
  prune();
  const character = playerCharacter(ctx, input.gameId, input.userId);
  const token = ctx.store.findToken(input.targetTokenId);
  if (!token || token.gameId !== input.gameId || (!input.isGm && (token.hidden || token.sceneId !== input.activeSceneId))) {
    throw new HttpError(404, 'Objetivo no encontrado');
  }
  if (token.characterId === character.id) throw new HttpError(400, 'No puedes atacarte a ti mismo');

  const entry = character.data.spells.find((spell) => spell.id === input.spellId);
  const spell = entry?.ref ? ctx.compendium.spell(entry.ref) : undefined;
  if (!entry || !spell?.attack) throw new HttpError(400, 'Ese conjuro no hace tirada de ataque');
  if (input.slotLevel !== undefined && (spell.level === 0 || input.slotLevel < spell.level)) {
    throw new HttpError(400, 'Nivel de espacio de conjuro no válido');
  }

  const bonus = spellAttackBonus(character.sheet);
  const attackRoll = roll(`1d20${bonus >= 0 ? '+' : ''}${bonus}`);
  const natural = attackRoll.dice[0]?.rolls[0] ?? 0;
  const armorClass = targetArmorClass(ctx, token);
  const crit = natural === 20;
  // 20 natural siempre impacta y 1 natural siempre falla.
  const hit = natural === 20 ? true : natural === 1 ? false : armorClass === null ? null : attackRoll.total >= armorClass;

  const attackId = newId();
  pending.set(attackId, {
    userId: input.userId,
    gameId: input.gameId,
    characterId: character.id,
    spellId: entry.id,
    slotLevel: spell.level === 0 ? null : (input.slotLevel ?? spell.level),
    targetTokenId: token.id,
    attacker: character.name,
    target: token.label,
    spell: entry.name,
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
    meta: { type: 'attack', attackId, attacker: character.name, target: token.label, spell: entry.name, natural, hit, crit },
  });
  return { result: { attackId, roll: attackRoll, natural, hit, crit }, message };
}

export function rollDamage(
  ctx: AppContext,
  input: { gameId: string; userId: string; attackId: string },
): { roll: RollResult; message: ChatMessage; applied: { amount: number; adjustment: ReturnType<typeof adjustDamage>['adjustment']; defeated: boolean } | null } {
  prune();
  const attack = pending.get(input.attackId);
  if (!attack || attack.userId !== input.userId || attack.gameId !== input.gameId) {
    throw new HttpError(404, 'Ese ataque ya no está disponible');
  }
  if (attack.hit === false) throw new HttpError(400, 'El ataque falló: no hay daño que tirar');
  pending.delete(input.attackId);

  const character = ctx.store.findCharacter(attack.characterId);
  const entry = character?.data.spells.find((spell) => spell.id === attack.spellId);
  const spell = entry?.ref ? ctx.compendium.spell(entry.ref) : undefined;
  const formula = spell && character ? spellDamageAt(spell, attack.slotLevel, character.sheet.level) : null;
  if (!spell || !formula) throw new HttpError(400, 'Este conjuro no tiene dados de daño');

  const damageRoll = roll(attack.crit ? doubleDice(formula) : formula);
  const damageType = spell.damageTypes[0] ?? null;
  const applied = applyDamage(ctx, attack.gameId, attack.targetTokenId, damageRoll.total, damageType);

  const message = ctx.store.addMessage({
    gameId: attack.gameId,
    userId: attack.userId,
    kind: 'roll',
    body: '',
    roll: damageRoll,
    whisperTo: null,
    meta: {
      type: 'damage',
      attackId: input.attackId,
      attacker: attack.attacker,
      target: attack.target,
      spell: attack.spell,
      damageType,
      crit: attack.crit,
      healing: false,
      applied: applied?.amount ?? null,
      adjustment: applied?.adjustment ?? null,
      targetDefeated: applied?.defeated ?? false,
    },
  });
  return { roll: damageRoll, message, applied };
}

/**
 * Resta el daño de los PV del objetivo y avisa a la partida.
 * Personajes: PV de su hoja. Criaturas y tokens a mano: PV del token, con las
 * resistencias, inmunidades y vulnerabilidades de la criatura del compendio.
 * Devuelve null si el objetivo ya no existe o no tiene PV.
 */
export function applyDamage(
  ctx: AppContext,
  gameId: string,
  tokenId: string,
  total: number,
  damageType: string | null,
): { amount: number; adjustment: ReturnType<typeof adjustDamage>['adjustment']; defeated: boolean } | null {
  const token = ctx.store.findToken(tokenId);
  if (!token || token.gameId !== gameId || !token.hp) return null;

  // Las defensas se leen en inglés: los tipos de daño del compendio están en inglés.
  const creature = token.creatureKey ? ctx.compendium.creature(token.creatureKey, 'en') : undefined;
  const { amount, adjustment } = adjustDamage(total, damageType, creature ?? null);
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
