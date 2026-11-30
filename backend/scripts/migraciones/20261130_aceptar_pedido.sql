-- =====================================================================
-- El comercio acepta el pedido antes de prepararlo — para una base que YA tiene datos.
--
-- Si importás aTuPuerta.sql de cero no hace falta: ya trae estos estados.
--
-- Qué agrega:
--   * Dos valores nuevos en el ENUM de pedidos.estado, 'por_aceptar' y 'aceptado':
--
--       pago_espera -> por_aceptar -> aceptado -> en_preparacion -> preparado -> en_camino -> entregado
--
--     Un pedido pagado (o en efectivo) ya no entra solo a 'en_preparacion': le llega al
--     comercio en 'por_aceptar', y el comercio lo acepta ('aceptado') y empieza a prepararlo
--     ('en_preparacion') con dos botones. Recién ahí una repartidora lo puede tomar. El
--     plazo para que el cliente cancele se abre al llegar a 'por_aceptar'.
--
-- NO mueve datos: los pedidos que ya están en 'en_preparacion', 'preparado' o en cualquier
-- otro estado se quedan donde están y siguen su curso como antes. Solo se agregan valores
-- al ENUM (MySQL/MariaDB reescribe la tabla y conserva cada pedido con su estado).
--
-- CORRELA ANTES de reiniciar el backend con este cambio. XAMPP no usa el modo estricto:
-- si el backend intenta guardar 'por_aceptar' en una columna que todavía no lo tiene,
-- MariaDB no da error, guarda el estado vacío ('') y el pedido queda trabado. Por eso el
-- backend no arranca si le falta esta migración (ver estadosQueFaltanEnLaBase en
-- src/services/esquema.service.js, que src/index.js llama antes de escuchar).
--
-- Se puede ejecutar más de una vez: declarar de nuevo el mismo ENUM no cambia nada.
-- =====================================================================
ALTER TABLE pedidos
  MODIFY COLUMN estado ENUM(
    'pago_espera', 'por_aceptar', 'aceptado', 'en_preparacion', 'preparado',
    'en_camino', 'entregado', 'cancelado'
  ) NOT NULL DEFAULT 'pago_espera';
