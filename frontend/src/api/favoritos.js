import { pedir } from './cliente'

// Comercios favoritos del cliente (solo con sesión de cliente). El cliente sale de la
// sesión, nunca se manda.

// { categoria, buscar, orden, calificacion_min, pagina, limite } -> { comercios, paginacion }, con
// la misma forma y los mismos filtros que listarComercios: los dos salen de la misma consulta del
// backend
export const listarFavoritos = (filtros = {}) => pedir('/favoritos', { query: filtros })

// -> { ids: [2, 5] }: los comercios activos que guardó. Sirve para pintar los corazones sin
// traer los comercios enteros.
export const obtenerIdsFavoritos = () => pedir('/favoritos/ids')

// Idempotente: guardar uno que ya estaba también anda (contesta 200 en lugar de 201)
export const agregarFavorito = (idComercio) => pedir(`/favoritos/${idComercio}`, { metodo: 'PUT' })

// Idempotente: sacar uno que no estaba también anda
export const quitarFavorito = (idComercio) => pedir(`/favoritos/${idComercio}`, { metodo: 'DELETE' })
