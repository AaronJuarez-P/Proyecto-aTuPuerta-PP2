-- =====================================================================
-- Calificaciones de los pedidos — para una base que YA tiene datos.
--
-- Si importás aTuPuerta.sql de cero no hace falta: ya trae esta tabla.
--
-- Qué agrega:
--   * calificaciones: lo que el cliente opina de un pedido ENTREGADO: de 1 a 5
--     estrellas al comercio (obligatoria), de 1 a 5 al repartidor (opcional) y un
--     comentario de hasta 300 caracteres (opcional y público).
--   * UNIQUE (pedido_id): una calificación por pedido. Es lo que frena el doble
--     clic: dos envíos a la vez dan un INSERT y un ER_DUP_ENTRY (409), nunca dos
--     filas. No se edita ni se borra.
--   * comercio_id y repartidor_id se COPIAN del pedido al calificar, como una foto
--     fija: así el promedio de un comercio o de un repartidor se suma sin pasar por
--     pedidos. repartidor_id es ON DELETE SET NULL, igual que en pedidos: si se
--     elimina al repartidor, la calificación del comercio no se pierde.
--   * idx_calificaciones_comercio_fecha sirve a "las opiniones de un comercio, las
--     más nuevas primero"; idx_calificaciones_repartidor, al promedio del repartidor.
--
-- No toca ninguna tabla existente ni borra datos. Se puede correr más de una
-- vez: con IF NOT EXISTS, si la tabla ya está no hace nada.
-- =====================================================================
CREATE TABLE IF NOT EXISTS calificaciones (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  pedido_id           INT NOT NULL,
  cliente_id          INT NOT NULL,
  comercio_id         INT NOT NULL,
  repartidor_id       INT NULL,
  puntaje_comercio    TINYINT UNSIGNED NOT NULL,
  puntaje_repartidor  TINYINT UNSIGNED NULL,
  comentario          VARCHAR(300) NULL,
  created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_calificaciones_pedido (pedido_id),
  KEY idx_calificaciones_comercio_fecha (comercio_id, created_at),
  KEY idx_calificaciones_repartidor (repartidor_id),
  CONSTRAINT fk_calificaciones_pedido FOREIGN KEY (pedido_id)
    REFERENCES pedidos(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_calificaciones_cliente FOREIGN KEY (cliente_id)
    REFERENCES clientes(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_calificaciones_comercio FOREIGN KEY (comercio_id)
    REFERENCES comercios(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_calificaciones_repartidor FOREIGN KEY (repartidor_id)
    REFERENCES repartidores(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;
