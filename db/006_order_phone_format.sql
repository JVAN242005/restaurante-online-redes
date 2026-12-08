USE restaurante;

UPDATE pedidos
SET cliente_telefono = CONCAT(
  SUBSTRING(REGEXP_REPLACE(cliente_telefono, '[^0-9]', ''), 1, 4),
  '-',
  SUBSTRING(REGEXP_REPLACE(cliente_telefono, '[^0-9]', ''), 5, 4)
)
WHERE CHAR_LENGTH(REGEXP_REPLACE(cliente_telefono, '[^0-9]', '')) = 8;

ALTER TABLE pedidos
  ADD CONSTRAINT chk_pedidos_telefono_formato
  CHECK (cliente_telefono REGEXP '^[0-9]{4}-[0-9]{4}$');
