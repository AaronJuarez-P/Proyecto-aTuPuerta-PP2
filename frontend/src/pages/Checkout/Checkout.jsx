import { useState } from 'react'
import { Link } from 'react-router'
import { Banknote, Check, CreditCard, Lock, MapPin, ShoppingCart, Store, Wallet } from 'lucide-react'
import { cotizarEnvio } from '../../api/carrito'
import { Cargando, IlustracionVacia, MensajeError } from '../../components/Comunes/Comunes'
import { useCarrito } from '../../context/carrito'
import { useCarga } from '../../hooks/useCarga'
import { ESTADOS_PEDIDO } from '../../utils/estados'
import { formatearDistancia, formatearMinutos, formatearPrecio, plural } from '../../utils/formato'
import './Checkout.css'

// Cómo puede pagar el cliente (pedidos.metodo_pago en el backend). La tarjeta y MercadoPago
// se pagan online, desde el detalle del pedido; el efectivo se paga al recibirlo, y por eso
// el pedido le llega directo al comercio, sin esperar ningún pago.
const OPCIONES_PAGO = [
  {
    valor: 'tarjeta_credito',
    icono: CreditCard,
    titulo: 'Tarjeta de crédito',
    detalle: 'Online, con MercadoPago. Los datos de tu tarjeta los carga MercadoPago, no ATuPuerta.',
  },
  {
    valor: 'mercadopago',
    icono: Wallet,
    titulo: 'MercadoPago',
    detalle: 'Dinero en cuenta, débito o crédito.',
  },
  {
    valor: 'efectivo',
    icono: Banknote,
    titulo: 'Efectivo al recibir',
    detalle: 'Le pagás al repartidor cuando te lo entrega. El pedido le llega al comercio apenas confirmás.',
  },
]

// La propina que se le puede dejar al repartidor, en pesos (0 = sin propina). El backend
// acepta cualquier entero de 0 a 10000: estas son las cuatro opciones que ofrece la pantalla.
const OPCIONES_PROPINA = [0, 300, 500, 1000]

