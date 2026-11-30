import { pedir } from './cliente'

// Catálogo público (CU03, CU04): no hace falta sesión para mirar

// { categoria, buscar, orden, calificacion_min, pagina, limite } -> { comercios, paginacion }
//   orden: 'recomendados' (por defecto: los mejor calificados primero, con un promedio ajustado que no
//     deja que una sola calificación de 5 le gane a un 4,8 sobre cincuenta) o 'nombre'.
//   calificacion_min: un entero de 1 a 5; solo los comercios con ese promedio o más (los que todavía
//     no tienen calificaciones no pasan). Los dos también los acepta listarFavoritos.
// Cada comercio trae calificacion_promedio (un decimal, o null si todavía no tiene) y
// calificacion_cantidad.
export const listarComercios = (filtros = {}) => pedir('/comercios', { query: filtros })

// -> { comercio: { ..., calificacion: { promedio, cantidad } } }. Las opiniones con comentario están en
// api/calificaciones.js.
export const obtenerComercio = (id) => pedir(`/comercios/${id}`)

// { categoria, buscar, pagina, limite } -> { comercio, productos, paginacion }
export const listarProductosDeComercio = (id, filtros = {}) =>
  pedir(`/comercios/${id}/productos`, { query: filtros })

// Búsqueda global de productos (CU04).
// { buscar, categoria, comercioId, precioMin, precioMax, pagina, limite } -> { productos, paginacion }
// Cada producto trae comercio_nombre y comercio_categoria.
export const buscarProductos = (filtros = {}) => pedir('/productos', { query: filtros })
