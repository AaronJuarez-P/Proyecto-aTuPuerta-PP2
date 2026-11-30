// Los estados reales del backend (los ENUM de pedidos, pagos y reclamos). El prototipo
// usaba estados inventados (pendiente_pago, confirmado, preparando, listo) que no existen.
//
// tono decide el color del cartelito (ver .estado-badge en Comunes.css)
export const ESTADOS_PEDIDO = {
  pago_espera: { etiqueta: 'Esperando pago', tono: 'espera' },
  por_aceptar: { etiqueta: 'Por aceptar', tono: 'espera' },
  aceptado: { etiqueta: 'Aceptado', tono: 'proceso' },
  en_preparacion: { etiqueta: 'En preparación', tono: 'proceso' },
  preparado: { etiqueta: 'Listo para retirar', tono: 'listo' },
  en_camino: { etiqueta: 'En camino', tono: 'camino' },
  entregado: { etiqueta: 'Entregado', tono: 'ok' },
  cancelado: { etiqueta: 'Cancelado', tono: 'error' },
}

// El recorrido normal de un pedido, para la línea de tiempo del detalle
// (ver "Ciclo de vida del pedido" en backend/readme.md)
export const RECORRIDO_PEDIDO = ['pago_espera', 'por_aceptar', 'aceptado', 'en_preparacion', 'preparado', 'en_camino', 'entregado']

export const ESTADOS_TERMINALES = ['entregado', 'cancelado']

// Los estados en que el comercio tiene un paso para hacer con el pedido: aceptarlo, empezar a
// prepararlo o marcarlo listo (ver components/AccionPedidoComercio, que tiene una acción por cada uno)
export const ESTADOS_CON_ACCION_DEL_COMERCIO = ['por_aceptar', 'aceptado', 'en_preparacion']

// Los estados en que el pedido ya le llegó al comercio y todavía no lo marcó listo ni lo tomó una
// repartidora: ahí el cliente puede cancelarlo durante unos minutos (ver ESTADOS_CON_PLAZO_PARA_CANCELAR
// en backend/src/services/pedido.service.js)
export const ESTADOS_CON_PLAZO_PARA_CANCELAR = ['por_aceptar', 'aceptado', 'en_preparacion']

export const ESTADOS_PAGO = {
  pendiente: { etiqueta: 'Pendiente', tono: 'espera' },
  aprobado: { etiqueta: 'Aprobado', tono: 'ok' },
  rechazado: { etiqueta: 'Rechazado', tono: 'error' },
  fallido: { etiqueta: 'Fallido', tono: 'error' },
}

export const METODOS_PAGO = {
  mercadopago: 'MercadoPago',
  tarjeta_credito: 'Tarjeta de crédito',
  tarjeta_debito: 'Tarjeta de débito',
  efectivo: 'Efectivo',
}

// El pago de un pedido en efectivo no pasa por MercadoPago: queda pendiente hasta que el
// repartidor entrega y cobra (aprobado), o falla si el pedido se cancela antes (no se cobró).
// Con el estado de un pago online (ESTADOS_PAGO) "Pendiente" y "Fallido" confundirían.
export const ESTADOS_COBRO = {
  pendiente: { etiqueta: 'Se paga al recibir', tono: 'espera' },
  aprobado: { etiqueta: 'Cobrado', tono: 'ok' },
  fallido: { etiqueta: 'No se cobró', tono: 'neutro' },
}

export const ESTADOS_RECLAMO = {
  pendiente: { etiqueta: 'Pendiente', tono: 'espera' },
  en_revision: { etiqueta: 'En revisión', tono: 'proceso' },
  resuelto: { etiqueta: 'Resuelto', tono: 'ok' },
  rechazado: { etiqueta: 'Rechazado', tono: 'error' },
}

export const VEHICULOS = {
  moto: 'Moto',
  bicicleta: 'Bicicleta',
  auto: 'Auto',
  otro: 'Otro',
}

// auditoria_productos y auditoria_pedidos guardan la acción con el nombre del SQL
export const ACCIONES_AUDITORIA = {
  INSERT: { etiqueta: 'Alta', tono: 'ok' },
  UPDATE: { etiqueta: 'Cambio', tono: 'proceso' },
  DELETE: { etiqueta: 'Baja', tono: 'error' },
}

const TABLAS = { pedido: ESTADOS_PEDIDO, pago: ESTADOS_PAGO, cobro: ESTADOS_COBRO, reclamo: ESTADOS_RECLAMO, auditoria: ACCIONES_AUDITORIA }

export const infoEstado = (tipo, estado) =>
  TABLAS[tipo]?.[estado] ?? { etiqueta: estado ?? 'Sin estado', tono: 'neutro' }
