import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Inbox, Motorbike, Package, ReceiptText, ShoppingBasket } from 'lucide-react'
import { listarVentas, obtenerPerfilComercio, obtenerVenta } from '../../api/comercio'
import AccionPedidoComercio from '../../components/AccionPedidoComercio/AccionPedidoComercio'
import { Cargando, EstadoBadge, EstadoVacio, MensajeError, Paginacion } from '../../components/Comunes/Comunes'
import { Estrellas } from '../../components/Estrellas/Estrellas'
import { useSesion } from '../../context/sesion'
import { useCarga } from '../../hooks/useCarga'
import { ESTADOS_PEDIDO } from '../../utils/estados'
import { formatearFecha, formatearHora, formatearPrecio, plural } from '../../utils/formato'
import './ComercioAdmin.css'

// Los pedidos le llegan al comercio cuando el cliente paga. No hay socket para el
// comercio (las salas son por pedido), así que la bandeja se vuelve a mirar sola.
const ACTUALIZAR_CADA_MS = 30000

// Lo que el backend considera una venta: un pedido sin pagar todavía no lo es
const ESTADOS_VENTA = ['por_aceptar', 'aceptado', 'en_preparacion', 'preparado', 'en_camino', 'entregado', 'cancelado']

// El comercio atiende cada pedido en tres pasos (ver AccionPedidoComercio), y tiene dos bandejas
// de trabajo: los nuevos, que tiene que aceptar, y los que ya aceptó, que tiene que preparar
const ESTADOS_NUEVOS = ['por_aceptar']
const ESTADOS_A_PREPARAR = ['aceptado', 'en_preparacion']

const PESTANAS = [
  { clave: 'nuevos', texto: 'Nuevos' },
  { clave: 'preparar', texto: 'Para preparar' },
  { clave: 'en-curso', texto: 'En curso' },
  { clave: 'ventas', texto: 'Ventas' },
]

// Los pedidos en esos estados, con sus productos (el listado de ventas no los trae). Los más viejos
// primero: se atienden en el orden en que llegaron.
async function cargarBandeja(estados) {
  const listas = await Promise.all(estados.map((estado) => listarVentas({ estado, limite: 50 })))
  const detalles = await Promise.all(
    listas.flatMap((lista) => lista.ventas).map((venta) => obtenerVenta(venta.id).then((datos) => datos.venta))
  )

  return detalles.sort((a, b) => a.id - b.id)
}

export default function ComercioAdmin() {
  const { usuario } = useSesion()
  const [parametros, setParametros] = useSearchParams()
  const pestana = PESTANAS.some((p) => p.clave === parametros.get('ver')) ? parametros.get('ver') : 'nuevos'

  // Las bandejas se cargan acá y no en su pestaña: el contador de la pestaña las necesita
  const nuevos = useCarga(() => cargarBandeja(ESTADOS_NUEVOS), [])
  const aPreparar = useCarga(() => cargarBandeja(ESTADOS_A_PREPARAR), [])

  const { recargar: recargarNuevos } = nuevos
  const { recargar: recargarAPreparar } = aPreparar

  // El promedio y cuántas calificaciones le dejaron los clientes: sale del perfil del comercio.
  // Si no se puede cargar, la tarjeta no aparece: no es lo que viene a hacer a este panel.
  const perfil = useCarga(() => obtenerPerfilComercio(), [])
  const comercio = perfil.datos?.comercio

  useEffect(() => {
    const intervalo = setInterval(() => {
      recargarNuevos()
      recargarAPreparar()
    }, ACTUALIZAR_CADA_MS)
    return () => clearInterval(intervalo)
  }, [recargarNuevos, recargarAPreparar])

  // Al avanzar un pedido cambia de bandeja (de nuevos a para preparar): se vuelven a mirar las dos
  const alAvanzar = () => {
    recargarNuevos()
    recargarAPreparar()
  }

  const cantidadNuevos = nuevos.datos?.length ?? 0
  const cantidadAPreparar = aPreparar.datos?.length ?? 0

  return (
    <main className="comercio-admin-page">
      <section className="comercio-admin-container">
        <div className="comercio-admin-header">
          <div>
            <p className="comercio-admin-label">Panel de comercio</p>
            <h1>{usuario.nombre}</h1>
            <p>Aceptá los pedidos que te llegan, prepará los que aceptaste y seguí tus ventas.</p>
          </div>

          <div className="comercio-admin-acciones">
            <div className="pedidos-count">
              <strong>{cantidadNuevos}</strong>
              <span>por aceptar</span>
            </div>
            <div className="pedidos-count">
              <strong>{cantidadAPreparar}</strong>
              <span>por preparar</span>
            </div>
            <Link className="boton boton-secundario" to="/comercio/productos">
              <Package size={18} /> Mis productos
            </Link>
          </div>
        </div>

        {comercio?.calificacion && (
          <section className="comercio-calificacion-card" aria-label="Tu calificación">
            <div className="comercio-calificacion-info">
              <span className="comercio-calificacion-etiqueta">Tu calificación</span>
              <Estrellas valor={comercio.calificacion.promedio} cantidad={comercio.calificacion.cantidad} />
            </div>

            {/* Las opiniones con comentario están en la página pública del comercio */}
            <Link className="boton boton-secundario boton-chico" to={`/comercios/${comercio.id}#opiniones`}>
              Ver opiniones
            </Link>
          </section>
        )}

        <div className="pestanas" role="tablist" aria-label="Secciones del panel">
          {PESTANAS.map(({ clave, texto }) => (
            <button
              key={clave}
              type="button"
              role="tab"
              aria-selected={pestana === clave}
              className={`pestana ${pestana === clave ? 'activa' : ''}`}
              onClick={() => setParametros(clave === 'nuevos' ? {} : { ver: clave })}
            >
              {texto}
              {clave === 'nuevos' && cantidadNuevos > 0 && <span className="pestana-contador">{cantidadNuevos}</span>}
              {clave === 'preparar' && cantidadAPreparar > 0 && <span className="pestana-contador">{cantidadAPreparar}</span>}
            </button>
          ))}
        </div>

        {pestana === 'nuevos' && (
          <Bandeja
            bandeja={nuevos}
            alAvanzar={alAvanzar}
            textoCargando="Buscando pedidos nuevos…"
            vacio={{
              icono: Inbox,
              titulo: 'No hay pedidos nuevos',
              texto: 'Cuando un cliente pague un pedido (o lo pida en efectivo), aparece acá para que lo aceptes. La lista se actualiza sola.',
            }}
          />
        )}
        {pestana === 'preparar' && (
          <Bandeja
            bandeja={aPreparar}
            alAvanzar={alAvanzar}
            textoCargando="Buscando pedidos para preparar…"
            vacio={{
              icono: ShoppingBasket,
              titulo: 'No hay pedidos para preparar',
              texto: 'Acá aparecen los pedidos que aceptaste. Empezá a prepararlos y marcalos listos cuando los tengas. La lista se actualiza sola.',
            }}
          />
        )}
        {pestana === 'en-curso' && <EnCurso />}
        {pestana === 'ventas' && <Ventas />}
      </section>
    </main>
  )
}

