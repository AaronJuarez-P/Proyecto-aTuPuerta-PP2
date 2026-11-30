import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Banknote, Check, CreditCard, MapPin, Motorbike, Package, Repeat, Store, Timer, X } from 'lucide-react'
import {
  cancelarMiPedido,
  iniciarPago,
  obtenerMiPedido,
  obtenerSeguimiento,
  repetirPedido,
  simularPago,
} from '../../api/pedidos'
import { LARGO_MAXIMO_COMENTARIO, calificarPedido } from '../../api/calificaciones'
import { seguirPedidoEnVivo } from '../../api/tiempoReal'
import { Cargando, EstadoBadge, MensajeError, MiniaturaRubro, Modal } from '../../components/Comunes/Comunes'
import { Estrellas, SelectorEstrellas } from '../../components/Estrellas/Estrellas'
import FormularioReclamo from '../../components/FormularioReclamo/FormularioReclamo'
import MapaSeguimiento from '../../components/MapaSeguimiento/MapaSeguimiento'
import { useAvisos } from '../../context/avisos'
import { useCarrito } from '../../context/carrito'
import { useCarga } from '../../hooks/useCarga'
import { useCuentaRegresiva } from '../../hooks/useCuentaRegresiva'
import {
  ESTADOS_CON_PLAZO_PARA_CANCELAR,
  ESTADOS_PEDIDO,
  ESTADOS_TERMINALES,
  METODOS_PAGO,
  RECORRIDO_PEDIDO,
  VEHICULOS,
} from '../../utils/estados'
import {
  formatearCuentaRegresiva,
  formatearDistancia,
  formatearFecha,
  formatearHora,
  formatearMinutos,
  formatearPrecio,
} from '../../utils/formato'
import { urlImagen } from '../../utils/imagenes'
import './Pedido.css'

// Estados en los que el endpoint de seguimiento tiene algo para mostrar en el mapa
const CON_SEGUIMIENTO = ['por_aceptar', 'aceptado', 'en_preparacion', 'preparado', 'en_camino', 'entregado']

// Lo que se agrega al aviso de "pagás en efectivo", según cómo va el pedido en el comercio
const AVISO_EFECTIVO = {
  por_aceptar: ' Falta que el comercio lo acepte.',
  aceptado: ' El comercio lo aceptó y va a empezar a prepararlo.',
  en_preparacion: ' El comercio ya lo está preparando.',
  preparado: ' El comercio ya lo tiene listo.',
}

const TEXTO_VUELTA_DE_PAGO = {
  approved: 'MercadoPago aprobó el pago. Estamos esperando la confirmación: el estado se actualiza solo.',
  pending: 'El pago quedó pendiente en MercadoPago. Cuando se acredite, el estado se actualiza solo.',
  in_process: 'El pago quedó pendiente en MercadoPago. Cuando se acredite, el estado se actualiza solo.',
  rejected: 'MercadoPago rechazó el pago.',
}

// Un ping nuevo del repartidor. Pueden llegar desordenados (el que recalculó la ruta
// tarda más), así que el id de la ubicación decide cuál es el último.
function aplicarPing(seguimiento, { ubicacion, eta, ruta, retirado }) {
  if (!seguimiento) {
    return seguimiento
  }

  if (seguimiento.ubicacion?.id && ubicacion.id <= seguimiento.ubicacion.id) {
    return seguimiento
  }

  return {
    ...seguimiento,
    ubicacion: { ...ubicacion, registrado_en: new Date().toISOString() },
    eta: eta ?? seguimiento.eta,
    // null cuando no hubo refresco: se conserva la polilínea anterior
    ruta: ruta ? { ...seguimiento.ruta, ...ruta } : seguimiento.ruta,
    retirado: retirado ?? seguimiento.retirado,
  }
}

// recorrido: los pasos que tiene este pedido. Uno en efectivo no pasa por pago_espera.
function LineaDeTiempo({ estado, recorrido }) {
  if (estado === 'cancelado') {
    return null
  }

  const actual = recorrido.indexOf(estado)

  return (
    <ol className="linea-tiempo" aria-label="Estado del pedido">
      {recorrido.map((paso, indice) => (
        <li
          key={paso}
          className={indice < actual ? 'hecho' : indice === actual ? 'actual' : ''}
          aria-current={indice === actual ? 'step' : undefined}
        >
          <span className="linea-tiempo-punto" aria-hidden="true">{indice < actual ? <Check size={16} /> : indice + 1}</span>
          <span>{ESTADOS_PEDIDO[paso].etiqueta}</span>
        </li>
      ))}
    </ol>
  )
}

