import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { Server as SocketServer } from 'socket.io';
import { roll, DiceError, type HealthResponse } from '@vtt4all/shared';
import { config, ensureDataDirs } from './config.js';
import { openDatabase, runMigrations } from './db.js';

const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { version: string };

ensureDataDirs();
const db = openDatabase(config.databaseFile);
const applied = runMigrations(db);

const app = Fastify({ logger: { level: config.isProduction ? 'info' : 'debug' } });
if (applied.length > 0) app.log.info({ applied }, 'Migraciones aplicadas');

await app.register(fastifyCookie);

app.get('/api/health', async (): Promise<HealthResponse> => ({ status: 'ok', name: 'vtt-4all', version }));

// Sirve el frontend compilado (apps/web/dist) cuando existe.
// En desarrollo, Vite lo sirve aparte y redirige /api y /socket.io a este servidor.
const webDist = fileURLToPath(new URL('../../web/dist', import.meta.url));
if (existsSync(webDist)) {
  await app.register(fastifyStatic, { root: webDist });
  // Cualquier ruta que no sea de la API devuelve la app de React.
  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api/')) return reply.code(404).send({ error: 'Not found' });
    return reply.sendFile('index.html');
  });
}

// Tiempo real. Por ahora solo una tirada de prueba; las salas por partida llegan en el bloque 8.
const io = new SocketServer(app.server, { cors: { origin: config.isProduction ? false : true } });
io.on('connection', (socket) => {
  app.log.debug({ id: socket.id }, 'Cliente conectado');

  socket.on('dice:roll', (expression: unknown, ack?: (response: unknown) => void) => {
    if (typeof ack !== 'function') return;
    if (typeof expression !== 'string') return ack({ error: 'Expresión no válida' });
    try {
      ack({ result: roll(expression) });
    } catch (error) {
      ack({ error: error instanceof DiceError ? error.message : 'Error al tirar' });
    }
  });
});

const shutdown = async () => {
  app.log.info('Cerrando el servidor…');
  io.close();
  await app.close();
  db.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: config.port, host: config.host });
app.log.info(`Vtt-4all ${version} listo en http://${config.host}:${config.port}`);
