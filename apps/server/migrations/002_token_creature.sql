-- Tokens creados desde el bestiario: guardan la clave de la criatura del compendio
-- para que el GM pueda ver sus estadísticas.
ALTER TABLE tokens ADD COLUMN creature_key TEXT;
