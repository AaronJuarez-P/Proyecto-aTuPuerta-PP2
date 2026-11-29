-- =====================================================================
-- Recuperar la contraseña — para una base que YA tiene datos.
--
-- Si importás aTuPuerta.sql de cero no hace falta: ya trae esta tabla.
--
-- POST /api/recuperarContrasena guarda acá el código de 6 dígitos que le manda
-- a la persona que se olvidó la contraseña, y POST /api/recuperarContrasena/
-- confirmar lo compara y, si coincide, cambia usuarios.contrasena y borra la
-- fila. El detalle de cada columna está en el comentario de la tabla en
-- aTuPuerta.sql.
--
-- Sin esta tabla, los dos endpoints responden 500. La excepción es
-- EMAIL_MODO=off, que no tiene forma de mandar el código y los contesta con 503
-- sin usarla.
--
-- No toca ninguna tabla existente ni borra datos. Se puede correr más de una
-- vez: con IF NOT EXISTS, si la tabla ya está no hace nada.
-- =====================================================================
CREATE TABLE IF NOT EXISTS recuperaciones_contrasena (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id         INT NOT NULL,
  codigo_hash        CHAR(64)     NOT NULL,
  codigo_expira_en   DATETIME     NOT NULL,
  intentos_fallidos  TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ultimo_envio_en    DATETIME     NULL,
  created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_recuperaciones_contrasena_usuario (usuario_id),
  CONSTRAINT fk_recuperaciones_contrasena_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;
