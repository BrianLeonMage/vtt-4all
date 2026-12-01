import type { FastifyInstance } from 'fastify';
import { requireUser, type AppContext } from '../context.js';

type IdParams = { Params: { id: string } };

/** Libros grandes (un libro base completo puede pesar varios MB). */
const BOOK_BODY_LIMIT = 30 * 1024 * 1024;

/**
 * Libros de reglas del servidor. Cualquier usuario puede importar uno (todo GM lo
 * necesita para sus partidas) y queda disponible para todos; solo quien lo importó
 * (o un administrador) lo actualiza o lo borra.
 */
export function registerBookRoutes(app: FastifyInstance, { library }: AppContext): void {
  app.get('/api/books', async (request) => {
    requireUser(request);
    return library.list();
  });

  /** Importa o actualiza un libro en el formato de archivo único (docs/formato-libros.md). */
  app.post('/api/books', { bodyLimit: BOOK_BODY_LIMIT }, async (request, reply) => {
    const user = requireUser(request);
    return reply.code(201).send(library.import(user, request.body));
  });

  app.delete<IdParams>('/api/books/:id', async (request, reply) => {
    const user = requireUser(request);
    library.remove(user, request.params.id);
    return reply.code(204).send();
  });
}
