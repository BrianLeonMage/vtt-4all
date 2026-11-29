import { redactTokenHp, type Token } from '@vtt4all/shared';
import { rooms, type AppContext } from './context.js';

/**
 * Tokens automáticos de los jugadores.
 *
 * Cada miembro con personaje asignado (jugadores, y el GM si también juega)
 * tiene un token en la escena activa. Solo lo pueden mover su dueño y el GM
 * (eso lo valida realtime.ts con `ownerId`).
 */

const DEFAULT_WIDTH = 1600;
const DEFAULT_HEIGHT = 1200;

/** Crea los tokens que falten para los jugadores en la escena indicada (o la activa). */
export function ensurePlayerTokens(ctx: AppContext, gameId: string, sceneId?: string | null): void {
  const { store } = ctx;
  const game = store.findGame(gameId);
  const targetId = sceneId ?? game?.activeSceneId;
  const scene = targetId ? store.findScene(targetId) : undefined;
  if (!game || !scene || scene.gameId !== gameId) return;

  const existing = new Set(store.listTokens(scene.id).map((token) => token.characterId));
  const missing = store
    .listMembers(gameId)
    .filter((member) => member.characterId && !existing.has(member.characterId));
  if (missing.length === 0) return;

  // En fila, centrados en la escena, separados un poco más que un token.
  const centerX = (scene.width ?? DEFAULT_WIDTH) / 2;
  const centerY = (scene.height ?? DEFAULT_HEIGHT) / 2;
  const spacing = scene.pxPer5ft * 1.25;

  missing.forEach((member, index) => {
    const token = store.createToken({
      sceneId: scene.id,
      characterId: member.characterId,
      ownerId: member.userId,
      label: member.characterName ?? member.displayName,
      image: null,
      x: centerX + (index - (missing.length - 1) / 2) * spacing,
      y: centerY,
      size: 1,
      hidden: false,
      creatureKey: null,
      disposition: 'ally',
    });
    broadcastToken(ctx, gameId, 'token:created', token);
  });
}

/**
 * Envía un token creado o actualizado a cada quien según lo que puede ver:
 * - el GM, todo;
 * - el dueño, su token completo;
 * - el resto de jugadores, sin los números de PV si no es aliado, y nada si está oculto.
 */
export function broadcastToken({ io }: AppContext, gameId: string, event: 'token:created' | 'token:updated', token: Token): void {
  io.to(rooms.gm(gameId)).emit(event, token);
  if (token.hidden) return;
  let players = io.to(rooms.game(gameId)).except(rooms.gm(gameId));
  if (token.ownerId) {
    io.to(rooms.member(gameId, token.ownerId)).except(rooms.gm(gameId)).emit(event, token);
    players = players.except(rooms.member(gameId, token.ownerId));
  }
  players.emit(event, redactTokenHp(token));
}

/** Avisa a todas las partidas donde aparece un personaje que cambiaron sus PV. */
export function broadcastCharacterTokens(ctx: AppContext, characterId: string): void {
  for (const { gameId, ...token } of ctx.store.listCharacterTokens(characterId)) {
    broadcastToken(ctx, gameId, 'token:updated', token);
  }
}

/** Lo que un miembro puede ver de un token. */
export function tokenForViewer(token: Token, viewer: { isGm: boolean; userId: string }): Token {
  return viewer.isGm || token.ownerId === viewer.userId ? token : redactTokenHp(token);
}

/** Quita de todas las escenas los tokens de un personaje o de un jugador. */
export function removeTokens(
  { io }: AppContext,
  gameId: string,
  removed: { tokenId: string; sceneId: string }[],
): void {
  for (const payload of removed) io.to(rooms.game(gameId)).emit('token:deleted', payload);
}
