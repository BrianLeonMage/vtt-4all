import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { spellAccess } from '@vtt4all/shared';
import { requireUser, type AppContext } from '../context.js';
import { notFound, parse } from '../lib/errors.js';

type KeyParams = { Params: { key: string } };

function found<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw notFound(message);
  return value;
}

const lang = z.enum(['en', 'es']).default('en');
const langQuery = z.object({ lang });

const spellQuery = z.object({
  lang,
  q: z.string().max(80).optional(),
  level: z.coerce.number().int().min(0).max(9).optional(),
  class: z.string().max(40).optional(),
  /** Solo los conjuros que este personaje puede aprender a su nivel. */
  character: z.string().max(60).optional(),
});
const itemQuery = z.object({
  lang,
  q: z.string().max(80).optional(),
  kind: z.enum(['gear', 'weapon', 'armor', 'magic']).optional(),
});
const creatureQuery = z.object({
  lang,
  q: z.string().max(80).optional(),
  type: z.string().max(40).optional(),
});

/** Compendio del SRD 5.2 (solo lectura, para usuarios con sesión). */
export function registerCompendiumRoutes(app: FastifyInstance, { compendium, store }: AppContext): void {
  app.get('/api/compendium', async (request) => {
    requireUser(request);
    return { ...compendium.meta, translation: compendium.translationMeta };
  });

  app.get('/api/compendium/spells', async (request) => {
    const user = requireUser(request);
    const query = parse(spellQuery, request.query);
    let access;
    if (query.character) {
      const character = store.findCharacter(query.character);
      if (!character || (character.ownerId !== user.id && !store.isCharacterInGameOf(character.id, user.id))) {
        throw notFound('Personaje no encontrado');
      }
      access = spellAccess(character.data);
    }
    return compendium.searchSpells({ q: query.q, level: query.level, classId: query.class, access }, query.lang);
  });

  app.get<KeyParams>('/api/compendium/spells/:key', async (request) => {
    requireUser(request);
    return found(compendium.spell(request.params.key, parse(langQuery, request.query).lang), 'Conjuro no encontrado');
  });

  app.get('/api/compendium/items', async (request) => {
    requireUser(request);
    const { lang: locale, ...filters } = parse(itemQuery, request.query);
    return compendium.searchItems(filters, locale);
  });

  app.get<KeyParams>('/api/compendium/items/:key', async (request) => {
    requireUser(request);
    return found(compendium.item(request.params.key, parse(langQuery, request.query).lang), 'Objeto no encontrado');
  });

  app.get('/api/compendium/creatures', async (request) => {
    requireUser(request);
    const { lang: locale, ...filters } = parse(creatureQuery, request.query);
    return compendium.searchCreatures(filters, locale);
  });

  app.get<KeyParams>('/api/compendium/creatures/:key', async (request) => {
    requireUser(request);
    return found(compendium.creature(request.params.key, parse(langQuery, request.query).lang), 'Criatura no encontrada');
  });

  app.get('/api/compendium/feats', async (request) => {
    requireUser(request);
    return compendium.feats(parse(langQuery, request.query).lang);
  });

  app.get('/api/compendium/conditions', async (request) => {
    requireUser(request);
    return compendium.conditions(parse(langQuery, request.query).lang);
  });
}
