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
  tokenHpSchema,
  type SceneDetail,
} from '@vtt4all/shared';
import { gameCompendium, requireGm, requireMember, requireUser, rooms, type AppContext } from '../context.js';
import { badRequest, conflict, forbidden, notFound, parse } from '../lib/errors.js';
import { newId } from '../lib/ids.js';
import { readImageInfo } from '../lib/image-size.js';
import type { StoredGame, StoredScene } from '../store.js';
import { broadcastCharacterTokens, broadcastToken, ensurePlayerTokens, tokenForViewer } from '../tokens.js';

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
    const tokens = store
      .listTokens(scene.id)
      .map((token) => {
        // Tokens del bestiario creados antes de que existieran los PV: los toman del compendio.
        if (!token.hp && token.creatureKey) {
          const hitPoints = gameCompendium(ctx, scene.gameId).creature(token.creatureKey)?.hitPoints;
          if (hitPoints) return store.setTokenHp(token.id, hitPoints, hitPoints);
        }
        return token;
      })
      .filter((token) => isGm || !token.hidden)
      .map((token) => tokenForViewer(token, { isGm, userId: user.id }));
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
    const creature = creatureKey ? gameCompendium(ctx, scene.gameId).creature(creatureKey) : undefined;
    if (creatureKey && !creature) throw badRequest('Criatura no encontrada en el compendio');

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
      // Cada criatura del bestiario lleva su propia vida.
      hpMax: creature?.hitPoints ?? null,
    });
    broadcastToken(ctx, game.id, 'token:created', token);
    return reply.code(201).send(token);
  });

  app.patch<IdParams>('/api/tokens/:id', async (request) => {
    const user = requireUser(request);
    const token = store.findToken(request.params.id);
    if (!token) throw notFound('Token no encontrado');
    const game = requireGm(store, token.gameId, user.id);
    const changes = parse(updateTokenSchema, request.body);
    const updated = store.updateToken(token.id, changes);

    if (updated.hidden && !token.hidden) {
      io.to(rooms.gm(game.id)).emit('token:updated', updated);
      io.to(rooms.game(game.id)).except(rooms.gm(game.id)).emit('token:deleted', { tokenId: token.id, sceneId: token.sceneId });
    } else {
      broadcastToken(ctx, game.id, !updated.hidden && token.hidden ? 'token:created' : 'token:updated', updated);
    }
    return updated;
  });

  /**
   * Puntos de golpe. El GM ajusta cualquier token; el dueño de un personaje, el suyo.
   * En los tokens de personajes se cambian los PV de la hoja.
   */
  app.patch<IdParams>('/api/tokens/:id/hp', async (request) => {
    const user = requireUser(request);
    const token = store.findToken(request.params.id);
    if (!token) throw notFound('Token no encontrado');
    const { isGm } = requireMember(store, token.gameId, user.id);
    const input = parse(tokenHpSchema, request.body);

    if (token.characterId) {
      if (!isGm && token.ownerId !== user.id) throw forbidden();
      const character = store.findCharacter(token.characterId);
      if (!character) throw notFound('Personaje no encontrado');
      const current = input.current ?? character.sheet.currentHp + (input.delta ?? 0);
      store.updateCharacter(character.id, { ...character.data, currentHp: Math.max(0, Math.min(current, character.sheet.maxHp)) });
      broadcastCharacterTokens(ctx, character.id);
    } else {
      if (!isGm) throw forbidden('Solo el GM puede cambiar los PV de este token');
      const max = input.max ?? token.hp?.max;
      if (!max) throw badRequest('Primero define los PV máximos');
      const base = token.hp?.current ?? max;
      const current = input.current ?? (token.hp ? base + (input.delta ?? 0) : max);
      const updated = store.setTokenHp(token.id, Math.max(0, Math.min(current, max)), max);
      broadcastToken(ctx, token.gameId, 'token:updated', updated);
    }
    const { gameId: _gameId, ...result } = store.findToken(token.id)!;
    return tokenForViewer(result, { isGm, userId: user.id });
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
