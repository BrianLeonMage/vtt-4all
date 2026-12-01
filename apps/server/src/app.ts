import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyError } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyMultipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { Server as SocketServer } from 'socket.io';
import type { HealthResponse } from '@vtt4all/shared';
import type { config as appConfig } from './config.js';
import type { AppContext, IoServer } from './context.js';
import { HttpError } from './lib/errors.js';
import { setupRealtime } from './realtime.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerCharacterRoutes } from './routes/characters.js';
import { registerGameRoutes } from './routes/games.js';
import { registerSceneRoutes } from './routes/scenes.js';
import type { Store } from './store.js';
import { registerCompendiumRoutes } from './routes/compendium.js';
import { registerBookRoutes } from './routes/books.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

export async function buildApp(store: Store, config: typeof appConfig) {
  const app = Fastify({
    logger: { level: config.isProduction ? 'info' : 'debug' },
    // Detrás de un túnel (Cloudflare, Tailscale) la IP real llega en X-Forwarded-For.
    trustProxy: config.trustProxy,
  });

  await app.register(fastifyCookie);
  await app.register(fastifyMultipart, { limits: { fileSize: 15 * 1024 * 1024, files: 1 } });

  const io: IoServer = new SocketServer(app.server, {
    cors: { origin: config.isProduction ? false : true, credentials: true },
  });
  const ctx: AppContext = { store, config, io, library: store.library };

  app.setErrorHandler((error: FastifyError | HttpError, request, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.status).send({ error: error.message, details: error.details });
    }
    const status = error.statusCode ?? 500;
    if (status >= 500) {
      request.log.error(error);
      return reply.code(500).send({ error: 'Error interno del servidor' });
    }
    // Errores de Fastify o de plugins (cuerpo mal formado, archivo demasiado grande…).
    return reply.code(status).send({ error: error.message });
  });

  app.get('/api/health', async (): Promise<HealthResponse> => ({ status: 'ok', name: 'vtt-4all', version }));

  registerAuthRoutes(app, ctx);
  registerCharacterRoutes(app, ctx);
  registerGameRoutes(app, ctx);
  registerSceneRoutes(app, ctx);
  registerCompendiumRoutes(app, ctx);
  registerBookRoutes(app, ctx);
  setupRealtime(ctx, app.log);

  // Imágenes subidas (fondos de escena). Los nombres son UUID imposibles de adivinar.
  await app.register(fastifyStatic, {
    root: config.uploadsDir,
    prefix: '/uploads/',
    decorateReply: false,
    maxAge: '30d',
    immutable: true,
  });

  // Cliente compilado (apps/web/dist). En desarrollo lo sirve Vite.
  const webDist = fileURLToPath(new URL('../../web/dist', import.meta.url));
  if (existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist, wildcard: false });
  }

  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api/') || request.url.startsWith('/uploads/') || !existsSync(webDist)) {
      return reply.code(404).send({ error: 'No encontrado' });
    }
    // Rutas del cliente (React Router): siempre index.html.
    return reply.type('text/html').send(readFileSync(`${webDist}/index.html`));
  });

  return { app, io, version };
}
