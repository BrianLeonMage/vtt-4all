import type { FastifyRequest } from 'fastify';
import type { Server } from 'socket.io';
import type { ClientToServerEvents, PublicUser, ServerToClientEvents } from '@vtt4all/shared';
import type { config as appConfig } from './config.js';
import { forbidden, notFound, unauthorized } from './lib/errors.js';
import type { Compendium } from './compendium.js';
import type { Store, StoredGame } from './store.js';

export interface SocketData {
  user: PublicUser;
  gameId?: string;
  isGm?: boolean;
}

export type IoServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

export interface AppContext {
  store: Store;
  config: typeof appConfig;
  io: IoServer;
  compendium: Compendium;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: PublicUser | null;
  }
}

/** Salas de Socket.io. */
export const rooms = {
  game: (gameId: string) => `game:${gameId}`,
  gm: (gameId: string) => `game:${gameId}:gm`,
  member: (gameId: string, userId: string) => `game:${gameId}:u:${userId}`,
};

export function requireUser(request: FastifyRequest): PublicUser {
  if (!request.user) throw unauthorized();
  return request.user;
}

/** Devuelve la partida si el usuario es miembro; si no, 404 (no revelamos que existe). */
export function requireMember(store: Store, gameId: string, userId: string): { game: StoredGame; isGm: boolean } {
  const game = store.findGame(gameId);
  const role = game && store.getMemberRole(gameId, userId);
  if (!game || !role) throw notFound('Partida no encontrada');
  return { game, isGm: role === 'gm' };
}

export function requireGm(store: Store, gameId: string, userId: string): StoredGame {
  const { game, isGm } = requireMember(store, gameId, userId);
  if (!isGm) throw forbidden('Solo el GM puede hacer esto');
  return game;
}
