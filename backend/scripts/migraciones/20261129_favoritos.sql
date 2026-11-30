-- =====================================================================
-- Comercios favoritos — para una base que YA tiene datos.
--
-- Si importás aTuPuerta.sql de cero no hace falta: ya trae esta tabla.
--
-- Qué agrega:
--   * favoritos: los comercios que cada cliente guardó con el corazón. Una fila
--     por par (cliente, comercio): la clave primaria compuesta hace que guardar
--     el mismo favorito dos veces no duplique nada, y es lo que vuelve
--     idempotente a PUT /api/favoritos/:comercioId (INSERT IGNORE).
--   * Las dos claves foráneas son ON DELETE CASCADE: si se elimina la cuenta de
--     un cliente, o un comercio, sus favoritos se van con ellos. Un comercio
--     dado de baja (activo = FALSE) NO borra la fila: solo deja de aparecer en
--     la lista, y vuelve si lo reactivan.
--   * idx_favoritos_comercio sirve a la clave foránea del comercio (la clave
--     primaria ya cubre las búsquedas por cliente).
--
-- No toca ninguna tabla existente ni borra datos. Se puede correr más de una
-- vez: con IF NOT EXISTS, si la tabla ya está no hace nada.
-- =====================================================================
CREATE TABLE IF NOT EXISTS favoritos (
  cliente_id   INT NOT NULL,
  comercio_id  INT NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (cliente_id, comercio_id),
  KEY idx_favoritos_comercio (comercio_id),
  CONSTRAINT fk_favoritos_cliente FOREIGN KEY (cliente_id)
    REFERENCES clientes(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_favoritos_comercio FOREIGN KEY (comercio_id)
    REFERENCES comercios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;
