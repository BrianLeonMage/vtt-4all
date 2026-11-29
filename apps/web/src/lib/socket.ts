import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@vtt4all/shared';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Conexión en tiempo real. Usa la misma cookie de sesión que la API. */
export function connectSocket(): GameSocket {
  return io({ withCredentials: true, transports: ['websocket', 'polling'] });
}
