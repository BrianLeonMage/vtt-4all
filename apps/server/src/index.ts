import { buildApp } from './app.js';
import { config, ensureDataDirs } from './config.js';
import { openDatabase, runMigrations } from './db.js';
import { Store } from './store.js';

ensureDataDirs();
const db = openDatabase(config.databaseFile);
const applied = runMigrations(db);
const store = new Store(db);

const { app, io, version } = await buildApp(store, config);
if (applied.length > 0) app.log.info({ applied }, 'Migraciones aplicadas');
const expired = store.deleteExpiredSessions();
if (expired > 0) app.log.info({ expired }, 'Sesiones vencidas borradas');

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  app.log.info({ signal }, 'Cerrando el servidor…');
  io.close();
  await app.close();
  db.close();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

await app.listen({ port: config.port, host: config.host });
app.log.info(`Vtt-4all ${version} listo en http://${config.host}:${config.port}`);
