-- Libros de reglas importados por los GM. Los que vienen con Vtt-4all (content/books)
-- no se guardan aquí. `data` es el libro completo en el formato de docs/formato-libros.md.
CREATE TABLE books (
  id          TEXT PRIMARY KEY,
  owner_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
  system      TEXT NOT NULL,
  version     TEXT NOT NULL,
  data        TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Reglas de la partida: {"system":"dnd5e-2024","books":["srd-2024",…]}.
-- NULL en las partidas creadas antes de los libros: usan el SRD.
ALTER TABLE games ADD COLUMN rules TEXT;
