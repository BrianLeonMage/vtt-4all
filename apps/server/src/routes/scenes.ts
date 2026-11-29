import { unlink, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  LIMITS,
  TOKEN_DISPOSITIONS,
  createSceneSchema,
  createTokenSchema,
  updateSceneSchema,
  type SceneDetail,
  type Token,
} from '@vtt4all/shared';
import { requireGm, requireMember, requireUser, rooms, type AppContext } from '../context.js';
import { badRequest, conflict, forbidden, notFound, parse } from '../lib/errors.js';
import { newId } from '../lib/ids.js';
import { readImageInfo } from '../lib/image-size.js';
import type { StoredGame, StoredScene } from '../store.js';
import { ensurePlayerTokens } from '../tokens.js';

type IdParams = { Params: { id: string } };

const MAX_IMAGE_SIDE = 8192;

const updateTokenSchema = z.object({
  label: z.string().trim().min(1).max(40).optional(),
  size: z.number().min(0.25).max(10).optional(),
  hidden: z.boolean().optional(),
  disposition: z.enum(TOKEN_DISPOSITIONS).optional(),
});

export function registerSceneRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { store, io, config } = ctx;
  const publicScene = ({ gameId: _gameId, ...scene }: StoredScene) => scene;

  function loadScene(sceneId: string, userId: string): { scene: StoredScene; game: StoredGame; isGm: boolean } {
    const scene = store.findScene(sceneId);
    if (!scene) throw notFound('Escena no encontrada');
    const { game, isGm } = requireMember(store, scene.gameId, userId);
    // Los jugadores solo pueden ver la escena activa.
    if (!isGm && game.activeSceneId !== scene.id) throw notFound('Escena no encontrada');
    return { scene, game, isGm };
  }

  /** Los tokens ocultos solo los recibe el GM. */
  function emitTokenCreated(game: StoredGame, token: Token): void {
    if (token.hidden) io.to(rooms.gm(game.id)).emit('token:created', token);
    else io.to(rooms.game(game.id)).emit('token:created', token);
  }

  // ---------- Escenas ----------

  app.post<IdParams>('/api/games/:id/scenes', async (request, reply) => {
    const user = requireUser(request);
    const game = requireGm(store, request.params.id, user.id);
    const { name } = parse(createSceneSchema, request.body);
    if (store.countScenes(game.id) >= LIMITS.scenesPerGame) {
      throw conflict(`Una partida puede tener hasta ${LIMITS.scenesPerGame} escenas`);
    }
    const scene = store.createScene(game.id, name);
    if (!game.activeSceneId) {
      store.setActiveScene(game.id, scene.id);
      ensurePlayerTokens(ctx, game.id, scene.id);
      io.to(rooms.game(game.id)).emit('scene:activated', { sceneId: scene.id });
    }
    return reply.code(201).send(publicScene(scene));
  });

  app.get<IdParams>('/api/scenes/:id', async (request): Promise<SceneDetail> => {
    const user = requireUser(request);
    const { scene, isGm } = loadScene(request.params.id, user.id);
    const tokens = store.listTokens(scene.id).filter((token) => isGm || !token.hidden);
    return { ...publicScene(scene), tokens };
  });

  app.patch<IdParams>('/api/scenes/:id', async (request) => {
    const user = requireUser(request);
    const { scene, isGm } = loadScene(request.params.id, user.id);
    if (!isGm) throw forbidden();
    const updated = publicScene(store.updateScene(scene.id, parse(updateSceneSchema, request.body)));
    io.to(rooms.game(scene.gameId)).emit('scene:updated', updated);
    return updated;
  });

  app.post<IdParams>('/api/scenes/:id/activate', async (request) => {
    const user = requireUser(request);
    const { scene, isGm } = loadScene(request.params.id, user.id);
    if (!isGm) throw forbidden();
    store.setActiveScene(scene.gameId, scene.id);
    ensurePlayerTokens(ctx, scene.gameId, scene.id);
    io.to(rooms.game(scene.gameId)).emit('scene:activated', { sceneId: scene.id });
    return { ok: true };
  });

  app.post<IdParams>('/api/scenes/:id/background', async (request) => {
    const user = requireUser(request);
    const { scene, isGm } = loadScene(request.params.id, user.id);
    if (!isGm) throw forbidden();

    const file = await request.file();
    if (!file) throw badRequest('Falta la imagen');
    const buffer = await file.toBuffer();
    const info = readImageInfo(buffer);
    if (!info) throw badRequest('La imagen debe ser PNG, JPEG o WebP');
    if (info.width > MAX_IMAGE_SIDE || info.height > MAX_IMAGE_SIDE) {
      throw badRequest(`La imagen puede medir hasta ${MAX_IMAGE_SIDE} px por lado`);
    }

    const fileName = `${newId()}.${info.type === 'jpeg' ? 'jpg' : info.type}`;
    await writeFile(join(config.uploadsDir, fileName), buffer);
    if (scene.background) {
      await unlink(join(config.uploadsDir, basename(scene.background))).catch(() => undefined);
    }

    const updated = publicScene(store.setSceneBackground(scene.id, `/uploads/${fileName}`, info.width, info.height));
    io.to(rooms.game(scene.gameId)).emit('scene:updated', updated);
    return updated;
  });

  app.delete<IdParams>('/api/scenes/:id', async (request, reply) => {
    const user = requireUser(request);
    const { scene, game, isGm } = loadScene(request.params.id, user.id);
    if (!isGm) throw forbidden();
    store.deleteScene(scene.id);
    if (scene.background) await unlink(join(config.uploadsDir, basename(scene.background))).catch(() => undefined);
    if (game.activeSceneId === scene.id) io.to(rooms.game(game.id)).emit('scene:activated', { sceneId: null });
    return reply.code(204).send();
  });

  // ---------- Tokens ----------

  app.post<IdParams>('/api/scenes/:id/tokens', async (request, reply) => {
    const user = requireUser(request);
    const { scene, game, isGm } = loadScene(request.params.id, user.id);
    const input = parse(createTokenSchema, request.body);

    let label = input.label;
    let ownerId: string | null = null;
    const characterId = input.characterId ?? null;

    if (characterId) {
      const character = store.findCharacter(characterId);
      if (!character) throw badRequest('Personaje no encontrado');
      const ownsIt = character.ownerId === user.id;
      if (!ownsIt && !(isGm && store.isCharacterInGameOf(characterId, user.id))) throw forbidden();
      if (store.listTokens(scene.id).some((token) => token.characterId === characterId)) {
        throw conflict('Ese personaje ya tiene un token en esta escena');
      }
      label = character.name;
      ownerId = character.ownerId;
    } else if (!isGm) {
      throw forbidden('Solo el GM puede crear tokens sin personaje');
    }

    const creatureKey = isGm && !characterId ? input.creatureKey ?? null : null;
    if (creatureKey && !ctx.compendium.creature(creatureKey)) throw badRequest('Criatura no encontrada en el compendio');

    const token = store.createToken({
      sceneId: scene.id,
      characterId,
      ownerId,
      label,
      image: null,
      x: input.x,
      y: input.y,
      size: input.size,
      hidden: isGm ? input.hidden : false,
      creatureKey,
      // Por defecto: personajes aliados, criaturas del bestiario enemigas, el resto neutral.
      disposition: (isGm ? input.disposition : undefined) ?? (characterId ? 'ally' : creatureKey ? 'enemy' : 'neutral'),
    });
    emitTokenCreated(game, token);
    return reply.code(201).send(token);
  });

  app.patch<IdParams>('/api/tokens/:id', async (request) => {
    const user = requireUser(request);
    const token = store.findToken(request.params.id);
    if (!token) throw notFound('Token no encontrado');
    const game = requireGm(store, token.gameId, user.id);
    const changes = parse(updateTokenSchema, request.body);
    const updated = store.updateToken(token.id, changes);

    io.to(rooms.gm(game.id)).emit('token:updated', updated);
    const players = io.to(rooms.game(game.id)).except(rooms.gm(game.id));
    if (updated.hidden && !token.hidden) players.emit('token:deleted', { tokenId: token.id, sceneId: token.sceneId });
    else if (!updated.hidden && token.hidden) players.emit('token:created', updated);
    else if (!updated.hidden) players.emit('token:updated', updated);
    return updated;
  });

  app.delete<IdParams>('/api/tokens/:id', async (request, reply) => {
    const user = requireUser(request);
    const token = store.findToken(request.params.id);
    if (!token) throw notFound('Token no encontrado');
    // Solo el GM quita tokens del mapa.
    requireGm(store, token.gameId, user.id);
    store.deleteToken(token.id);
    io.to(rooms.game(token.gameId)).emit('token:deleted', { tokenId: token.id, sceneId: token.sceneId });
    return reply.code(204).send();
  });
}