// Confirmar el carrito (CU06). El backend crea un pedido por comercio. Con tarjeta o
// MercadoPago quedan en pago_espera y el pago (CU07) se hace después, desde el detalle de
// cada pedido; con efectivo salen directo al comercio, que lo tiene que aceptar.
export default function Checkout() {
  const { carrito, error, recargar, confirmar } = useCarrito()

  // null = la dirección del perfil. Si el cliente la cambia, vale solo para esta compra
  // (el backend la geocodifica pero no pisa la del perfil).
  const [direccion, setDireccion] = useState(null)
  const [metodoPago, setMetodoPago] = useState('tarjeta_credito')
  // Lo que se le deja de propina a CADA pedido de la compra: cada uno lo lleva un repartidor
  // distinto, y por eso el total de la propina es esto por la cantidad de pedidos
  const [propina, setPropina] = useState(0)
  // La dirección con la que se cotizó el envío (undefined = la del perfil). Cambia al salir
  // del campo y no en cada tecla: cada cotización es una cuenta en el backend.
  const [direccionCotizada, setDireccionCotizada] = useState(undefined)
  const [confirmando, setConfirmando] = useState(false)
  const [errorConfirmar, setErrorConfirmar] = useState(null)
  const [pedidosCreados, setPedidosCreados] = useState(null)

  const comercios = carrito?.comercios ?? []
  const direccionPerfil = carrito?.direccion_entrega_default ?? ''
  const direccionElegida = direccion ?? direccionPerfil
  const esOtraDireccion = direccionElegida.trim() !== direccionPerfil.trim()
  const direccionParaCotizar = esOtraDireccion && direccionElegida.trim() ? direccionElegida.trim() : undefined

  // El envío de cada pedido lo cotiza el backend con la misma cuenta que hace confirmar: lo
  // que se ve acá es lo que se cobra
  const comerciosDelCarrito = comercios.map((grupo) => grupo.comercio_id).join(',')
  const cotizacion = useCarga(
    () => (comerciosDelCarrito ? cotizarEnvio(direccionCotizada) : Promise.resolve(null)),
    [comerciosDelCarrito, direccionCotizada]
  )

  // Mientras recarga, si falla o si la dirección escrita todavía no se cotizó, los datos que
  // quedan son de otra cuenta: no se usan
  const envios = !cotizacion.cargando && !cotizacion.error && direccionCotizada === direccionParaCotizar
    ? cotizacion.datos
    : null
  const envioDe = (comercioId) => envios?.envios.find((candidato) => candidato.comercio_id === comercioId)
  const textoSinEnvio = cotizacion.cargando ? 'Calculando…' : 'Se calcula al confirmar'
  const propinaTotal = propina * comercios.length
  const totalAPagar = envios
    ? Number((Number(carrito.total_general) + envios.total_envio + propinaTotal).toFixed(2))
    : null

  function cotizarConLaDireccionEscrita() {
    setDireccionCotizada(direccionParaCotizar)
  }

  function usarLaDireccionDelPerfil() {
    setDireccion(null)
    setDireccionCotizada(undefined)
  }

  async function confirmarPedido(evento) {
    evento.preventDefault()
    setErrorConfirmar(null)

    if (!direccionElegida.trim()) {
      setErrorConfirmar(new Error('Completá la dirección de entrega.'))
      return
    }

    setConfirmando(true)

    try {
      const { pedidos } = await confirmar({
        direccionEntrega: esOtraDireccion ? direccionElegida.trim() : undefined,
        metodoPago,
        propina,
      })
      setPedidosCreados(pedidos)
      window.scrollTo(0, 0)
    } catch (errorConfirmacion) {
      setErrorConfirmar(errorConfirmacion)
    } finally {
      setConfirmando(false)
    }
  }

  if (pedidosCreados) {
    const varios = pedidosCreados.length > 1
    // Todos los pedidos de una confirmación se pagan igual
    const enEfectivo = pedidosCreados[0].metodo_pago === 'efectivo'

    return (
      <main className="checkout-page">
        <section className="order-success">
          <div className="success-icon"><Check size={40} /></div>

          <p className="eyebrow">{varios ? 'PEDIDOS CONFIRMADOS' : 'PEDIDO CONFIRMADO'}</p>
          <h1>
            {enEfectivo
              ? varios ? `¡Listo! Los comercios ya recibieron tus ${pedidosCreados.length} pedidos.` : '¡Listo! El comercio ya recibió tu pedido.'
              : varios ? `¡Listo! Armamos ${pedidosCreados.length} pedidos.` : '¡Listo! Tu pedido está hecho.'}
          </h1>

          {enEfectivo ? (
            <p>
              Falta que {varios ? 'cada comercio lo acepte' : 'el comercio lo acepte'} para empezar a prepararlo.
              Pagás en efectivo cuando te lo entreguen.{varios && ' Cada repartidor cobra el suyo.'}
            </p>
          ) : (
            <p>
              Falta el pago: {varios ? 'pagá cada pedido' : 'pagalo'} para que el comercio lo reciba y lo
              empiece a preparar. {varios && 'Son uno por comercio, porque cada uno prepara y despacha lo suyo.'}
            </p>
          )}

          <div className="success-status">
            <small>ESTADO ACTUAL</small>
            <span>{ESTADOS_PEDIDO[enEfectivo ? 'por_aceptar' : 'pago_espera'].etiqueta}</span>
          </div>

          <ul className="pedidos-creados">
            {pedidosCreados.map((pedido) => (
              <li key={pedido.pedidoId}>
                <div>
                  <strong>Pedido #{pedido.pedidoId} · {pedido.comercio}</strong>
                  <small>
                    Llega en unos {formatearMinutos(pedido.tiempo_estimado)} · {formatearDistancia(pedido.distancia_km)}
                    {pedido.propina > 0 && ` · con ${formatearPrecio(pedido.propina)} de propina`}
                  </small>
                </div>
                <span>{enEfectivo ? `Pagás ${formatearPrecio(pedido.total_a_pagar)}` : formatearPrecio(pedido.total_a_pagar)}</span>
                <Link className="boton boton-primario boton-chico" to={`/pedidos/${pedido.pedidoId}`}>
                  {enEfectivo ? 'Ver pedido' : 'Pagar'}
                </Link>
              </li>
            ))}
          </ul>

          <div className="success-actions">
            <Link to="/pedidos">Ver mis pedidos</Link>
            <Link to="/comercios" className="secondary-action">Seguir comprando</Link>
          </div>
        </section>
      </main>
    )
  }

  if (!carrito) {
    return (
      <main className="checkout-page">
        <div className="checkout-container">
          {error ? <MensajeError error={error} alReintentar={() => recargar().catch(() => {})} /> : <Cargando />}
        </div>
      </main>
    )
  }

  if (comercios.length === 0) {
    return (
      <main className="checkout-page">
        <section className="checkout-empty">
          <IlustracionVacia icono={ShoppingCart} />
          <p className="eyebrow">CHECKOUT</p>
          <h1>Tu carrito está vacío</h1>
          <p>Agregá algunos productos antes de continuar con tu pedido.</p>
          <Link to="/comercios">Explorar comercios</Link>
        </section>
      </main>
    )
  }

  const hayNoDisponibles = comercios.some((grupo) => grupo.items.some((item) => !item.disponible))
  const erroresDeItems = errorConfirmar?.datos?.errores ?? []
  // Lo que el backend rechaza y se arregla en el carrito: productos que ya no se pueden comprar, o un
  // comercio que cerró mientras tanto (el carrito lo avisa y deja sacar sus productos)
  const hayQueRevisarElCarrito = erroresDeItems.length > 0 || (errorConfirmar?.datos?.comercios_cerrados?.length ?? 0) > 0
  const enEfectivo = metodoPago === 'efectivo'

  return (
    <main className="checkout-page">
      <div className="checkout-container">
        <div className="checkout-title">
          <Link to="/carrito" className="back-link">
            Volver al carrito
          </Link>
          <p className="eyebrow">CHECKOUT</p>
          <h1>Finalizá tu pedido</h1>
          <p>Revisá la dirección, elegí cómo pagar y confirmá.</p>
        </div>

        <div className="checkout-layout">
          <form className="checkout-form" onSubmit={confirmarPedido}>
            <section className="checkout-card">
              <div className="card-heading">
                <span className="card-number">01</span>
                <div>
                  <h2>Datos de entrega</h2>
                  <p>¿Dónde querés recibir tu pedido?</p>
                </div>
              </div>

              <div className="form-fields">
                <div className="form-group">
                  <label htmlFor="direccion">Dirección de entrega</label>
                  <div className="input-wrapper">
                    <span className="input-icon"><MapPin size={18} /></span>
                    <input
                      id="direccion"
                      type="text"
                      value={direccionElegida}
                      onChange={(evento) => setDireccion(evento.target.value)}
                      onBlur={cotizarConLaDireccionEscrita}
                      placeholder="Calle, número y ciudad"
                      autoComplete="street-address"
                      maxLength={200}
                    />
                  </div>
                  <small className="input-help">
                    {esOtraDireccion ? (
                      <>
                        Es una entrega en otra dirección: vale solo para esta compra.{' '}
                        <button type="button" className="enlace-boton" onClick={usarLaDireccionDelPerfil}>
                          Usar la de mi perfil
                        </button>
                      </>
                    ) : (
                      'Es la dirección de tu perfil. Si la cambiás acá, vale solo para esta compra.'
                    )}
                  </small>
                </div>
              </div>
            </section>

            <section className="checkout-card">
              <div className="card-heading">
                <span className="card-number">02</span>
                <div>
                  <h2>Pago</h2>
                  <p>¿Cómo querés pagar?</p>
                </div>
              </div>

              <div className="payment-options">
                {OPCIONES_PAGO.map((opcion) => (
                  <label className="payment-option" key={opcion.valor}>
                    <input
                      type="radio"
                      name="metodoPago"
                      value={opcion.valor}
                      checked={metodoPago === opcion.valor}
                      onChange={() => setMetodoPago(opcion.valor)}
                    />
                    <span className="payment-icon"><opcion.icono size={20} /></span>
                    <span className="payment-content">
                      <strong>{opcion.titulo}</strong>
                      <small>{opcion.detalle}</small>
                    </span>
                  </label>
                ))}
              </div>

              <small className="input-help">
                {enEfectivo
                  ? `Al confirmar, ${comercios.length > 1 ? 'los pedidos les llegan' : 'el pedido le llega'} directo al ${comercios.length > 1 ? 'comercio de cada uno' : 'comercio'}, que lo tiene que aceptar. Pagás cuando te ${comercios.length > 1 ? 'los entregan' : 'lo entregan'}.`
                  : `Al confirmar, ${comercios.length > 1 ? 'cada pedido queda' : 'el pedido queda'} esperando el pago. Lo pagás desde el detalle del pedido y el comercio lo recibe apenas se acredita.`}
              </small>
            </section>

            <section className="checkout-card">
              <div className="card-heading">
                <span className="card-number">03</span>
                <div>
                  <h2>Propina para el repartidor</h2>
                  <p>Es opcional.</p>
                </div>
              </div>

              <div className="tip-options" role="radiogroup" aria-label="Propina para el repartidor">
                {OPCIONES_PROPINA.map((monto) => (
                  <label className="tip-option" key={monto}>
                    <input
                      type="radio"
                      name="propina"
                      value={monto}
                      checked={propina === monto}
                      onChange={() => setPropina(monto)}
                    />
                    <span>{monto === 0 ? 'Sin propina' : formatearPrecio(monto)}</span>
                  </label>
                ))}
              </div>

              <small className="input-help">
                Va entera para quien te lleva el pedido. Si tu compra tiene varios pedidos, es por cada uno.
              </small>
            </section>

            {errorConfirmar && (
              <div className="mensaje-error" role="alert">
                <div>
                  <p>{errorConfirmar.message}</p>
                  {erroresDeItems.length > 0 && (
                    <ul className="checkout-errores">
                      {erroresDeItems.map((item) => <li key={item.producto_id}>{item.mensaje}</li>)}
                    </ul>
                  )}
                </div>
                {hayQueRevisarElCarrito && (
                  <Link className="boton boton-secundario" to="/carrito">Revisar el carrito</Link>
                )}
              </div>
            )}

            {hayNoDisponibles && !errorConfirmar && (
              <p className="aviso-form aviso-form-error">
                Hay productos que ya no se pueden comprar. <Link to="/carrito">Revisá el carrito</Link> para continuar.
              </p>
            )}

            <button type="submit" className="confirm-order-button" disabled={confirmando || hayNoDisponibles}>
              {confirmando
                ? 'Confirmando…'
                : comercios.length > 1 ? `Confirmar ${comercios.length} pedidos` : 'Confirmar pedido'}
            </button>
          </form>

          <aside className="checkout-summary">
            <div className="summary-heading">
              <p className="eyebrow">TU PEDIDO</p>
              <h2>Resumen</h2>
            </div>

            {comercios.map((grupo) => {
              const envio = envioDe(grupo.comercio_id)

              return (
                <div className="summary-products" key={grupo.comercio_id}>
                  <p className="summary-comercio"><Store size={16} /> {grupo.comercio_nombre}</p>

                  {grupo.items.map((item) => (
                    <div className="summary-product" key={item.producto_id}>
                      <div className="summary-product-info">
                        <strong>{item.nombre}</strong>
                        <small>
                          {item.cantidad} × {formatearPrecio(item.precio_unitario)}
                        </small>
                      </div>
                      <strong>{formatearPrecio(item.subtotal)}</strong>
                    </div>
                  ))}

                  <div className="summary-product summary-envio">
                    <div className="summary-product-info">
                      <strong>Envío</strong>
                      {envio && (
                        <small>
                          {formatearDistancia(envio.distancia_km)} · {formatearMinutos(envio.tiempo_estimado)}
                        </small>
                      )}
                    </div>
                    <strong>{envio ? formatearPrecio(envio.costo_envio) : textoSinEnvio}</strong>
                  </div>
                </div>
              )
            })}

            <div className="summary-lineas">
              <div>
                <span>Productos</span>
                <span>{formatearPrecio(carrito.total_general)}</span>
              </div>
              <div>
                <span>Envío{comercios.length > 1 ? ` (${comercios.length} pedidos)` : ''}</span>
                <span>{envios ? formatearPrecio(envios.total_envio) : textoSinEnvio}</span>
              </div>
              {propina > 0 && (
                <div>
                  <span>Propina{comercios.length > 1 ? ` (${comercios.length} pedidos)` : ''}</span>
                  <span>{formatearPrecio(propinaTotal)}</span>
                </div>
              )}
            </div>

            <div className="summary-total">
              <span>{totalAPagar === null ? 'Total' : 'Total a pagar'}</span>
              <strong>{formatearPrecio(totalAPagar ?? carrito.total_general)}</strong>
            </div>

            <div className="summary-note">
              <Lock size={14} />
              <p>
                {plural(comercios.length, 'pedido')} · Tu dirección se usa solo para calcular la ruta y
                hacer la entrega.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </main>
  )
}
