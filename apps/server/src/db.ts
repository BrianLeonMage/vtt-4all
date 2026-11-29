import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

/**
 * Base de datos SQLite con el módulo integrado de Node (`node:sqlite`).
 * No necesita compilar nada nativo, así que funciona igual en Linux y en Termux.
 *
 * Las migraciones son archivos .sql numerados en apps/server/migrations.
 * Se aplican en orden y cada una se registra en `schema_migrations`.
 */

const migrationsDir = fileURLToPath(new URL('../migrations', import.meta.url));

export function openDatabase(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  return db;
}

export function runMigrations(db: DatabaseSync): string[] {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const applied = new Set(
    (db.prepare('SELECT name FROM schema_migrations').all() as { name: string }[]).map((row) => row.name),
  );

  const pending = readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .filter((file) => !applied.has(file));

  const insert = db.prepare('INSERT INTO schema_migrations (name) VALUES (?)');
  for (const file of pending) {
    const sql = readFileSync(`${migrationsDir}/${file}`, 'utf8');
    db.exec('BEGIN');
    try {
      db.exec(sql);
      insert.run(file);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw new Error(`Falló la migración ${file}: ${(error as Error).message}`);
    }
  }
  return pending;
}