export default function Pedido() {
  const { id } = useParams()
  const [parametros] = useSearchParams()
  const vueltaDePago = parametros.get('pago')
  const navigate = useNavigate()
  const avisar = useAvisos()
  const { recargar: recargarCarrito } = useCarrito()

  const detalle = useCarga(() => obtenerMiPedido(id), [id])
  const pedido = detalle.datos?.pedido
  const estado = pedido?.estado
  const activo = Boolean(estado) && !ESTADOS_TERMINALES.includes(estado)

  // Cuánto le queda para cancelar un pedido en preparación. Cuenta desde los segundos que da el
  // backend (no desde la hora del navegador) y vuelve a arrancar con cada recarga del detalle.
  // Va acá arriba porque un hook no puede ir después de los return de más abajo.
  const segundosParaCancelar = useCuentaRegresiva(pedido?.segundos_para_cancelar)

  const seguimiento = useCarga(
    () => (CON_SEGUIMIENTO.includes(estado) ? obtenerSeguimiento(id) : Promise.resolve(null)),
    [id, estado]
  )

  const [enVivo, setEnVivo] = useState(false)
  const [pago, setPago] = useState({ procesando: false, simulador: false, error: null })
  const [modal, setModal] = useState(null)
  const [procesando, setProcesando] = useState(false)

  const { recargar: recargarDetalle } = detalle
  const { recargar: recargarSeguimiento, setDatos: setSeguimiento } = seguimiento

  // El primer ping se pide de nuevo por REST: mientras el repartidor no había mandado
  // ninguno, el backend no incluía el destino ni el ETA, y el mensaje era "todavía no
  // compartió su ubicación". Los siguientes se aplican acá, sin ir al servidor.
  const alMoverse = useEffectEvent((evento) => {
    if (!seguimiento.datos?.ubicacion || !seguimiento.datos?.destino) {
      recargarSeguimiento()
      return
    }

    setSeguimiento((actual) => aplicarPing(actual, evento))
  })

  const alCambiarEstado = useEffectEvent(() => recargarDetalle())

  // Canal en vivo mientras el pedido no terminó: el pago aprobado, el repartidor
  // asignado, cada movimiento y la entrega llegan sin refrescar la página
  useEffect(() => {
    if (!activo) {
      return
    }

    const cortar = seguirPedidoEnVivo(id, {
      alConectar: () => setEnVivo(true),
      alError: () => setEnVivo(false),
      alCambiarEstado: () => alCambiarEstado(),
      alMoverse: (evento) => alMoverse(evento),
    })

    return () => {
      cortar()
      setEnVivo(false)
    }
  }, [id, activo])

  const cerrarModal = useCallback(() => setModal(null), [])

  async function pagar() {
    setPago({ procesando: true, simulador: false, error: null })

    try {
      const respuesta = await iniciarPago(id)

      if (respuesta.modo === 'sandbox') {
        window.location.assign(respuesta.url_pago)
        return
      }

      // MP_MODO=mock: no hay MercadoPago de verdad, el resultado se elige a mano
      setPago({ procesando: false, simulador: true, error: null })
    } catch (error) {
      setPago({ procesando: false, simulador: false, error })
    }
  }

  async function simular(resultado) {
    setPago((actual) => ({ ...actual, procesando: true, error: null }))

    try {
      const respuesta = await simularPago(id, resultado)
      const aprobado = respuesta.resultado === 'aprobado'

      avisar(
        aprobado
          ? '¡Pago aprobado! El pedido ya le llegó al comercio: falta que lo acepte.'
          : 'El pago fue rechazado: el pedido se canceló y el stock volvió al comercio.',
        aprobado ? 'exito' : 'error'
      )
      setPago({ procesando: false, simulador: false, error: null })
      recargarDetalle()
    } catch (error) {
      setPago((actual) => ({ ...actual, procesando: false, error }))
    }
  }

  async function cancelar() {
    setProcesando(true)

    try {
      const respuesta = await cancelarMiPedido(id)
      // Si ya lo había pagado, el aviso dice cuánto se le devuelve (lo gestiona el equipo)
      avisar(respuesta.reembolso_manual ? respuesta.mensaje : 'Cancelaste el pedido.')
      setModal(null)
      recargarDetalle()
    } catch (error) {
      avisar(error.message, 'error')
      // Lo más probable es que se haya vencido el plazo, o que una repartidora lo haya tomado
      // mientras tanto: el detalle recargado ya no ofrece cancelar, y el modal no tiene sentido
      setModal(null)
      recargarDetalle()
    } finally {
      setProcesando(false)
    }
  }

  async function repetir() {
    setProcesando(true)

    try {
      const resultado = await repetirPedido(id)
      await recargarCarrito().catch(() => {})
      setModal({ tipo: 'repetido', resultado })
    } catch (error) {
      if (error.datos?.omitidos) {
        setModal({ tipo: 'repetido', resultado: { agregados: [], omitidos: error.datos.omitidos, mensaje: error.message } })
      } else {
        avisar(error.message, 'error')
      }
    } finally {
      setProcesando(false)
    }
  }

  if (detalle.error && !pedido) {
    const noEsSuyo = detalle.error.codigo === 403 || detalle.error.codigo === 404

    return (
      <main className="pedido-page">
        <section className="pedido-container pedido-not-found">
          <h1>{noEsSuyo ? 'Pedido no encontrado' : 'No se pudo cargar el pedido'}</h1>
          <p>{detalle.error.message}</p>
          <Link to="/pedidos" className="pedido-button">Volver a mis pedidos</Link>
        </section>
      </main>
    )
  }

  if (!pedido) {
    return (
      <main className="pedido-page">
        <section className="pedido-container"><Cargando texto="Cargando el pedido…" /></section>
      </main>
    )
  }

  const datosSeguimiento = seguimiento.datos

  // Un pedido en efectivo no espera ningun pago: sale directo a preparacion y se cobra al
  // entregarlo (el pago de MercadoPago no existe para el)
  const esEfectivo = pedido.metodo_pago === 'efectivo'
  const recorrido = esEfectivo ? RECORRIDO_PEDIDO.slice(1) : RECORRIDO_PEDIDO
  const conTarjeta = pedido.metodo_pago === 'tarjeta_credito'
  const medioOnline = conTarjeta ? 'tarjeta de crédito' : 'MercadoPago'

  return (
    <main className="pedido-page">
      <section className="pedido-container">
        <Link to="/pedidos" className="pedido-back">Volver a mis pedidos</Link>

        <div className="pedido-header">
          <div>
            <p className="pedido-label">Pedido #{pedido.id}</p>
            <h1>{pedido.comercio}</h1>
            <p className="pedido-date">Realizado el {formatearFecha(pedido.created_at)}</p>
          </div>

          <div className="pedido-estado-actual">
            <EstadoBadge estado={estado} />
            {activo && (
              <span className={`en-vivo ${enVivo ? 'conectado' : ''}`}>
                {enVivo ? 'En vivo' : 'Conectando…'}
              </span>
            )}
          </div>
        </div>

        <LineaDeTiempo estado={estado} recorrido={recorrido} />

        {vueltaDePago && estado === 'pago_espera' && TEXTO_VUELTA_DE_PAGO[vueltaDePago] && (
          <p className="aviso-form aviso-form-info pedido-aviso">{TEXTO_VUELTA_DE_PAGO[vueltaDePago]}</p>
        )}

        {estado === 'pago_espera' && (
          <section className="pedido-card pedido-accion">
            <h2>Falta el pago</h2>
            <p>
              Pagá {formatearPrecio(pedido.total_a_pagar)} con {medioOnline} para que {pedido.comercio} reciba
              tu pedido y lo empiece a preparar. Hasta que lo pagues, el stock queda reservado para vos.
            </p>

            <MensajeError error={pago.error} />

            {pago.simulador ? (
              <div className="simulador-pago">
                <p>
                  <strong>Modo de prueba.</strong> El backend tiene MercadoPago simulado
                  (<code>MP_MODO=mock</code>): elegí cómo sale el pago{conTarjeta ? ' con tarjeta' : ''}.
                </p>
                <div className="acciones">
                  <button type="button" className="boton boton-primario" disabled={pago.procesando} onClick={() => simular('approved')}>
                    <Check size={18} /> Aprobar el pago
                  </button>
                  <button type="button" className="boton boton-peligro" disabled={pago.procesando} onClick={() => simular('rejected')}>
                    <X size={18} /> Rechazar el pago
                  </button>
                </div>
              </div>
            ) : (
              <div className="acciones">
                <button type="button" className="boton boton-primario" disabled={pago.procesando} onClick={pagar}>
                  {pago.procesando ? 'Abriendo MercadoPago…' : <><CreditCard size={18} /> Pagar {formatearPrecio(pedido.total_a_pagar)} con {medioOnline}</>}
                </button>
                <button type="button" className="boton boton-secundario" onClick={() => setModal({ tipo: 'cancelar' })}>
                  Cancelar pedido
                </button>
              </div>
            )}
          </section>
        )}

        {/* Ya pagado (o en efectivo) y en manos del comercio (por aceptar, aceptado o en preparación): el
            cliente todavía se puede arrepentir mientras ninguna repartidora lo tome. La cuenta sale de los
            segundos que da el backend y corre desde que el pedido le llegó al comercio; al llegar a 0 la
            tarjeta desaparece, y si una repartidora lo toma, se_puede_cancelar pasa a false */}
        {ESTADOS_CON_PLAZO_PARA_CANCELAR.includes(estado) && pedido.se_puede_cancelar && segundosParaCancelar > 0 && (
          <section className="pedido-card pedido-accion pedido-arrepentimiento">
            <h2><Timer size={20} /> ¿Te arrepentiste?</h2>
            <p>
              Podés cancelarlo durante{' '}
              <strong className="cuenta-regresiva">{formatearCuentaRegresiva(segundosParaCancelar)}</strong>{' '}
              más, mientras ningún repartidor lo tome.
            </p>
            <div className="acciones">
              <button type="button" className="boton boton-secundario" onClick={() => setModal({ tipo: 'cancelar' })}>
                Cancelar pedido
              </button>
            </div>
          </section>
        )}

        {esEfectivo && !ESTADOS_TERMINALES.includes(estado) && (
          <section className="pedido-card pedido-accion pedido-efectivo">
            <h2><Banknote size={20} /> Pagás en efectivo</h2>
            <p>
              Pagale {formatearPrecio(pedido.total_a_pagar)} al repartidor cuando te entregue el pedido.
              {AVISO_EFECTIVO[estado] ?? ''}
            </p>
          </section>
        )}

        {estado === 'en_camino' && pedido.codigo_entrega && (
          <section className="pedido-card codigo-entrega">
            <div>
              <h2>Tu código de entrega</h2>
              <p>Dáselo al repartidor cuando te entregue el pedido. Sin este código no puede confirmar la entrega.</p>
            </div>
            <strong aria-label={`Código ${pedido.codigo_entrega.split('').join(' ')}`}>{pedido.codigo_entrega}</strong>
          </section>
        )}

        {estado === 'cancelado' && (
          <section className="pedido-card pedido-cancelado">
            <h2>Pedido cancelado</h2>
            <p>{pedido.motivo_cancelacion || 'Este pedido se canceló.'}</p>
            {pedido.pago?.estado === 'aprobado' && (
              <p className="aviso-form aviso-form-info">
                El pago se había acreditado: la devolución del dinero la gestiona el equipo de ATuPuerta.
              </p>
            )}
          </section>
        )}

        {/* Entregado: se pide la opinión, o se muestra la que ya se mandó (no se edita) */}
        {pedido.se_puede_calificar && <TarjetaCalificar pedido={pedido} alCalificar={recargarDetalle} />}
        {estado === 'entregado' && pedido.calificacion && <CalificacionEnviada pedido={pedido} />}

        {CON_SEGUIMIENTO.includes(estado) && (
          <section className="pedido-card seguimiento">
            <div className="seguimiento-encabezado">
              <h2>Seguimiento</h2>
              {datosSeguimiento?.eta && (
                <p className="seguimiento-eta">
                  Llega cerca de las <strong>{formatearHora(datosSeguimiento.eta.hora_estimada)}</strong>
                  {' '}· en {formatearMinutos(datosSeguimiento.eta.minutos)}
                </p>
              )}
            </div>

            {seguimiento.cargando && !datosSeguimiento ? (
              <Cargando texto="Buscando al repartidor…" />
            ) : (
              <>
                <p className="seguimiento-mensaje">{datosSeguimiento?.mensaje}</p>

                {datosSeguimiento?.repartidor && (
                  <p className="seguimiento-repartidor">
                    <Motorbike size={16} /> {datosSeguimiento.repartidor.nombre}
                    {datosSeguimiento.repartidor.tipo_vehiculo && ` · ${VEHICULOS[datosSeguimiento.repartidor.tipo_vehiculo] ?? datosSeguimiento.repartidor.tipo_vehiculo}`}
                    {datosSeguimiento.ubicacion?.registrado_en && ` · última posición a las ${formatearHora(datosSeguimiento.ubicacion.registrado_en)}`}
                  </p>
                )}

                <MapaSeguimiento
                  comercio={datosSeguimiento?.retirado ? null : datosSeguimiento?.pedido?.comercio}
                  destino={datosSeguimiento?.destino}
                  repartidor={datosSeguimiento?.ubicacion}
                  polilinea={datosSeguimiento?.ruta?.polilinea}
                  etiquetas={{
                    comercio: pedido.comercio,
                    destino: 'Tu dirección',
                    repartidor: datosSeguimiento?.repartidor?.nombre ?? 'Repartidor',
                  }}
                />
              </>
            )}
          </section>
        )}

        <div className="pedido-grid">
          <section className="pedido-card">
            <h2>Productos</h2>

            <div className="pedido-products">
              {pedido.items.map((item) => (
                <div className="pedido-product" key={item.producto_id}>
                  <MiniaturaRubro porDefecto={Package} src={urlImagen(item.imagen)} className="product-icon miniatura-chica" />
                  <div className="product-info">
                    <strong>{item.nombre}</strong>
                    <span>{item.cantidad} × {formatearPrecio(item.precio_unit)}</span>
                  </div>
                  <strong className="product-subtotal">{formatearPrecio(item.subtotal)}</strong>
                </div>
              ))}
            </div>

            {pedido.costo_envio > 0 && (
              <div className="pedido-envio">
                <span>Envío</span>
                <strong>{formatearPrecio(pedido.costo_envio)}</strong>
              </div>
            )}

            {/* Va entera para el repartidor. Mismo estilo que el envío: es otra línea que se suma al total */}
            {pedido.propina > 0 && (
              <div className="pedido-envio">
                <span>Propina para el repartidor</span>
                <strong>{formatearPrecio(pedido.propina)}</strong>
              </div>
            )}

            <div className="pedido-total">
              <span>Total</span>
              <strong>{formatearPrecio(pedido.total_a_pagar)}</strong>
            </div>
          </section>

          <aside className="pedido-side">
            <div className="pedido-card">
              <h2>Entrega</h2>
              <div className="detail-row">
                <span><MapPin size={14} /> Dirección</span>
                <strong>{pedido.direccion_entrega}</strong>
              </div>
              <div className="detail-row">
                <span><Store size={14} /> Sale de</span>
                <strong>{pedido.comercio} · {pedido.direccion_comercio}</strong>
              </div>
              <div className="detail-row">
                <span><Timer size={14} /> Estimado al comprar</span>
                <strong>{formatearMinutos(pedido.tiempo_estimado)} · {formatearDistancia(pedido.distancia_km)}</strong>
              </div>
              {pedido.repartidor && (
                <div className="detail-row">
                  <span><Motorbike size={14} /> Repartidor</span>
                  <strong>{pedido.repartidor}{pedido.tipo_vehiculo && ` · ${VEHICULOS[pedido.tipo_vehiculo] ?? pedido.tipo_vehiculo}`}</strong>
                </div>
              )}
            </div>

            <div className="pedido-card">
              <h2>Pago</h2>
              {pedido.pago ? (
                <>
                  <div className="detail-row">
                    <span>Estado</span>
                    <strong><EstadoBadge tipo={esEfectivo ? 'cobro' : 'pago'} estado={pedido.pago.estado} /></strong>
                  </div>
                  <div className="detail-row">
                    <span>Método</span>
                    <strong>{METODOS_PAGO[pedido.pago.metodo] ?? pedido.pago.metodo}</strong>
                  </div>
                  {pedido.pago.fecha_pago && (
                    <div className="detail-row">
                      <span>Fecha</span>
                      <strong>{formatearFecha(pedido.pago.fecha_pago)}</strong>
                    </div>
                  )}
                  {pedido.pago.motivo_rechazo && pedido.pago.estado !== 'aprobado' && (
                    <div className="detail-row">
                      <span>Motivo</span>
                      <strong>{pedido.pago.motivo_rechazo}</strong>
                    </div>
                  )}
                </>
              ) : (
                <p className="pedido-sin-pago">Todavía no hay ningún intento de pago.</p>
              )}
            </div>

            <div className="pedido-card pedido-mas-acciones">
              {ESTADOS_TERMINALES.includes(estado) && (
                <button type="button" className="boton boton-primario boton-bloque" disabled={procesando} onClick={repetir}>
                  <Repeat size={18} /> Volver a pedir lo mismo
                </button>
              )}
              <button
                type="button"
                className="boton boton-secundario boton-bloque"
                onClick={() => setModal({ tipo: 'reclamo' })}
              >
                ¿Tuviste un problema? Hacé un reclamo
              </button>
            </div>
          </aside>
        </div>
      </section>

      <Modal abierto={modal?.tipo === 'cancelar'} titulo="¿Cancelar el pedido?" alCerrar={cerrarModal}>
        <p className="modal-texto">
          {estado === 'pago_espera'
            ? 'Todavía no lo pagaste, así que se cancela sin costo y el stock vuelve al comercio.'
            : pedido.pago?.estado === 'aprobado'
              ? `Ya lo pagaste: te devolvemos ${formatearPrecio(pedido.total_a_pagar)}. La devolución la gestiona el equipo de ATuPuerta.`
              : 'No se te cobra nada.'}
        </p>
        <div className="acciones">
          <button type="button" className="boton boton-peligro" disabled={procesando} onClick={cancelar}>
            Sí, cancelar
          </button>
          <button type="button" className="boton boton-secundario" onClick={cerrarModal}>
            No, volver
          </button>
        </div>
      </Modal>

      <Modal abierto={modal?.tipo === 'repetido'} titulo="Volver a pedir" alCerrar={cerrarModal}>
        {modal?.tipo === 'repetido' && (
          <ResultadoRepetir resultado={modal.resultado} alIrAlCarrito={() => navigate('/carrito')} alCerrar={cerrarModal} />
        )}
      </Modal>

      <Modal abierto={modal?.tipo === 'reclamo'} titulo={`Reclamo sobre el pedido #${pedido.id}`} alCerrar={cerrarModal}>
        <FormularioReclamo pedidoId={pedido.id} alTerminar={cerrarModal} />
      </Modal>
    </main>
  )
}

