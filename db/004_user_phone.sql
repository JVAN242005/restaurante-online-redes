USE restaurante;

ALTER TABLE usuarios
  ADD COLUMN telefono VARCHAR(32) NULL AFTER nombre;

UPDATE usuarios
SET telefono = '6000-0001'
WHERE email = 'admin@restaurante.local' AND telefono IS NULL;

UPDATE usuarios
SET telefono = '6000-0000'
WHERE email = 'cliente@restaurante.local' AND telefono IS NULL;
