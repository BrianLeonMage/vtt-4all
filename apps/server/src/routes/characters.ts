import type { FastifyInstance } from 'fastify';
import {
  LIMITS,
  SUBCLASS_LEVEL,
  characterExtrasSchema,
  characterInputSchema,
  computeSheet,
  hpUpdateSchema,
  levelUpdateSchema,
  subclassIssueFor,
  subclassUpdateSchema,
} from '@vtt4all/shared';
import { requireUser, type AppContext } from '../context.js';
import { badRequest, conflict, forbidden, notFound, parse } from '../lib/errors.js';
import { broadcastCharacterTokens } from '../tokens.js';
import { withItemStats } from '../equipment.js';

type IdParams = { Params: { id: string } };

export function registerCharacterRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { store } = ctx;
  /** El dueño puede todo; el GM de una partida donde juega el personaje puede verlo y cambiar sus PV. */
  function loadCharacter(id: string, userId: string, allowGm: boolean) {
    const character = store.findCharacter(id);
    if (!character) throw notFound('Personaje no encontrado');
    const isOwner = character.ownerId === userId;
    if (!isOwner && !(allowGm && store.isCharacterInGameOf(id, userId))) throw notFound('Personaje no encontrado');
    return { character, isOwner };
  }

  app.get('/api/characters', async (request) => store.listCharacters(requireUser(request).id));

  app.post('/api/characters', async (request, reply) => {
    const user = requireUser(request);
    const data = parse(characterInputSchema, request.body);
    if (store.countCharacters(user.id) >= LIMITS.charactersPerUser) {
      throw conflict(`Llegaste al límite de ${LIMITS.charactersPerUser} personajes`);
    }
    return reply.code(201).send(store.createCharacter(user.id, data));
  });

  app.get<IdParams>('/api/characters/:id', async (request) => {
    const user = requireUser(request);
    return loadCharacter(request.params.id, user.id, true).character;
  });

  app.put<IdParams>('/api/characters/:id', async (request) => {
    const user = requireUser(request);
    const { character, isOwner } = loadCharacter(request.params.id, user.id, false);
    if (!isOwner) throw forbidden();
    const input = parse(characterInputSchema, request.body);
    // El cuestionario no edita nivel, subclase, inventario, conjuros ni PV actuales: se conservan.
    // Si cambió la clase, la subclase anterior ya no sirve.
    const updated = store.updateCharacter(character.id, {
      ...input,
      level: character.data.level,
      subclassId: input.classId === character.data.classId ? character.data.subclassId : null,
      currentHp: character.data.currentHp,
      inventory: character.data.inventory,
      currency: character.data.currency,
      spells: character.data.spells,
    });
    // Los PV máximos pueden haber cambiado.
    broadcastCharacterTokens(ctx, character.id);
    return updated;
  });

  app.patch<IdParams>('/api/characters/:id/hp', async (request) => {
    const user = requireUser(request);
    const { character } = loadCharacter(request.params.id, user.id, true);
    const { currentHp } = parse(hpUpdateSchema, request.body);
    const updated = store.updateCharacter(character.id, { ...character.data, currentHp: Math.min(currentHp, character.sheet.maxHp) });
    broadcastCharacterTokens(ctx, character.id);
    return updated;
  });

  /** Subir o bajar de nivel: lo hace el dueño. Al subir, los PV actuales suman lo que ganan los máximos. */
  app.patch<IdParams>('/api/characters/:id/level', async (request) => {
    const user = requireUser(request);
    const { character, isOwner } = loadCharacter(request.params.id, user.id, false);
    if (!isOwner) throw forbidden();
    const { level } = parse(levelUpdateSchema, request.body);
    const before = character.sheet;
    const maxHp = computeSheet({ ...character.data, level }).maxHp;
    const currentHp = Math.max(0, Math.min(before.currentHp + Math.max(0, maxHp - before.maxHp), maxHp));
    // Por debajo del nivel 3 no hay subclase.
    const subclassId = level >= SUBCLASS_LEVEL ? character.data.subclassId : null;
    const updated = store.updateCharacter(character.id, { ...character.data, level, subclassId, currentHp });
    broadcastCharacterTokens(ctx, character.id);
    return updated;
  });

  /** Elegir o quitar la subclase: lo hace el dueño, desde el nivel 3. */
  app.patch<IdParams>('/api/characters/:id/subclass', async (request) => {
    const user = requireUser(request);
    const { character, isOwner } = loadCharacter(request.params.id, user.id, false);
    if (!isOwner) throw forbidden();
    const { subclassId } = parse(subclassUpdateSchema, request.body);
    const issue = subclassIssueFor(character.data.classId, character.data.level, subclassId);
    if (issue) throw badRequest(issue);
    return store.updateCharacter(character.id, { ...character.data, subclassId });
  });

  /** Inventario, monedas y conjuros: los edita el dueño durante la partida. */
  app.patch<IdParams>('/api/characters/:id/extras', async (request) => {
    const user = requireUser(request);
    const { character, isOwner } = loadCharacter(request.params.id, user.id, false);
    if (!isOwner) throw forbidden();
    const extras = parse(characterExtrasSchema, request.body);
    const { data } = withItemStats(ctx.compendium, {
      ...character.data,
      ...(extras.inventory && { inventory: extras.inventory }),
      ...(extras.currency && { currency: extras.currency }),
      ...(extras.spells && { spells: extras.spells }),
    });
    const updated = store.updateCharacter(character.id, data);
    // El equipo puede cambiar la CA: los tokens se actualizan.
    broadcastCharacterTokens(ctx, character.id);
    return updated;
  });

  app.delete<IdParams>('/api/characters/:id', async (request, reply) => {
    const user = requireUser(request);
    const { isOwner } = loadCharacter(request.params.id, user.id, false);
    if (!isOwner) throw forbidden();
    store.deleteCharacter(request.params.id);
    return reply.code(204).send();
  });
}
