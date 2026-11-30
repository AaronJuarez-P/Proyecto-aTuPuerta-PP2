import { pedir } from './cliente'

// El carrito vive en el backend (CU05, CU06), no en el navegador.

// -> { vacio, direccion_entrega_default, comercios: [{ comercio_id, comercio_nombre,
//      items: [{ producto_id, nombre, precio_unitario, cantidad, subtotal,
//      stock_disponible, disponible, ... }], subtotal_comercio }], total_general }
export const obtenerCarrito = () => pedir('/carrito/listar')

// Suma cantidad a lo que ya hubiera de ese producto
export const agregarAlCarrito = (idProducto, cantidad = 1) =>
  pedir('/carrito/agregar', { metodo: 'POST', body: { id_producto: idProducto, cantidad } })

// La cantidad nueva (mayor a 0), no un delta
export const cambiarCantidadEnCarrito = (idProducto, cantidad) =>
  pedir(`/carrito/${idProducto}`, { metodo: 'PATCH', body: { cantidad } })

export const quitarDelCarrito = (idProducto) =>
  pedir(`/carrito/${idProducto}`, { metodo: 'DELETE' })

// Cuánto va a costar el envío de cada pedido del carrito, antes de confirmar. Es la misma
// cuenta que hace confirmar, así que lo que se ve es lo que se cobra. Sin dirección usa la
// del perfil del cliente.
// -> { envios: [{ comercio_id, distancia_km, tiempo_estimado, costo_envio, origen_datos }], total_envio }
export const cotizarEnvio = (direccionEntrega) =>
  pedir('/carrito/envio', {
    metodo: 'POST',
    body: direccionEntrega ? { direccion_entrega: direccionEntrega } : {},
  })

// Crea un pedido por comercio. Sin dirección usa la del perfil del cliente. metodoPago es
// cómo eligió pagar ('tarjeta_credito', 'mercadopago' o 'efectivo'); sin él, MercadoPago.
// Con efectivo el pedido sale directo a preparación: no espera ningún pago.
// propina es un entero de pesos (de 0 a 10000) que se le suma a CADA pedido de la compra y
// va entera al repartidor; sin ella, 0.
// -> { pedidos: [{ pedidoId, comercioId, comercio, metodo_pago, estado, total, costo_envio,
//      propina, total_a_pagar, distancia_km, tiempo_estimado, ... }] }
export const confirmarCarrito = ({ direccionEntrega, metodoPago, propina } = {}) =>
  pedir('/carrito/confirmar', {
    metodo: 'POST',
    body: {
      ...(direccionEntrega && { direccion_entrega: direccionEntrega }),
      ...(metodoPago && { metodo_pago: metodoPago }),
      ...(typeof propina === 'number' && { propina }),
    },
  })
