import type { FastifyBaseLogger } from 'fastify';
import {
  DiceError,
  chatSendSchema,
  diceRollSchema,
  roll,
  tokenMoveSchema,
  attackDamageSchema,
  attackRollSchema,
  type Ack,
  type ChatMessage,
} from '@vtt4all/shared';
import { rooms, type AppContext } from './context.js';
import { HttpError, parse } from './lib/errors.js';
import { readCookie } from './lib/cookies.js';
import { SESSION_COOKIE } from './routes/auth.js';
import { ensurePlayerTokens } from './tokens.js';
import { rollAttack, rollDamage } from './attacks.js';
import { toPublicUser } from './store.js';

/**
 * Tiempo real con Socket.io.
 *
 * Salas por partida:
 *   game:<id>            todos los miembros
 *   game:<id>:gm         solo el GM (tokens ocultos, tiradas secretas)
 *   game:<id>:u:<user>   un miembro (sus tiradas secretas, expulsiones)
 */
export function setupRealtime(ctx: AppContext, log: FastifyBaseLogger): void {
  const { io, store } = ctx;
  // Autenticación con la misma cookie de sesión que la API.
  io.use((socket, next) => {
    const token = readCookie(socket.handshake.headers.cookie, SESSION_COOKIE);
    const user = token ? store.findUserBySession(token) : undefined;
    if (!user) return next(new Error('unauthorized'));
    socket.data.user = toPublicUser(user);
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    log.debug({ socket: socket.id, user: user.id }, 'Socket conectado');

    /** Ejecuta un manejador y responde por `ack` con el resultado o el error. */
    function handle<T>(ack: Ack<T> | undefined, work: () => T): void {
      try {
        const data = work();
        ack?.({ ok: true, data });
      } catch (error) {
        const message =
          error instanceof HttpError || error instanceof DiceError ? error.message : 'Error inesperado';
        if (!(error instanceof HttpError || error instanceof DiceError)) log.error(error);
        ack?.({ ok: false, error: message });
      }
    }

    /** La partida a la que entró este socket. Se vuelve a comprobar la membresía en cada evento. */
    function currentGame() {
      const gameId = socket.data.gameId;
      const game = gameId ? store.findGame(gameId) : undefined;
      const role = game && store.getMemberRole(game.id, user.id);
      if (!game || !role) throw new HttpError(403, 'No estás en una partida');
      return { game, isGm: role === 'gm' };
    }

    function broadcastMessage(message: ChatMessage): void {
      if (!message.whisperTo) {
        io.to(rooms.game(message.gameId)).emit('chat:message', message);
        return;
      }
      // Tirada secreta: el GM y quien tiró.
      io.to(rooms.gm(message.gameId)).to(rooms.member(message.gameId, user.id)).emit('chat:message', message);
    }

    socket.on('game:join', (gameId, ack) =>
      handle(ack, () => {
        if (typeof gameId !== 'string') throw new HttpError(400, 'Partida no válida');
        const game = store.findGame(gameId);
        const role = game && store.getMemberRole(gameId, user.id);
        if (!game || !role) throw new HttpError(404, 'Partida no encontrada');

        if (socket.data.gameId && socket.data.gameId !== gameId) {
          const previous = socket.data.gameId;
          void socket.leave(rooms.game(previous));
          void socket.leave(rooms.gm(previous));
          void socket.leave(rooms.member(previous, user.id));
        }

        const isGm = role === 'gm';
        socket.data.gameId = gameId;
        socket.data.isGm = isGm;
        void socket.join(rooms.game(gameId));
        void socket.join(rooms.member(gameId, user.id));
        if (isGm) void socket.join(rooms.gm(gameId));

        // Al entrar a la sala, cualquier jugador con personaje que no tenga token en la escena activa lo recibe.
        // Cubre partidas y escenas creadas antes de esta función, y cualquier caso que se haya escapado.
        ensurePlayerTokens(ctx, gameId);

        return { messages: store.recentMessages(gameId, user.id, isGm) };
      }),
    );

    socket.on('chat:send', (payload, ack) =>
      handle(ack, () => {
        const { game } = currentGame();
        const { body } = parse(chatSendSchema, payload);
        const message = store.addMessage({ gameId: game.id, userId: user.id, kind: 'text', body, roll: null, whisperTo: null });
        broadcastMessage(message);
        return null;
      }),
    );

    socket.on('dice:roll', (payload, ack) =>
      handle(ack, () => {
        const { game } = currentGame();
        const input = parse(diceRollSchema, payload);
        const result = roll(input.expression);
        const message = store.addMessage({
          gameId: game.id,
          userId: user.id,
          kind: 'roll',
          body: input.label ?? '',
          roll: result,
          // Para una tirada secreta, `whisper_to` apunta al GM.
          whisperTo: input.secret ? game.gmId : null,
        });
        broadcastMessage(message);
        return null;
      }),
    );

    /** ¿Puede este usuario mover el token? Devuelve el token si sí. */
    function movableToken(tokenId: string) {
      const { game, isGm } = currentGame();
      const token = store.findToken(tokenId);
      if (!token || token.gameId !== game.id) throw new HttpError(404, 'Token no encontrado');
      if (!isGm && token.ownerId !== user.id) throw new HttpError(403, 'Ese token no es tuyo');
      if (!isGm && game.activeSceneId !== token.sceneId) throw new HttpError(403, 'Esa escena no está activa');
      return { game, token };
    }

    function emitMove(gameId: string, hidden: boolean, move: { tokenId: string; x: number; y: number }): void {
      const target = hidden ? socket.to(rooms.gm(gameId)) : socket.to(rooms.game(gameId));
      target.emit('token:moved', move);
    }

    // Mientras se arrastra: se reenvía sin guardar. Errores en silencio para no saturar.
    socket.on('token:moving', (payload) => {
      try {
        const move = tokenMoveSchema.parse(payload);
        const { game, token } = movableToken(move.tokenId);
        emitMove(game.id, token.hidden, move);
      } catch {
        // Ignorado a propósito.
      }
    });

    socket.on('token:move', (payload, ack) =>
      handle(ack, () => {
        const move = parse(tokenMoveSchema, payload);
        const { game, token } = movableToken(move.tokenId);
        store.moveToken(token.id, move.x, move.y);
        emitMove(game.id, token.hidden, move);
        return null;
      }),
    );

    socket.on('attack:roll', (payload, ack) =>
      handle(ack, () => {
        const { game, isGm } = currentGame();
        const input = parse(attackRollSchema, payload);
        const { result, message } = rollAttack(ctx, {
          locale: user.locale,
          gameId: game.id,
          userId: user.id,
          isGm,
          activeSceneId: game.activeSceneId,
          ...input,
        });
        broadcastMessage(message);
        return result;
      }),
    );

    socket.on('attack:damage', (payload, ack) =>
      handle(ack, () => {
        const { game } = currentGame();
        const { attackId } = parse(attackDamageSchema, payload);
        const { roll: damageRoll, message, applied } = rollDamage(ctx, { gameId: game.id, userId: user.id, attackId });
        broadcastMessage(message);
        return { roll: damageRoll, applied };
      }),
    );

    socket.on('disconnect', () => log.debug({ socket: socket.id }, 'Socket desconectado'));
  });
}
