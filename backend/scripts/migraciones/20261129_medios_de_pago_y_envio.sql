-- =====================================================================
-- Medios de pago (efectivo y tarjeta de crédito) y costo de envío — para una
-- base que YA tiene datos.
--
-- Si importás aTuPuerta.sql de cero no hace falta: ya trae estas columnas.
--
-- Qué agrega:
--   * pedidos.metodo_pago: cómo eligió pagar el cliente en el checkout
--     (mercadopago, tarjeta_credito o efectivo). Es lo que decide si el pedido
--     espera un pago online o se paga al recibirlo.
--   * pedidos.costo_envio: lo que paga el cliente por el viaje, sumado a los
--     productos. Es una foto fija del momento de confirmar, igual que comision.
--     pedidos.total NO cambia de significado (sigue siendo solo los productos):
--     lo usan las ventas del comercio y las estadísticas.
--   * pagos.metodo suma 'efectivo'.
--
-- Los pedidos que ya existen no pagaron envío, así que quedan con costo_envio 0.
-- Su metodo_pago se alinea con el método de su pago, si lo tienen: el pedido 2 de
-- la semilla, que se iba a pagar con tarjeta, queda en tarjeta_credito. Los demás
-- quedan en mercadopago, que es lo que había hasta ahora.
--
-- Ejecutar una sola vez: el ALTER TABLE ... ADD falla si se repite.
-- =====================================================================
ALTER TABLE pedidos
  ADD COLUMN costo_envio DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN metodo_pago ENUM('mercadopago','tarjeta_credito','efectivo') NOT NULL DEFAULT 'mercadopago';

ALTER TABLE pagos
  MODIFY COLUMN metodo ENUM('tarjeta_credito','tarjeta_debito','mercadopago','efectivo') NOT NULL;

UPDATE pedidos pe
  INNER JOIN pagos pa ON pa.pedido_id = pe.id
  SET pe.metodo_pago = pa.metodo
  WHERE pa.metodo IN ('mercadopago', 'tarjeta_credito');