// Una bandeja de trabajo: los pedidos con sus productos y el botón del paso que toca. Sirve para
// "Nuevos" y para "Para preparar", que solo cambian de qué estados traen y qué dicen cuando están vacías.
function Bandeja({ bandeja, alAvanzar, textoCargando, vacio }) {
  if (bandeja.cargando && !bandeja.datos) {
    return <Cargando texto={textoCargando} />
  }

  if (bandeja.error && !bandeja.datos) {
    return <MensajeError error={bandeja.error} alReintentar={bandeja.recargar} />
  }

  if (bandeja.datos.length === 0) {
    return (
      <EstadoVacio icono={vacio.icono} titulo={vacio.titulo}>
        {vacio.texto}
      </EstadoVacio>
    )
  }

  return (
    <div className="pedidos-admin-list">
      {bandeja.datos.map((venta) => (
        <article className="pedido-admin-card" key={venta.id}>
          <div className="pedido-admin-top">
            <div>
              <span className="pedido-admin-label">Pedido</span>
              <h2>#{venta.id}</h2>
              {/* created_at y no updated_at: este cambia con cada paso del comercio */}
              <p>Pedido a las {formatearHora(venta.created_at)} · {formatearFecha(venta.created_at, { conHora: false })}</p>
            </div>
            <EstadoBadge estado={venta.estado} />
          </div>

          <div className="pedido-admin-content">
            <div className="pedido-admin-info">
              <h3>Productos del pedido</h3>
              <div className="admin-products">
                {venta.items.map((item) => (
                  <div className="admin-product" key={item.producto_id}>
                    <span className="admin-product-icon">{item.cantidad}×</span>
                    <div>
                      <strong>{item.nombre}</strong>
                      <span>{formatearPrecio(item.precio_unit)} c/u</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <aside className="pedido-admin-details">
              <div>
                <span>Cliente</span>
                <strong>{venta.cliente}</strong>
              </div>
              <div className="admin-total">
                <span>Total</span>
                <strong>{formatearPrecio(venta.total)}</strong>
              </div>
            </aside>
          </div>

          <div className="pedido-admin-actions">
            <Link className="boton boton-secundario" to={`/comercio/ventas/${venta.id}`}>
              Ver detalle
            </Link>
            <AccionPedidoComercio
              pedidoId={venta.id}
              estado={venta.estado}
              alAvanzar={alAvanzar}
              className="admin-next-button"
            />
          </div>
        </article>
      ))}
    </div>
  )
}

// Lo que ya salió de la cocina: esperando repartidor o en camino
function EnCurso() {
  const { datos, cargando, error, recargar } = useCarga(async () => {
    const [preparados, enCamino] = await Promise.all([
      listarVentas({ estado: 'preparado', limite: 50 }),
      listarVentas({ estado: 'en_camino', limite: 50 }),
    ])
    return [...preparados.ventas, ...enCamino.ventas]
  }, [])

  useEffect(() => {
    const intervalo = setInterval(recargar, ACTUALIZAR_CADA_MS)
    return () => clearInterval(intervalo)
  }, [recargar])

  if (cargando && !datos) {
    return <Cargando />
  }

  if (error && !datos) {
    return <MensajeError error={error} alReintentar={recargar} />
  }

  if (datos.length === 0) {
    return (
      <EstadoVacio icono={Motorbike} titulo="No hay pedidos en curso">
        Acá aparecen los pedidos listos que esperan a un repartidor y los que ya van en camino.
      </EstadoVacio>
    )
  }

  return (
    <div className="tabla-contenedor">
      <table className="tabla">
        <thead>
          <tr>
            <th>Pedido</th>
            <th>Cliente</th>
            <th>Productos</th>
            <th>Total</th>
            <th>Estado</th>
            <th>Repartidor</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {datos.map((venta) => (
            <tr key={venta.id}>
              <td>#{venta.id}</td>
              <td>{venta.cliente}</td>
              <td>{venta.cantidad_productos}</td>
              <td>{formatearPrecio(venta.total)}</td>
              <td><EstadoBadge estado={venta.estado} /></td>
              <td>{venta.repartidor ?? 'Esperando repartidor'}</td>
              <td><Link to={`/comercio/ventas/${venta.id}`}>Ver</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Historial de ventas con su resumen (CU17)
function Ventas() {
  const [filtros, setFiltros] = useState({ estado: '', desde: '', hasta: '' })
  const [pagina, setPagina] = useState(1)

  const { datos, cargando, error, recargar } = useCarga(
    () => listarVentas({ ...filtros, pagina, limite: 15 }),
    [filtros.estado, filtros.desde, filtros.hasta, pagina]
  )

  function cambiarFiltro(campo, valor) {
    setFiltros((actuales) => ({ ...actuales, [campo]: valor }))
    setPagina(1)
  }

  const resumen = datos?.resumen

  return (
    <>
      <div className="barra-filtros">
        <div className="campo-form">
          <label htmlFor="filtro-estado">Estado</label>
          <select id="filtro-estado" value={filtros.estado} onChange={(evento) => cambiarFiltro('estado', evento.target.value)}>
            <option value="">Todos</option>
            {ESTADOS_VENTA.map((estado) => (
              <option key={estado} value={estado}>{ESTADOS_PEDIDO[estado].etiqueta}</option>
            ))}
          </select>
        </div>

        <div className="campo-form">
          <label htmlFor="filtro-desde">Desde</label>
          <input id="filtro-desde" type="date" value={filtros.desde} onChange={(evento) => cambiarFiltro('desde', evento.target.value)} />
        </div>

        <div className="campo-form">
          <label htmlFor="filtro-hasta">Hasta</label>
          <input id="filtro-hasta" type="date" value={filtros.hasta} onChange={(evento) => cambiarFiltro('hasta', evento.target.value)} />
        </div>

        {(filtros.estado || filtros.desde || filtros.hasta) && (
          <button type="button" className="boton boton-secundario" onClick={() => { setFiltros({ estado: '', desde: '', hasta: '' }); setPagina(1) }}>
            Limpiar filtros
          </button>
        )}
      </div>

      <MensajeError error={error} alReintentar={recargar} />

      {resumen && (
        <div className="tablero">
          <div className="tablero-dato"><span>Pedidos</span><strong>{resumen.pedidos}</strong></div>
          <div className="tablero-dato"><span>Entregados</span><strong>{resumen.entregados}</strong></div>
          <div className="tablero-dato"><span>En curso</span><strong>{resumen.en_curso}</strong></div>
          <div className="tablero-dato"><span>Cancelados</span><strong>{resumen.cancelados}</strong></div>
          <div className="tablero-dato"><span>Total vendido</span><strong>{formatearPrecio(resumen.total_vendido)}</strong></div>
          <div className="tablero-dato"><span>Ticket promedio</span><strong>{formatearPrecio(resumen.ticket_promedio)}</strong></div>
        </div>
      )}

      {cargando && !datos ? (
        <Cargando texto="Cargando ventas…" />
      ) : datos?.ventas.length === 0 ? (
        <EstadoVacio icono={ReceiptText} titulo="No hay ventas con estos filtros">
          Una venta es un pedido pagado o en efectivo: los que esperan un pago online todavía no aparecen.
        </EstadoVacio>
      ) : datos && (
        <div className="tabla-contenedor">
          <table className="tabla">
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Productos</th>
                <th>Total</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {datos.ventas.map((venta) => (
                <tr key={venta.id}>
                  <td>#{venta.id}</td>
                  <td>{formatearFecha(venta.created_at)}</td>
                  <td>{venta.cliente}</td>
                  <td>{plural(venta.cantidad_productos, 'unidad', 'unidades')}</td>
                  <td>{formatearPrecio(venta.total)}</td>
                  <td><EstadoBadge estado={venta.estado} /></td>
                  <td><Link to={`/comercio/ventas/${venta.id}`}>Ver</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Paginacion paginacion={datos?.paginacion} alCambiar={setPagina} />
    </>
  )
}
