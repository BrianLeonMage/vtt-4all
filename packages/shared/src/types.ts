/** Idiomas soportados por la interfaz. */
export const LOCALES = ['es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export type UserRole = 'admin' | 'user';
export type GameRole = 'gm' | 'player';

export type AbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export const ABILITIES: readonly AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

/** Modificador de una característica: (puntuación - 10) / 2, redondeado hacia abajo. */
export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

/** Bonificador de competencia según el nivel total del personaje (reglas 2024). */
export function proficiencyBonus(level: number): number {
  if (level < 1) return 2;
  return 2 + Math.floor((Math.min(level, 20) - 1) / 4);
}

/** Posición de un token en la escena, en píxeles de la imagen de fondo. Sin cuadrícula. */
export interface TokenPosition {
  x: number;
  y: number;
}

/** Respuesta de /api/health. */
export interface HealthResponse {
  status: 'ok';
  name: 'vtt-4all';
  version: string;
}
