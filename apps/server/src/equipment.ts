import { itemStatsFromCompendium, type CharacterInput } from '@vtt4all/shared';
import type { Compendium } from './compendium.js';

/**
 * Completa los datos de juego (`stats`) de los objetos del inventario que vienen del
 * compendio: daño y propiedades de armas, CA de armaduras y escudos, bonos mágicos.
 * Los objetos anotados a mano no se tocan.
 */
export function withItemStats(compendium: Compendium, data: CharacterInput): { data: CharacterInput; changed: boolean } {
  let changed = false;
  const inventory = data.inventory.map((item) => {
    if (!item.ref) return item;
    const source = compendium.item(item.ref, 'en');
    const stats = source ? itemStatsFromCompendium(source) : undefined;
    if (JSON.stringify(stats) === JSON.stringify(item.stats)) return item;
    changed = true;
    const { stats: _old, ...rest } = item;
    return stats ? { ...rest, stats } : rest;
  });
  return { data: changed ? { ...data, inventory } : data, changed };
}
