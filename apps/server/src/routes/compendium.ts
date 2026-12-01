import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { DEFAULT_RULES, SYSTEM_IDS, spellAccess, type PublicUser, type RulesSelection } from '@vtt4all/shared';
import { requireUser, type AppContext } from '../context.js';
import { notFound, parse } from '../lib/errors.js';

type KeyParams = { Params: { key: string } };

function found<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw notFound(message);
  return value;
}

const lang = z.enum(['en', 'es']).default('en');

/**
 * Qué libros usar: los de un personaje (`character`), los de una partida (`game`) o una
 * lista (`books=srd-2024,mi-libro`). Sin nada, el SRD.
 */
const rulesQuery = {
  lang,
  system: z.enum(SYSTEM_IDS).default('dnd5e-2024'),
  books: z.string().max(600).optional(),
  game: z.string().max(60).optional(),
  character: z.string().max(60).optional(),
};
const baseQuery = z.object(rulesQuery);

const spellQuery = z.object({
  ...rulesQuery,
  q: z.string().max(80).optional(),
  level: z.coerce.number().int().min(0).max(9).optional(),
  class: z.string().max(120).optional(),
  /** Solo los conjuros que el personaje de `character` puede aprender a su nivel. */
  learnable: z.enum(['true', 'false']).optional(),
});
const itemQuery = z.object({
  ...rulesQuery,
  q: z.string().max(80).optional(),
  kind: z.enum(['gear', 'weapon', 'armor', 'magic']).optional(),
});
const creatureQuery = z.object({
  ...rulesQuery,
  q: z.string().max(80).optional(),
  type: z.string().max(40).optional(),
});

/** Compendio de unas reglas (solo lectura, para usuarios con sesión). */
export function registerCompendiumRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { store, library } = ctx;

  function loadCharacter(id: string, user: PublicUser) {
    const character = store.findCharacter(id);
    if (!character || (character.ownerId !== user.id && !store.isCharacterInGameOf(character.id, user.id))) {
      throw notFound('Personaje no encontrado');
    }
    return character;
  }

  function selectionOf(query: z.infer<typeof baseQuery>, user: PublicUser): RulesSelection {
    if (query.character) return loadCharacter(query.character, user).data.rules;
    if (query.game) {
      const game = store.findGame(query.game);
      if (!game || !store.getMemberRole(game.id, user.id)) throw notFound('Partida no encontrada');
      return game.rules;
    }
    if (query.books) return { system: query.system, books: query.books.split(',').filter(Boolean) };
    return DEFAULT_RULES;
  }

  /** Reglas resueltas para crear y mostrar personajes: clases, subclases, especies, trasfondos y dotes. */
  app.get('/api/rules', async (request) => {
    const user = requireUser(request);
    const query = parse(baseQuery, request.query);
    return library.rules(selectionOf(query, user), query.lang);
  });

  app.get('/api/compendium/spells', async (request) => {
    const user = requireUser(request);
    const query = parse(spellQuery, request.query);
    const rules = selectionOf(query, user);
    let access;
    if (query.character && query.learnable === 'true') {
      const character = loadCharacter(query.character, user);
      access = spellAccess(character.data, library.rules(rules, 'en'));
    }
    return library.compendium(rules).searchSpells({ q: query.q, level: query.level, classId: query.class, access }, query.lang);
  });

  app.get<KeyParams>('/api/compendium/spells/:key', async (request) => {
    const user = requireUser(request);
    const query = parse(baseQuery, request.query);
    return found(library.compendium(selectionOf(query, user)).spell(request.params.key, query.lang), 'Conjuro no encontrado');
  });

  app.get('/api/compendium/items', async (request) => {
    const user = requireUser(request);
    const query = parse(itemQuery, request.query);
    return library.compendium(selectionOf(query, user)).searchItems({ q: query.q, kind: query.kind }, query.lang);
  });

  app.get<KeyParams>('/api/compendium/items/:key', async (request) => {
    const user = requireUser(request);
    const query = parse(baseQuery, request.query);
    return found(library.compendium(selectionOf(query, user)).item(request.params.key, query.lang), 'Objeto no encontrado');
  });

  app.get('/api/compendium/creatures', async (request) => {
    const user = requireUser(request);
    const query = parse(creatureQuery, request.query);
    return library.compendium(selectionOf(query, user)).searchCreatures({ q: query.q, type: query.type }, query.lang);
  });

  app.get<KeyParams>('/api/compendium/creatures/:key', async (request) => {
    const user = requireUser(request);
    const query = parse(baseQuery, request.query);
    return found(library.compendium(selectionOf(query, user)).creature(request.params.key, query.lang), 'Criatura no encontrada');
  });

  app.get('/api/compendium/feats', async (request) => {
    const user = requireUser(request);
    const query = parse(baseQuery, request.query);
    return library.compendium(selectionOf(query, user)).feats(query.lang);
  });

  app.get('/api/compendium/conditions', async (request) => {
    const user = requireUser(request);
    const query = parse(baseQuery, request.query);
    return library.compendium(selectionOf(query, user)).conditions(query.lang);
  });
}
