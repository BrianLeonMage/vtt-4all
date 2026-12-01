import { buildApp } from './app.js';
import { config, ensureDataDirs } from './config.js';
import { openDatabase, runMigrations } from './db.js';
import { Store } from './store.js';
import { withItemStats } from './equipment.js';
import { compendiumOf } from './context.js';

ensureDataDirs();
const db = openDatabase(config.databaseFile);
const applied = runMigrations(db);
const store = new Store(db);

const { app, io, version } = await buildApp(store, config);
const books = store.library.list();
app.log.info({ books: books.map((book) => `${book.id}@${book.version}`) }, 'Libros de reglas cargados');
if (!books.some((book) => book.id === 'srd-2024')) app.log.warn('No se encontró el SRD en content/books/srd-2024; ejecuta npm run srd:import');
if (applied.length > 0) app.log.info({ applied }, 'Migraciones aplicadas');
// Objetos del compendio guardados antes de que existieran sus datos de juego (CA, daño…).
let enriched = 0;
for (const { id, data } of store.allCharacters()) {
  const result = withItemStats(compendiumOf(store, data.rules), data);
  if (result.changed) {
    store.updateCharacter(id, result.data);
    enriched++;
  }
}
if (enriched > 0) app.log.info({ enriched }, 'Inventarios actualizados con datos del compendio');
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
