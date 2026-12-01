import { listarComercios } from '../api/catalogo'
import { useCarga } from './useCarga'

// Los rubros salen de los comercios activos, no de una lista fija: son los chips del catálogo
// y el número de la landing, así que los dos cuentan lo mismo. limite: 100 es el máximo que
// acepta el backend (utils/paginacion.js).
export function useRubros() {
  return useCarga(async () => {
    const { comercios } = await listarComercios({ limite: 100 })
    return [...new Set(comercios.map((comercio) => comercio.categoria))].sort((a, b) => a.localeCompare(b, 'es'))
  }, [])
}
