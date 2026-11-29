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
export function ensurePlayerTokens({ store, io }: AppContext, gameId: string, sceneId?: string | null): void {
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
    io.to(rooms.game(gameId)).emit('token:created', token);
  });
}

/** Quita de todas las escenas los tokens de un personaje o de un jugador. */
export function removeTokens(
  { io }: AppContext,
  gameId: string,
  removed: { tokenId: string; sceneId: string }[],
): void {
  for (const payload of removed) io.to(rooms.game(gameId)).emit('token:deleted', payload);
}
