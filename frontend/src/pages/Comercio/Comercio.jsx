import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { Clock, MapPin, Package, Plus, ShoppingCart } from 'lucide-react'
import { listarCalificacionesDeComercio } from '../../api/calificaciones'
import { listarProductosDeComercio, obtenerComercio } from '../../api/catalogo'
import BotonFavorito from '../../components/BotonFavorito/BotonFavorito'
import { Cargando, EstadoVacio, MensajeError, MiniaturaRubro, Paginacion } from '../../components/Comunes/Comunes'
import { Estrellas } from '../../components/Estrellas/Estrellas'
import { useAvisos } from '../../context/avisos'
import { useCarrito } from '../../context/carrito'
import { useSesion } from '../../context/sesion'
import { useCarga } from '../../hooks/useCarga'
import { useFavoritos } from '../../hooks/useFavoritos'
import { formatearFecha, formatearPrecio, plural } from '../../utils/formato'
import { resumenDeLaSemana, textoEnFrase } from '../../utils/horarios'
import { urlImagen } from '../../utils/imagenes'
import './Comercio.css'

const PRODUCTOS_POR_PAGINA = 24
const POCAS_UNIDADES = 5

// Las opiniones se muestran de a 5, y "Ver más" suma otras 5. El backend no devuelve más de 100.
const OPINIONES_POR_VEZ = 5
const OPINIONES_MAXIMAS = 100

// Un comercio sin calificaciones. También es lo que se usa si el backend todavía no manda la
// calificación (por ejemplo, uno que se dejó corriendo sin reiniciar después de actualizar): la
// página se ve sin estrellas en vez de romperse.
const SIN_CALIFICACIONES = { promedio: null, cantidad: 0 }

