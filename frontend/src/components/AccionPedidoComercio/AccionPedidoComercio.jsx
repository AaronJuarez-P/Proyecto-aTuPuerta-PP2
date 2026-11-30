import { useState } from 'react'
import { Check, ChefHat, ClipboardCheck } from 'lucide-react'
import { aceptarPedido, empezarAPreparar, marcarPreparado } from '../../api/comercio'
import { useAvisos } from '../../context/avisos'

// Lo único que el comercio puede hacer con un pedido propio, según dónde esté (ver "El comercio
// atiende un pedido propio en tres pasos" en backend/src/controllers/comercio.controller.js):
//
//   por_aceptar -> [Aceptar pedido] -> aceptado -> [Empezar a preparar] -> en_preparacion
//               -> [Está listo para retirar] -> preparado
//
// Es un solo botón porque en cada estado hay un solo paso posible. Recién al empezar a preparar el
// pedido les aparece a los repartidores.
const ACCIONES = {
  por_aceptar: {
    texto: 'Aceptar pedido',
    ocupado: 'Aceptando…',
    icono: ClipboardCheck,
    hacer: aceptarPedido,
    aviso: (id) => `Pedido #${id} aceptado: ya podés empezar a prepararlo.`,
  },
  aceptado: {
    texto: 'Empezar a preparar',
    ocupado: 'Empezando…',
    icono: ChefHat,
    hacer: empezarAPreparar,
    aviso: (id) => `Pedido #${id} en preparación: ya lo ven los repartidores.`,
  },
  en_preparacion: {
    texto: 'Está listo para retirar',
    ocupado: 'Marcando…',
    icono: Check,
    hacer: marcarPreparado,
    aviso: (id) => `Pedido #${id} listo: ya lo puede retirar un repartidor.`,
  },
}

// pedidoId y estado salen de la venta. alAvanzar se llama cuando el paso se hizo, y también cuando el
// backend lo rechazó: un 409 casi siempre quiere decir que el pedido ya cambió (el cliente lo canceló,
// o se tocó desde otra pestaña), y recargar es lo que muestra lo que hay. Un pedido que no está en
// ninguno de los tres estados no lleva botón.
export default function AccionPedidoComercio({ pedidoId, estado, alAvanzar, className = 'boton boton-primario' }) {
  const avisar = useAvisos()
  const [procesando, setProcesando] = useState(false)
  const accion = ACCIONES[estado]

  if (!accion) {
    return null
  }

  async function avanzar() {
    setProcesando(true)

    try {
      await accion.hacer(pedidoId)
      avisar(accion.aviso(pedidoId))
    } catch (error) {
      avisar(error.message, 'error')
    } finally {
      setProcesando(false)
      alAvanzar()
    }
  }

  const Icono = accion.icono

  return (
    <button type="button" className={className} disabled={procesando} onClick={avanzar}>
      {procesando ? accion.ocupado : <><Icono size={18} /> {accion.texto}</>}
    </button>
  )
}
