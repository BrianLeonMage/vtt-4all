import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  LIMITS,
  createGameSchema,
  joinGameSchema,
  rulesInclude,
  updateGameRulesSchema,
  type RulesSelection,
  setMemberCharacterSchema,
  type GameDetail,
} from '@vtt4all/shared';
import { requireGm, requireMember, requireUser, rooms, type AppContext } from '../context.js';
import { badRequest, conflict, forbidden, notFound, parse } from '../lib/errors.js';
import { ensurePlayerTokens, removeTokens } from '../tokens.js';
import { attackOptions } from '../attacks.js';

type GameParams = { Params: { id: string } };
type MemberParams = { Params: { id: string; userId: string } };

export function registerGameRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { store, io } = ctx;
  /** El personaje es del usuario y sus libros están en las reglas de la partida. */
  function assertOwnCharacter(characterId: string | null | undefined, userId: string, gameRules: RulesSelection): void {
    if (!characterId) return;
    const character = store.findCharacter(characterId);
    if (!character || character.ownerId !== userId) throw badRequest('Ese personaje no es tuyo');
    if (!rulesInclude(ctx.library.expand(gameRules), ctx.library.expand(character.data.rules))) {
      throw badRequest('Ese personaje usa reglas que esta partida no tiene');
    }
  }

  function broadcastMembers(gameId: string): void {
    io.to(rooms.game(gameId)).emit('game:members', store.listMembers(gameId));
  }

  app.get('/api/games', async (request) => store.listGames(requireUser(request).id));

  app.post('/api/games', async (request, reply) => {
    const user = requireUser(request);
    const { name, rules } = parse(createGameSchema, request.body);
    ctx.library.expand(rules); // los libros existen, son del mismo sistema y hay un libro base
    if (store.countOwnedGames(user.id) >= LIMITS.gamesOwnedPerUser) {
      throw conflict(`Puedes dirigir hasta ${LIMITS.gamesOwnedPerUser} partidas`);
    }
    const game = store.createGame(user.id, name, { system: rules.system, books: [...new Set(rules.books)] });
    return reply.code(201).send({ id: game.id, inviteCode: game.inviteCode });
  });

  app.post('/api/games/join', async (request) => {
    const user = requireUser(request);
    const { code, characterId } = parse(joinGameSchema, request.body);
    const game = store.findGameByCode(code);
    if (!game) throw notFound('No hay ninguna partida con ese código');

    // Si ya era miembro, solo nos aseguramos de que tenga su token.
    if (store.getMemberRole(game.id, user.id)) {
      ensurePlayerTokens(ctx, game.id);
      return { id: game.id };
    }

    assertOwnCharacter(characterId, user.id, game.rules);
    store.transaction(() => {
      if (store.countPlayers(game.id) >= LIMITS.playersPerGame) {
        throw conflict(`La partida ya tiene ${LIMITS.playersPerGame} jugadores`);
      }
      store.addPlayer(game.id, user.id, characterId ?? null);
    });
    broadcastMembers(game.id);
    ensurePlayerTokens(ctx, game.id);
    return { id: game.id };
  });

  app.get<GameParams>('/api/games/:id', async (request): Promise<GameDetail> => {
    const user = requireUser(request);
    const { game, isGm } = requireMember(store, request.params.id, user.id);
    return {
      id: game.id,
      name: game.name,
      rules: game.rules,
      gmId: game.gmId,
      inviteCode: isGm ? game.inviteCode : undefined,
      activeSceneId: game.activeSceneId,
      members: store.listMembers(game.id),
      // Los jugadores solo ven la escena activa; el GM ve todas.
      scenes: store
        .listScenes(game.id)
        .filter((scene) => isGm || scene.id === game.activeSceneId)
        .map(({ gameId: _gameId, ...scene }) => scene),
    };
  });

  app.put<GameParams>('/api/games/:id/character', async (request) => {
    const user = requireUser(request);
    // El GM también puede jugar con un personaje propio en su partida.
    const { game } = requireMember(store, request.params.id, user.id);
    const { characterId } = parse(setMemberCharacterSchema, request.body);
    assertOwnCharacter(characterId, user.id, game.rules);
    const gameId = request.params.id;
    const previous = store.listMembers(gameId).find((member) => member.userId === user.id)?.characterId;
    if (previous && previous !== characterId) {
      removeTokens(ctx, gameId, store.deleteCharacterTokensInGame(gameId, previous));
    }
    store.setMemberCharacter(gameId, user.id, characterId);
    broadcastMembers(gameId);
    ensurePlayerTokens(ctx, gameId);
    return { ok: true };
  });

  /**
   * Opciones de ataque: las del personaje propio o, para el GM, las del token que elija
   * (?attacker=<tokenId>). `lang` da los nombres de las acciones en ese idioma.
   */
  app.get<GameParams>('/api/games/:id/attack-options', async (request) => {
    const user = requireUser(request);
    const { isGm } = requireMember(store, request.params.id, user.id);
    const query = parse(
      z.object({ attacker: z.string().uuid().optional(), lang: z.enum(['en', 'es']).default('en') }),
      request.query,
    );
    return attackOptions(ctx, { gameId: request.params.id, userId: user.id, isGm, attackerTokenId: query.attacker }, query.lang);
  });

  /** El GM agrega libros a la partida. No se pueden quitar: dejaría personajes sin su contenido. */
  app.put<GameParams>('/api/games/:id/rules', async (request) => {
    const user = requireUser(request);
    const game = requireGm(store, request.params.id, user.id);
    const { books } = parse(updateGameRulesSchema, request.body);
    const missing = game.rules.books.filter((book) => !books.includes(book));
    if (missing.length > 0) throw badRequest(`No se pueden quitar libros de una partida (${missing.join(', ')})`);
    const rules = { system: game.rules.system, books: [...new Set(books)] };
    ctx.library.expand(rules); // valida que existan y sean del mismo sistema
    store.setGameRules(game.id, rules);
    io.to(rooms.game(game.id)).emit('game:rules', rules);
    return { rules };
  });

  app.post<GameParams>('/api/games/:id/invite-code', async (request) => {
    const user = requireUser(request);
    requireGm(store, request.params.id, user.id);
    return { inviteCode: store.regenerateInviteCode(request.params.id) };
  });

  /** El GM expulsa a un jugador, o un jugador se sale. */
  app.delete<MemberParams>('/api/games/:id/members/:userId', async (request, reply) => {
    const user = requireUser(request);
    const { game, isGm } = requireMember(store, request.params.id, user.id);
    const target = request.params.userId;
    if (target === game.gmId) throw badRequest('El GM no puede salir de su partida; bórrala si ya no la necesitas');
    if (!isGm && target !== user.id) throw forbidden();
    store.removeMember(game.id, target);
    removeTokens(ctx, game.id, store.deleteOwnerTokensInGame(game.id, target));
    // Primero avisamos (así el expulsado se entera), luego lo sacamos de las salas.
    broadcastMembers(game.id);
    io.in(rooms.member(game.id, target)).socketsLeave([rooms.game(game.id), rooms.member(game.id, target)]);
    return reply.code(204).send();
  });

  app.delete<GameParams>('/api/games/:id', async (request, reply) => {
    const user = requireUser(request);
    const game = requireGm(store, request.params.id, user.id);
    io.in(rooms.game(game.id)).socketsLeave([rooms.game(game.id), rooms.gm(game.id)]);
    store.deleteGame(game.id);
    return reply.code(204).send();
  });
}
