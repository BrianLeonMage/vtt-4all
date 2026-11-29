import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireUser, type AppContext } from '../context.js';
import { notFound, parse } from '../lib/errors.js';

type KeyParams = { Params: { key: string } };

function found<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw notFound(message);
  return value;
}

const spellQuery = z.object({
  q: z.string().max(80).optional(),
  level: z.coerce.number().int().min(0).max(9).optional(),
  class: z.string().max(40).optional(),
});
const itemQuery = z.object({
  q: z.string().max(80).optional(),
  kind: z.enum(['gear', 'weapon', 'armor', 'magic']).optional(),
});
const creatureQuery = z.object({
  q: z.string().max(80).optional(),
  type: z.string().max(40).optional(),
});

/** Compendio del SRD 5.2 (solo lectura, para usuarios con sesión). */
export function registerCompendiumRoutes(app: FastifyInstance, { compendium }: AppContext): void {
  app.get('/api/compendium', async (request) => {
    requireUser(request);
    return compendium.meta;
  });

  app.get('/api/compendium/spells', async (request) => {
    requireUser(request);
    const query = parse(spellQuery, request.query);
    return compendium.searchSpells({ q: query.q, level: query.level, classId: query.class });
  });

  app.get<KeyParams>('/api/compendium/spells/:key', async (request) => {
    requireUser(request);
    return found(compendium.spell(request.params.key), 'Conjuro no encontrado');
  });

  app.get('/api/compendium/items', async (request) => {
    requireUser(request);
    return compendium.searchItems(parse(itemQuery, request.query));
  });

  app.get<KeyParams>('/api/compendium/items/:key', async (request) => {
    requireUser(request);
    return found(compendium.item(request.params.key), 'Objeto no encontrado');
  });

  app.get('/api/compendium/creatures', async (request) => {
    requireUser(request);
    return compendium.searchCreatures(parse(creatureQuery, request.query));
  });

  app.get<KeyParams>('/api/compendium/creatures/:key', async (request) => {
    requireUser(request);
    return found(compendium.creature(request.params.key), 'Criatura no encontrada');
  });

  app.get('/api/compendium/feats', async (request) => {
    requireUser(request);
    return compendium.feats;
  });

  app.get('/api/compendium/conditions', async (request) => {
    requireUser(request);
    return compendium.conditions;
  });
}
