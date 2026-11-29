/**
 * Límites de cada servidor. Se validan siempre en el servidor;
 * el cliente los usa solo para mostrar avisos antes de enviar.
 */
export const LIMITS = {
  /** Personajes que puede tener una cuenta. */
  charactersPerUser: 10,
  /** Partidas que una cuenta puede crear como GM. Unirse a partidas ajenas no tiene límite. */
  gamesOwnedPerUser: 2,
  /** Escenas por partida. */
  scenesPerGame: 10,
  /** Jugadores por partida, sin contar al GM. */
  playersPerGame: 10,
} as const;

export type Limits = typeof LIMITS;
