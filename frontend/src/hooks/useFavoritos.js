import { useRef } from 'react'
import { agregarFavorito, obtenerIdsFavoritos, quitarFavorito } from '../api/favoritos'
import { useAvisos } from '../context/avisos'
import { useSesion } from '../context/sesion'
import { useCarga } from './useCarga'

// Los comercios favoritos del cliente que tiene la sesión abierta, para pintar los
// corazones del catálogo y de la página del comercio.
//
// Es solo de clientes: sin sesión, o con otro rol, habilitado es false, no se pide nada y
// las pantallas no muestran ningún corazón.
//
// Devuelve { habilitado, esFavorito(id), alternar(comercio) }.
export function useFavoritos() {
  const { usuario } = useSesion()
  const avisar = useAvisos()
  const habilitado = usuario?.rol === 'cliente'
  const usuarioId = habilitado ? usuario.id : null

  const guardados = useCarga(
    () => (habilitado ? obtenerIdsFavoritos() : Promise.resolve(null)),
    [usuarioId]
  )

  // Los comercios con una llamada en camino: un doble clic no manda dos pedidos que se
  // pisen (un DELETE podría llegar antes que el PUT y el corazón quedaría mentiroso)
  const enCamino = useRef(new Set())

  const ids = habilitado ? (guardados.datos?.ids ?? []) : []

  const esFavorito = (idComercio) => ids.includes(idComercio)

  // Cambia el corazón al instante y llama al backend. Si la llamada falla, lo vuelve atrás
  // y avisa. Devuelve cómo quedó el comercio (true: guardado, false: sacado), o undefined
  // si no hizo nada porque ya había una llamada en curso para ese comercio.
  async function alternar(comercio) {
    if (!habilitado || enCamino.current.has(comercio.id)) {
      return undefined
    }

    const eraFavorito = esFavorito(comercio.id)

    const dejarGuardado = (guardado) => guardados.setDatos((previo) => {
      const resto = (previo?.ids ?? []).filter((id) => id !== comercio.id)
      return { ...previo, ids: guardado ? [...resto, comercio.id] : resto }
    })

    enCamino.current.add(comercio.id)
    dejarGuardado(!eraFavorito)

    try {
      await (eraFavorito ? quitarFavorito : agregarFavorito)(comercio.id)
      return !eraFavorito
    } catch (error) {
      dejarGuardado(eraFavorito)
      avisar(error.message, 'error')
      return eraFavorito
    } finally {
      enCamino.current.delete(comercio.id)
    }
  }

  return { habilitado, esFavorito, alternar }
}