// La tarjeta "¿Cómo te fue?" de un pedido entregado que todavía no se calificó. Al comercio es
// obligatoria; al repartidor y el comentario, opcionales. Una vez enviada no se edita: el
// detalle se recarga y en su lugar queda CalificacionEnviada.
function TarjetaCalificar({ pedido, alCalificar }) {
  const avisar = useAvisos()
  const [puntajeComercio, setPuntajeComercio] = useState(0)
  const [puntajeRepartidor, setPuntajeRepartidor] = useState(0)
  const [comentario, setComentario] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  // Elegir las estrellas es lo que corrige el aviso de "elegí cuántas estrellas": se va solo
  function elegirPuntajeComercio(puntaje) {
    setPuntajeComercio(puntaje)
    setError('')
  }

  async function enviar(evento) {
    evento.preventDefault()
    setError('')

    if (!puntajeComercio) {
      setError(`Elegí cuántas estrellas le das a ${pedido.comercio}.`)
      return
    }

    setEnviando(true)

    try {
      await calificarPedido(pedido.id, { puntajeComercio, puntajeRepartidor, comentario: comentario.trim() })
      avisar('¡Gracias por calificar!')
      alCalificar()
    } catch (errorCalificacion) {
      // 409: ya estaba calificado (por ejemplo, desde otra pestaña). Recargar muestra lo que quedó.
      if (errorCalificacion.codigo === 409) {
        avisar(errorCalificacion.message, 'error')
        alCalificar()
      }

      setError(errorCalificacion.message)
      setEnviando(false)
    }
  }

  return (
    <section className="pedido-card pedido-calificar">
      <h2>¿Cómo te fue?</h2>
      <p>Tu opinión ayuda a otros clientes y a {pedido.comercio} a mejorar.</p>

      <form className="formulario" onSubmit={enviar}>
        <SelectorEstrellas leyenda="Al comercio" valor={puntajeComercio} alCambiar={elegirPuntajeComercio} deshabilitado={enviando} />

        {pedido.repartidor && (
          <SelectorEstrellas
            leyenda={`A ${pedido.repartidor}, quien te lo llevó (opcional)`}
            valor={puntajeRepartidor}
            alCambiar={setPuntajeRepartidor}
            alLimpiar={() => setPuntajeRepartidor(0)}
            deshabilitado={enviando}
          />
        )}

        <div className="campo-form">
          <label htmlFor="comentario-calificacion">Comentario (opcional)</label>
          <textarea
            id="comentario-calificacion"
            value={comentario}
            onChange={(evento) => setComentario(evento.target.value)}
            placeholder="Contanos cómo estuvo el pedido. Lo van a poder leer otros clientes."
            maxLength={LARGO_MAXIMO_COMENTARIO}
            disabled={enviando}
          />
          <small>
            Es público y se firma con tu nombre y la inicial del apellido, nunca con tu correo.
            {' '}{comentario.length}/{LARGO_MAXIMO_COMENTARIO}
          </small>
        </div>

        {error && <p className="aviso-form aviso-form-error" role="alert">{error}</p>}

        <div className="acciones">
          <button type="submit" className="boton boton-primario" disabled={enviando}>
            {enviando ? 'Enviando…' : 'Enviar calificación'}
          </button>
        </div>
      </form>
    </section>
  )
}

