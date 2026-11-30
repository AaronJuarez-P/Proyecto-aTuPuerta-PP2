import { pedir } from './cliente'

// Calificaciones de los pedidos entregados: las manda el cliente, y las opiniones de cada
// comercio las puede leer cualquiera.

// El largo máximo del comentario (VARCHAR(300) en la base): el backend responde 400 si se pasa
export const LARGO_MAXIMO_COMENTARIO = 300

// Una por pedido entregado, y no se edita ni se borra. puntajeComercio es obligatorio (de 1 a
// 5); puntajeRepartidor y comentario son opcionales y, si no se eligieron, no viajan.
// Da 409 si el pedido todavía no se entregó o ya estaba calificado.
// -> { mensaje, calificacion: { id, pedido_id, puntaje_comercio, puntaje_repartidor, comentario, created_at } }
export const calificarPedido = (id, { puntajeComercio, puntajeRepartidor, comentario }) =>
  pedir(`/pedidos/${id}/calificacion`, {
    metodo: 'POST',
    body: {
      puntaje_comercio: puntajeComercio,
      ...(puntajeRepartidor && { puntaje_repartidor: puntajeRepartidor }),
      ...(comentario && { comentario }),
    },
  })

// Público. Trae solo las calificaciones que tienen comentario, las más nuevas primero; el
// resumen cuenta todas. El autor viene como "María G.": nunca el correo.
// { pagina, limite } -> { resumen: { promedio, cantidad }, calificaciones: [{ puntaje, comentario,
//   autor, created_at }], paginacion }
export const listarCalificacionesDeComercio = (id, filtros = {}) =>
  pedir(`/comercios/${id}/calificaciones`, { query: filtros })
