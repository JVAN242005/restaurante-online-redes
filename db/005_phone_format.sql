USE restaurante;

UPDATE usuarios
SET telefono = CONCAT(
  SUBSTRING(REGEXP_REPLACE(telefono, '[^0-9]', ''), 1, 4),
  '-',
  SUBSTRING(REGEXP_REPLACE(telefono, '[^0-9]', ''), 5, 4)
)
WHERE telefono IS NOT NULL
  AND CHAR_LENGTH(REGEXP_REPLACE(telefono, '[^0-9]', '')) = 8;

ALTER TABLE usuarios
  ADD CONSTRAINT chk_usuarios_telefono_formato
  CHECK (
    telefono IS NULL
    OR telefono REGEXP '^[0-9]{4}-[0-9]{4}$'
  );
