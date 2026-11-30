-- =====================================================================
-- Horario de atención: abierto y cerrado — para una base que YA tiene datos.
--
-- Si importás aTuPuerta.sql de cero no hace falta: ya trae esta tabla.
--
-- Qué agrega:
--   * horarios_comercio: las franjas en las que un comercio atiende. Una fila es un día
--     de la semana (1 = lunes ... 7 = domingo) y de qué hora a qué hora; un comercio
--     puede tener hasta dos por día (el horario cortado de la siesta), y "cierra" puede
--     ser 24:00:00. Las franjas no cruzan la medianoche: "de 20 a 2" se carga como
--     20:00-24:00 y 00:00-02:00 del día siguiente.
--
-- Un comercio SIN franjas queda como hasta ahora: sin cartel de abierto o cerrado, y se
-- le puede pedir siempre. Los comercios que ya existen empiezan así, y cada uno carga
-- sus franjas desde su perfil. El texto libre comercios.horario_atencion no cambia: es
-- lo que leen los clientes, y las franjas son lo que decide si le pueden pedir.
--
-- Se puede correr más de una vez: usa CREATE TABLE IF NOT EXISTS y no borra nada.
-- =====================================================================
CREATE TABLE IF NOT EXISTS horarios_comercio (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  comercio_id  INT NOT NULL,
  dia_semana   TINYINT UNSIGNED NOT NULL COMMENT '1 = lunes ... 7 = domingo',
  abre         TIME NOT NULL,
  cierra       TIME NOT NULL COMMENT 'puede ser 24:00:00',
  KEY idx_horarios_comercio_dia (comercio_id, dia_semana),
  CONSTRAINT fk_horarios_comercio FOREIGN KEY (comercio_id)
    REFERENCES comercios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;