// Lo que el cliente ya mandó, en el lugar de la tarjeta para calificar
function CalificacionEnviada({ pedido }) {
  const { calificacion } = pedido

  return (
    <section className="pedido-card pedido-calificacion">
      <h2>Tu calificación</h2>

      <div className="calificacion-fila">
        <span>{pedido.comercio}</span>
        <Estrellas valor={calificacion.puntaje_comercio} />
      </div>

      {calificacion.puntaje_repartidor && (
        <div className="calificacion-fila">
          <span>{pedido.repartidor ?? 'Repartidor'}</span>
          <Estrellas valor={calificacion.puntaje_repartidor} />
        </div>
      )}

      {calificacion.comentario && <blockquote className="calificacion-comentario">{calificacion.comentario}</blockquote>}

      {/* El guion y no un punto: la hora en 12 horas ya termina con "p. m." */}
      <p className="calificacion-fecha">Calificaste este pedido el {formatearFecha(calificacion.created_at)} — ¡Gracias por tu opinión!</p>
    </section>
  )
}

// Lo que dejó en el carrito "repetir pedido": el backend usa los precios de hoy y
// agrega lo que haya en stock
function ResultadoRepetir({ resultado, alIrAlCarrito, alCerrar }) {
  const { agregados = [], omitidos = [], mensaje } = resultado

  return (
    <div className="resultado-repetir">
      <p className="modal-texto">{mensaje}</p>

      {agregados.length > 0 && (
        <ul>
          {agregados.map((item) => (
            <li key={item.producto_id}>
              <Check size={16} /> {item.cantidad} × {item.nombre}
              {item.parcial && <small> (pediste {item.cantidad_pedida}, había menos stock)</small>}
              {item.precio_actual !== item.precio_anterior && (
                <small> · antes {formatearPrecio(item.precio_anterior)}, hoy {formatearPrecio(item.precio_actual)}</small>
              )}
            </li>
          ))}
        </ul>
      )}

      {omitidos.length > 0 && (
        <ul className="omitidos">
          {omitidos.map((item) => (
            <li key={item.producto_id}><X size={16} /> {item.nombre ?? `Producto #${item.producto_id}`}: {item.motivo}</li>
          ))}
        </ul>
      )}

      <div className="acciones">
        {agregados.length > 0 && (
          <button type="button" className="boton boton-primario" onClick={alIrAlCarrito}>
            Revisar el carrito
          </button>
        )}
        <button type="button" className="boton boton-secundario" onClick={alCerrar}>
          Cerrar
        </button>
      </div>
    </div>
  )
}
