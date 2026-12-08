CREATE DATABASE IF NOT EXISTS restaurante
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE restaurante;

CREATE TABLE IF NOT EXISTS categorias (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(80) NOT NULL,
  activa BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categorias_nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS platos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  categoria_id BIGINT UNSIGNED NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  descripcion VARCHAR(500) NOT NULL DEFAULT '',
  precio DECIMAL(10, 2) NOT NULL,
  disponible BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_platos_nombre (nombre),
  CONSTRAINT chk_platos_precio_no_negativo CHECK (precio >= 0),
  CONSTRAINT fk_platos_categoria
    FOREIGN KEY (categoria_id) REFERENCES categorias (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS usuarios (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL,
  telefono VARCHAR(32) NULL,
  password_hash VARCHAR(255) NOT NULL,
  rol ENUM('user', 'admin', 'cocina', 'repartidor') NOT NULL DEFAULT 'user',
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_usuarios_email (email),
  CONSTRAINT chk_usuarios_telefono_formato
    CHECK (
      telefono IS NULL
      OR telefono REGEXP '^[0-9]{4}-[0-9]{4}$'
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS pedidos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id BIGINT UNSIGNED NULL,
  repartidor_id BIGINT UNSIGNED NULL,
  cliente_nombre VARCHAR(120) NOT NULL,
  cliente_telefono VARCHAR(32) NOT NULL,
  tipo_pedido ENUM('delivery', 'pickup') NOT NULL DEFAULT 'delivery',
  direccion_entrega VARCHAR(255) NULL,
  total DECIMAL(10, 2) NOT NULL,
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
  ) NOT NULL DEFAULT 'pendiente',
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pedidos_usuario_creado (usuario_id, creado_en),
  KEY idx_pedidos_estado_creado (estado, creado_en),
  KEY idx_pedidos_repartidor_estado (repartidor_id, estado),
  CONSTRAINT fk_pedidos_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_pedidos_repartidor
    FOREIGN KEY (repartidor_id) REFERENCES usuarios (id)
    ON DELETE SET NULL,
  CONSTRAINT chk_pedidos_telefono_formato
    CHECK (cliente_telefono REGEXP '^[0-9]{4}-[0-9]{4}$'),
  CONSTRAINT chk_pedidos_direccion_delivery
    CHECK (
      tipo_pedido <> 'delivery'
      OR (
        direccion_entrega IS NOT NULL
        AND CHAR_LENGTH(TRIM(direccion_entrega)) > 0
      )
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS pedido_estado_historial (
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

CREATE TABLE IF NOT EXISTS detalle_pedido (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  pedido_id BIGINT UNSIGNED NOT NULL,
  plato_id BIGINT UNSIGNED NULL,
  nombre_plato VARCHAR(120) NOT NULL,
  precio_unitario DECIMAL(10, 2) NOT NULL,
  cantidad INT UNSIGNED NOT NULL,
  subtotal DECIMAL(10, 2)
    GENERATED ALWAYS AS (precio_unitario * cantidad) STORED,
  PRIMARY KEY (id),
  KEY idx_detalle_pedido_pedido (pedido_id),
  CONSTRAINT chk_detalle_precio_no_negativo CHECK (precio_unitario >= 0),
  CONSTRAINT chk_detalle_cantidad_positiva CHECK (cantidad > 0),
  CONSTRAINT fk_detalle_pedido
    FOREIGN KEY (pedido_id) REFERENCES pedidos (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_detalle_plato
    FOREIGN KEY (plato_id) REFERENCES platos (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO categorias (nombre)
VALUES ('Hamburguesas'), ('Acompañamientos'), ('Bebidas')
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre);

INSERT INTO platos (categoria_id, nombre, descripcion, precio)
VALUES
  ((SELECT id FROM categorias WHERE nombre = 'Hamburguesas'),
   'Hamburguesa clásica', 'Carne, lechuga, tomate y queso.', 5.50),
  ((SELECT id FROM categorias WHERE nombre = 'Hamburguesas'),
   'Hamburguesa doble', 'Doble carne y doble queso.', 7.50),
  ((SELECT id FROM categorias WHERE nombre = 'Acompañamientos'),
   'Papas fritas', 'Porción regular de papas fritas.', 2.50),
  ((SELECT id FROM categorias WHERE nombre = 'Bebidas'),
   'Limonada', 'Limonada natural.', 1.75),
  ((SELECT id FROM categorias WHERE nombre = 'Bebidas'),
   'Agua', 'Botella de agua.', 1.00)
ON DUPLICATE KEY UPDATE
  categoria_id = VALUES(categoria_id),
  descripcion = VALUES(descripcion),
  precio = VALUES(precio),
  disponible = TRUE;
