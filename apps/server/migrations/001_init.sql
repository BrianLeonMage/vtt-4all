-- Esquema inicial del MVP (v0.0.1).
-- Los límites (10 personajes, 2 partidas, 10 escenas, 10 jugadores) se validan
-- en el código del servidor con LIMITS de @vtt4all/shared, no aquí.
-- Los IDs son texto (UUID) para poder exportar e importar sin choques.

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name  TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  locale        TEXT NOT NULL DEFAULT 'es' CHECK (locale IN ('es', 'en')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

-- La hoja completa vive en `data` (JSON). Las columnas sueltas son las que
-- se usan para listar y buscar sin abrir el JSON.
CREATE TABLE characters (
  id          TEXT PRIMARY KEY,
  owner_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  level       INTEGER NOT NULL DEFAULT 1,
  portrait    TEXT,
  data        TEXT NOT NULL DEFAULT '{}',
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_characters_owner ON characters(owner_id);

CREATE TABLE games (
  id           TEXT PRIMARY KEY,
  gm_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  invite_code  TEXT NOT NULL UNIQUE,
  active_scene TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_games_gm ON games(gm_id);

CREATE TABLE game_members (
  game_id      TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  character_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
  role         TEXT NOT NULL CHECK (role IN ('gm', 'player')),
  joined_at    TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (game_id, user_id)
);
CREATE INDEX idx_members_user ON game_members(user_id);

-- Escena sin cuadrícula: los tokens se ubican en píxeles de la imagen de fondo.
-- `px_per_5ft` es la escala que marca el GM para medir distancias.
CREATE TABLE scenes (
  id          TEXT PRIMARY KEY,
  game_id     TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  background  TEXT,
  width       INTEGER,
  height      INTEGER,
  px_per_5ft  REAL NOT NULL DEFAULT 50,
  sort        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_scenes_game ON scenes(game_id);

CREATE TABLE tokens (
  id           TEXT PRIMARY KEY,
  scene_id     TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
  character_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
  owner_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
  label        TEXT NOT NULL,
  image        TEXT,
  x            REAL NOT NULL DEFAULT 0,
  y            REAL NOT NULL DEFAULT 0,
  size         REAL NOT NULL DEFAULT 1,
  hidden       INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_tokens_scene ON tokens(scene_id);

-- Chat y tiradas comparten tabla: `kind` dice cuál es.
-- `roll` guarda el RollResult completo en JSON. `whisper_to` permite tiradas ocultas.
CREATE TABLE messages (
  id          TEXT PRIMARY KEY,
  game_id     TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('text', 'roll')),
  body        TEXT NOT NULL DEFAULT '',
  roll        TEXT,
  whisper_to  TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_messages_game ON messages(game_id, created_at);
