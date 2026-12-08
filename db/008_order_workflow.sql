ALTER TABLE usuarios
  MODIFY rol ENUM('user', 'admin', 'cocina', 'repartidor')
    NOT NULL DEFAULT 'user';

ALTER TABLE pedidos
  MODIFY estado ENUM(
    'pendiente',
    'en_cocina',
    'listo',
    'llegando_a_recoger',
    'pedido_recogido',
    'en_camino',
    'en_destino',
    'entregado',
    'cancelado'
  ) NOT NULL DEFAULT 'pendiente',
  ADD COLUMN repartidor_id BIGINT UNSIGNED NULL AFTER usuario_id,
  ADD KEY idx_pedidos_repartidor_estado (repartidor_id, estado),
  ADD CONSTRAINT fk_pedidos_repartidor
    FOREIGN KEY (repartidor_id) REFERENCES usuarios (id)
    ON DELETE SET NULL;

CREATE TABLE pedido_estado_historial (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  pedido_id BIGINT UNSIGNED NOT NULL,
  estado ENUM(
    'pendiente',
    'en_cocina',
    'listo',
    'llegando_a_recoger',
    'pedido_recogido',
    'en_camino',
    'en_destino',
    'entregado',
    'cancelado'
  ) NOT NULL,
  actor_id BIGINT UNSIGNED NULL,
  actor_nombre VARCHAR(120) NULL,
  actor_rol VARCHAR(20) NULL,
  cambiado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pedido_estado_historial (pedido_id, id),
  CONSTRAINT fk_pedido_estado_historial_pedido
    FOREIGN KEY (pedido_id) REFERENCES pedidos (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_pedido_estado_historial_actor
    FOREIGN KEY (actor_id) REFERENCES usuarios (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO pedido_estado_historial (pedido_id, estado, cambiado_en)
SELECT id, estado, COALESCE(actualizado_en, creado_en)
FROM pedidos;