export default function Comercio() {
  const { id } = useParams()
  const [parametros, setParametros] = useSearchParams()
  const categoria = parametros.get('categoria') ?? ''
  const pagina = Number(parametros.get('pagina')) || 1

  const { usuario } = useSesion()
  const { carrito, cantidad: cantidadCarrito, agregar } = useCarrito()
  const avisar = useAvisos()
  const favoritos = useFavoritos()
  const navigate = useNavigate()
  const ubicacion = useLocation()
  const [agregando, setAgregando] = useState(null)

  const comercio = useCarga(() => obtenerComercio(id), [id])

  // Las categorías de los productos de este comercio, para los filtros
  const categorias = useCarga(async () => {
    const { productos } = await listarProductosDeComercio(id, { limite: 100 })
    return [...new Set(productos.map((producto) => producto.categoria))].sort((a, b) => a.localeCompare(b, 'es'))
  }, [id])

  const productos = useCarga(
    () => listarProductosDeComercio(id, { categoria, pagina, limite: PRODUCTOS_POR_PAGINA }),
    [id, categoria, pagina]
  )

  // Cuántas unidades de cada producto ya tiene el cliente en el carrito
  const enCarrito = new Map(
    (carrito?.comercios ?? []).flatMap((grupo) => grupo.items.map((item) => [item.producto_id, item.cantidad]))
  )

  async function manejarAgregar(producto) {
    if (!usuario) {
      avisar('Iniciá sesión como cliente para armar tu pedido.', 'info')
      navigate(`/login?volver=${encodeURIComponent(ubicacion.pathname + ubicacion.search)}`)
      return
    }

    if (usuario.rol !== 'cliente') {
      avisar('Para comprar tenés que entrar como cliente.', 'error')
      return
    }

    setAgregando(producto.id)

    try {
      await agregar(producto.id, 1)
      avisar(`Agregaste ${producto.nombre} al carrito.`)
    } catch (error) {
      avisar(error.message, 'error')
    } finally {
      setAgregando(null)
    }
  }

  function cambiarCategoria(nueva) {
    setParametros(nueva ? { categoria: nueva } : {})
  }

  if (comercio.error?.codigo === 404) {
    return (
      <main className="comercio-page">
        <section className="comercio-not-found">
          <h1>Comercio no encontrado</h1>
          <p>El comercio que buscás no existe o no está disponible en este momento.</p>
          <Link to="/comercios">Volver a comercios</Link>
        </section>
      </main>
    )
  }

  const datosComercio = comercio.datos?.comercio
  const calificacion = datosComercio?.calificacion ?? SIN_CALIFICACIONES
  // Las franjas de la semana. Igual que con la calificación: si el backend todavía no las manda,
  // la página se ve sin horario en vez de romperse.
  const horarios = datosComercio?.horarios ?? []
  const lista = productos.datos?.productos ?? []

  return (
    <main className="comercio-page">
      <section className="comercio-header">
        <Link to="/comercios" className="back-link">
          Volver a comercios
        </Link>

        {datosComercio ? (
          <div className="comercio-header-content">
            <MiniaturaRubro
              categoria={datosComercio.categoria}
              src={urlImagen(datosComercio.logo)}
              logo
              className="comercio-large-icon"
            />

            <div>
              <span className="comercio-category">{datosComercio.categoria}</span>

              <div className="comercio-titulo">
                <h1>{datosComercio.nombre}</h1>

                {favoritos.habilitado && (
                  <BotonFavorito
                    activo={favoritos.esFavorito(datosComercio.id)}
                    nombre={datosComercio.nombre}
                    alAlternar={() => favoritos.alternar(datosComercio)}
                  />
                )}
              </div>

              {/* Con calificaciones, las estrellas llevan a las opiniones que están más abajo */}
              {calificacion.cantidad > 0 ? (
                <a className="comercio-calificacion" href="#opiniones">
                  <Estrellas valor={calificacion.promedio} cantidad={calificacion.cantidad} />
                </a>
              ) : (
                <div className="comercio-calificacion">
                  <Estrellas valor={null} cantidad={0} />
                </div>
              )}

              <p><MapPin size={18} /> {datosComercio.direccion}</p>
              <p><Clock size={18} /> {datosComercio.horario_atencion}</p>

              {/* Solo si cargó franjas: sin ellas no es ni abierto ni cerrado y se le puede pedir siempre.
                  Cerrado se puede mirar y armar el carrito, pero no confirmar (lo dice el carrito). */}
              {typeof datosComercio.abierto_ahora === 'boolean' && (
                <div className={`comercio-horario ${datosComercio.abierto_ahora ? 'abierto' : 'cerrado'}`}>
                  {datosComercio.abierto_ahora ? (
                    <p className="comercio-horario-estado"><strong>{datosComercio.estado_horario}</strong></p>
                  ) : (
                    <p className="comercio-horario-estado" role="status">
                      <strong>Cerrado ahora</strong> · {textoEnFrase(datosComercio.estado_horario)}. Podés armar tu
                      carrito y confirmarlo cuando abra.
                    </p>
                  )}

                  <ul className="comercio-franjas" aria-label="Horario de la semana">
                    {resumenDeLaSemana(horarios).map(({ numero, nombre, texto }) => (
                      <li key={numero}><span>{nombre}</span> {texto}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="comercio-header-content">
            {comercio.error ? <MensajeError error={comercio.error} alReintentar={comercio.recargar} /> : <Cargando />}
          </div>
        )}
      </section>

      <section className="productos-section">
        <div className="productos-title">
          <div>
            <p className="eyebrow">PRODUCTOS</p>
            <h2>Lo que podés pedir</h2>
          </div>

          {cantidadCarrito > 0 && (
            <Link to="/carrito" className="cart-indicator">
              <ShoppingCart size={18} /> {plural(cantidadCarrito, 'producto')} en tu carrito · Ver carrito
            </Link>
          )}
        </div>

        {categorias.datos?.length > 1 && (
          <div className="chips" role="group" aria-label="Categorías de productos">
            <button type="button" className={`chip ${!categoria ? 'activo' : ''}`} onClick={() => cambiarCategoria('')}>
              Todo
            </button>
            {categorias.datos.map((nombre) => (
              <button
                type="button"
                key={nombre}
                className={`chip ${categoria === nombre ? 'activo' : ''}`}
                onClick={() => cambiarCategoria(nombre)}
              >
                {nombre}
              </button>
            ))}
          </div>
        )}

        <MensajeError error={productos.error} alReintentar={productos.recargar} />

        {productos.cargando && !productos.datos ? (
          <Cargando texto="Cargando productos…" />
        ) : lista.length === 0 && !productos.error ? (
          <EstadoVacio icono={Package} titulo="Todavía no hay productos">
            Este comercio no tiene productos cargados{categoria ? ' en esta categoría' : ''}.
          </EstadoVacio>
        ) : (
          <div className="productos-grid">
            {lista.map((producto) => {
              const stock = Number(producto.stock)
              const yaEnCarrito = enCarrito.get(producto.id) ?? 0
              const sinStock = stock <= 0 || yaEnCarrito >= stock

              return (
                <article className="producto-card" key={producto.id}>
                  <MiniaturaRubro
                    categoria={producto.categoria}
                    porDefecto={Package}
                    src={urlImagen(producto.imagen)}
                    className="producto-icon"
                  />

                  <div className="producto-info">
                    <span className="producto-categoria">{producto.categoria}</span>
                    <h3>{producto.nombre}</h3>
                    <p>{producto.descripcion || 'Sin descripción.'}</p>
                    <strong>{formatearPrecio(producto.precio)}</strong>

                    <p className="producto-stock">
                      {stock <= 0
                        ? 'Sin stock'
                        : stock <= POCAS_UNIDADES
                          ? `¡Quedan ${plural(stock, 'unidad', 'unidades')}!`
                          : `${stock} disponibles`}
                      {yaEnCarrito > 0 && ` · ${yaEnCarrito} en tu carrito`}
                    </p>

                    <button
                      type="button"
                      className="add-cart-button"
                      disabled={sinStock || agregando === producto.id}
                      onClick={() => manejarAgregar(producto)}
                    >
                      {agregando === producto.id
                        ? 'Agregando…'
                        : stock <= 0
                          ? 'Sin stock'
                          : yaEnCarrito >= stock
                            ? 'Ya tenés todo el stock'
                            : <><Plus size={18} /> Agregar al carrito</>}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        <Paginacion
          paginacion={productos.datos?.paginacion}
          alCambiar={(nueva) => setParametros({ ...(categoria && { categoria }), ...(nueva > 1 && { pagina: String(nueva) }) })}
        />
      </section>

      {datosComercio && <Opiniones comercioId={datosComercio.id} resumen={calificacion} />}
    </main>
  )
}

// Lo que dicen los clientes de este comercio: las calificaciones que traen comentario, las
// más nuevas primero, firmadas con "María G." (nunca el correo). Se piden de a 5: "Ver más"
// vuelve a pedir la lista con 5 más en vez de ir juntando páginas.
function Opiniones({ comercioId, resumen }) {
  const { hash } = useLocation()
  const seccion = useRef(null)
  const [cantidadPedida, setCantidadPedida] = useState(OPINIONES_POR_VEZ)

  const opiniones = useCarga(
    () => listarCalificacionesDeComercio(comercioId, { pagina: 1, limite: cantidadPedida }),
    [comercioId, cantidadPedida]
  )

  // "Ver opiniones" del panel del comercio llega con #opiniones. La sección recién existe
  // cuando carga el comercio, así que el navegador no alcanza a llevar hasta ella solo.
  const yaCargo = opiniones.datos !== null

  useEffect(() => {
    if (hash === '#opiniones' && yaCargo) {
      seccion.current?.scrollIntoView()
    }
  }, [hash, yaCargo])

  const lista = opiniones.datos?.calificaciones ?? []
  const total = opiniones.datos?.paginacion?.total ?? 0
  const hayMas = lista.length < total && cantidadPedida < OPINIONES_MAXIMAS

  return (
    <section className="opiniones-section" id="opiniones" aria-labelledby="titulo-opiniones" ref={seccion}>
      <div className="opiniones-titulo">
        <p className="eyebrow">OPINIONES</p>
        <h2 id="titulo-opiniones">Lo que dicen los clientes</h2>
        {resumen.cantidad > 0 && (
          <Estrellas valor={resumen.promedio} cantidad={resumen.cantidad} className="opiniones-resumen" />
        )}
      </div>

      <MensajeError error={opiniones.error} alReintentar={opiniones.recargar} />

      {opiniones.cargando && !opiniones.datos ? (
        <Cargando texto="Cargando las opiniones…" />
      ) : lista.length === 0 && !opiniones.error ? (
        <p className="opiniones-vacio">
          {resumen.cantidad > 0
            ? `${plural(resumen.cantidad, 'cliente calificó', 'clientes calificaron')} este comercio, pero todavía nadie dejó un comentario.`
            : 'Todavía no tiene calificaciones. Cuando un cliente califique un pedido entregado, su opinión aparece acá.'}
        </p>
      ) : (
        <div className="opiniones-lista">
          {lista.map((opinion, indice) => (
            <article className="opinion" key={`${opinion.created_at}-${indice}`}>
              <div className="opinion-encabezado">
                <Estrellas valor={opinion.puntaje} />
                <span className="opinion-autor">{opinion.autor}</span>
                <time className="opinion-fecha" dateTime={opinion.created_at}>
                  {formatearFecha(opinion.created_at, { conHora: false })}
                </time>
              </div>
              <p>{opinion.comentario}</p>
            </article>
          ))}
        </div>
      )}

      {hayMas && (
        <div className="opiniones-mas">
          <button
            type="button"
            className="boton boton-secundario"
            disabled={opiniones.cargando}
            onClick={() => setCantidadPedida((actual) => actual + OPINIONES_POR_VEZ)}
          >
            Ver más opiniones
          </button>
        </div>
      )}
    </section>
  )
}
