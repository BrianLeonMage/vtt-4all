-- Puntos de golpe propios del token (criaturas del bestiario y tokens a mano).
-- Los tokens de personajes usan los PV de la hoja y dejan estas columnas vacías.
ALTER TABLE tokens ADD COLUMN hp_current INTEGER;
ALTER TABLE tokens ADD COLUMN hp_max INTEGER;
