-- Disposición de los tokens: aliado, neutral o enemigo.
ALTER TABLE tokens ADD COLUMN disposition TEXT NOT NULL DEFAULT 'neutral'
  CHECK (disposition IN ('ally', 'neutral', 'enemy'));

-- Los tokens de personajes que ya existían pasan a ser aliados, y los del bestiario, enemigos.
UPDATE tokens SET disposition = 'ally' WHERE character_id IS NOT NULL;
UPDATE tokens SET disposition = 'enemy' WHERE creature_key IS NOT NULL;

-- Contexto de las tiradas de ataque y daño (JSON).
ALTER TABLE messages ADD COLUMN meta TEXT;
