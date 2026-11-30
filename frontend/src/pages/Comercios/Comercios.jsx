import { Link, useSearchParams } from 'react-router'
import { Clock, DoorOpen, Heart, MapPin, Package, Search, Star, Store } from 'lucide-react'
import { buscarProductos, listarComercios } from '../../api/catalogo'
import { listarFavoritos } from '../../api/favoritos'
import BotonFavorito from '../../components/BotonFavorito/BotonFavorito'
import { Cargando, EstadoVacio, IconoRubro, MensajeError, MiniaturaRubro, Paginacion } from '../../components/Comunes/Comunes'
import { Estrellas } from '../../components/Estrellas/Estrellas'
import { useCarga } from '../../hooks/useCarga'
import { useFavoritos } from '../../hooks/useFavoritos'
import { formatearPrecio, plural } from '../../utils/formato'
import { urlImagen } from '../../utils/imagenes'
import './Comercios.css'

const COMERCIOS_POR_PAGINA = 12

// El chip "4 o más" filtra por calificacion_min=4. El backend acepta de 1 a 5, pero la pantalla
// ofrece uno solo: es el corte que más se usa en las apps de delivery.
const CALIFICACION_MINIMA = 4

// Los filtros viven en la URL (?categoria=&buscar=&favoritos=1&calificacion_min=4&abiertos=1&
// orden=nombre&pagina=): así la landing puede linkear directo a un rubro y el botón "atrás" del
// navegador vuelve al filtro anterior. El orden por defecto, "recomendados", no se escribe en la URL.
export default function Comercios() {
  const [parametros, setParametros] = useSearchParams()
  const categoria = parametros.get('categoria') ?? ''
  const buscar = parametros.get('buscar') ?? ''
  const soloFavoritos = parametros.get('favoritos') === '1'
  const soloBuenas = parametros.get('calificacion_min') === String(CALIFICACION_MINIMA)
  const soloAbiertos = parametros.get('abiertos') === '1'
  const orden = parametros.get('orden') === 'nombre' ? 'nombre' : 'recomendados'
  const pagina = Number(parametros.get('pagina')) || 1

  const favoritos = useFavoritos()

  // Las categorías salen de los comercios que existen, no de una lista fija
  const categorias = useCarga(async () => {
    const { comercios } = await listarComercios({ limite: 100 })
    return [...new Set(comercios.map((comercio) => comercio.categoria))].sort((a, b) => a.localeCompare(b, 'es'))
  }, [])

  // Con el chip "Favoritos" la grilla sale de los favoritos del cliente, con los mismos
  // filtros. Sin sesión de cliente no hay nada que pedir.
  const comercios = useCarga(() => {
    const filtros = {
      categoria,
      buscar,
      orden,
      calificacion_min: soloBuenas ? CALIFICACION_MINIMA : '',
      abiertos: soloAbiertos ? 1 : '',
      pagina,
      limite: COMERCIOS_POR_PAGINA,
    }

    if (!soloFavoritos) {
      return listarComercios(filtros)
    }

    return favoritos.habilitado ? listarFavoritos(filtros) : Promise.resolve(null)
  }, [soloFavoritos, favoritos.habilitado, categoria, buscar, orden, soloBuenas, soloAbiertos, pagina])

  // CU04: el mismo texto también busca productos, de cualquier comercio. En la lista de
  // favoritos no: ahí el texto solo filtra los comercios guardados.
  const productos = useCarga(
    () => (buscar && !soloFavoritos ? buscarProductos({ buscar, limite: 8 }) : Promise.resolve(null)),
    [buscar, soloFavoritos]
  )

  function cambiarFiltros(cambios) {
    const siguientes = {
      categoria,
      buscar,
      favoritos: soloFavoritos ? '1' : '',
      calificacion_min: soloBuenas ? String(CALIFICACION_MINIMA) : '',
      abiertos: soloAbiertos ? '1' : '',
      orden: orden === 'nombre' ? 'nombre' : '',
      ...cambios,
    }
    const limpios = Object.fromEntries(Object.entries(siguientes).filter(([, valor]) => valor))
    setParametros(limpios)
  }

  // En la lista de favoritos, sacar un comercio lo tiene que hacer desaparecer
  async function alternarFavorito(comercio) {
    const guardado = await favoritos.alternar(comercio)

    if (soloFavoritos && guardado === false) {
      comercios.recargar()
    }
  }

  function manejarBusqueda(evento) {
    evento.preventDefault()
    const texto = String(new FormData(evento.currentTarget).get('buscar') ?? '')
    cambiarFiltros({ buscar: texto.trim(), pagina: undefined })
  }

  // El orden no es un filtro: es cómo se prefiere ver la lista, y "Sacar los filtros" lo deja
  function limpiarFiltros() {
    setParametros(orden === 'nombre' ? { orden: 'nombre' } : {})
  }

  // ?favoritos=1 sin ser cliente: no hay favoritos que mostrar, y se invita a entrar
  const pideFavoritosSinSesion = soloFavoritos && !favoritos.habilitado
  // Solo los favoritos, sin otro filtro: si no hay ninguno es porque no guardó ninguno
  const soloFavoritosSinMas = soloFavoritos && !categoria && !buscar && !soloBuenas && !soloAbiertos
  const lista = comercios.datos?.comercios ?? []
  const total = comercios.datos?.paginacion?.total ?? 0
  const productosEncontrados = productos.datos?.productos ?? []

  return (
    <main className="comercios-page">
      <section className="comercios-hero">
        <div className="comercios-hero-content">
          <p className="eyebrow">COMERCIOS LOCALES</p>

          <h1>
            Comprá en tu barrio,
            <br />
            <em>desde casa.</em>
          </h1>

          <p>Encontrá comercios de tu zona y pedí lo que necesitás sin complicaciones.</p>

          {/* key: si la búsqueda cambia desde la URL (atrás, un link), el campo se reinicia con ella */}
          <form className="comercios-search" role="search" onSubmit={manejarBusqueda} key={buscar}>
            <Search size={20} />
            <input
              type="search"
              name="buscar"
              placeholder="Buscar comercios o productos..."
              defaultValue={buscar}
              aria-label="Buscar comercios o productos"
            />
            <button type="submit">Buscar</button>
          </form>
        </div>
      </section>

      <section className="comercios-content">
        {categorias.datos?.length > 0 && (
          <>
            <div className="category-filters" role="group" aria-label="Rubros">
              <button
                type="button"
                className={!categoria ? 'active' : ''}
                onClick={() => cambiarFiltros({ categoria: '', pagina: undefined })}
              >
                Todos
              </button>

              {categorias.datos.map((nombre) => (
                <button
                  type="button"
                  key={nombre}
                  className={categoria === nombre ? 'active' : ''}
                  onClick={() => cambiarFiltros({ categoria: nombre, pagina: undefined })}
                >
                  <IconoRubro categoria={nombre} size={16} /> {nombre}
                </button>
              ))}
            </div>

            {/* Cómo se ordena y qué se filtra, debajo de los rubros. También viven en la URL. */}
            <div className="category-filters category-filters-ultima" role="group" aria-label="Orden y filtros">
              <div className="orden-catalogo">
                <label htmlFor="orden-catalogo">Ordenar por</label>
                <select
                  id="orden-catalogo"
                  value={orden}
                  onChange={(evento) => cambiarFiltros({ orden: evento.target.value === 'nombre' ? 'nombre' : '', pagina: undefined })}
                >
                  <option value="recomendados">Recomendados</option>
                  <option value="nombre">Nombre (A-Z)</option>
                </select>
              </div>

              {/* Solo los que tienen horario cargado y están abiertos ahora: sin horario no se sabe */}
              <button
                type="button"
                className={soloAbiertos ? 'active' : ''}
                aria-pressed={soloAbiertos}
                onClick={() => cambiarFiltros({ abiertos: soloAbiertos ? '' : '1', pagina: undefined })}
              >
                <DoorOpen size={16} /> Abiertos ahora
              </button>

              {/* "4 o más" sobre el promedio de verdad: lo explica el texto para lectores de pantalla */}
              <button
                type="button"
                className={soloBuenas ? 'active' : ''}
                aria-pressed={soloBuenas}
                onClick={() => cambiarFiltros({
                  calificacion_min: soloBuenas ? '' : String(CALIFICACION_MINIMA),
                  pagina: undefined,
                })}
              >
                <Star size={16} /> {CALIFICACION_MINIMA} o más<span className="texto-oculto"> estrellas</span>
              </button>

              {/* Solo para clientes: son los únicos que tienen favoritos */}
              {favoritos.habilitado && (
                <button
                  type="button"
                  className={soloFavoritos ? 'active' : ''}
                  aria-pressed={soloFavoritos}
                  onClick={() => cambiarFiltros({ favoritos: soloFavoritos ? '' : '1', pagina: undefined })}
                >
                  <Heart size={16} /> Favoritos
                </button>
              )}
            </div>
          </>
        )}

        {buscar && !soloFavoritos && productosEncontrados.length > 0 && (
          <section className="productos-encontrados" aria-labelledby="titulo-productos">
            <div className="comercios-header">
              <div>
                <p className="eyebrow">PRODUCTOS</p>
                <h2 id="titulo-productos">Productos con “{buscar}”</h2>
              </div>
              <span className="comercios-count">
                {plural(productos.datos.paginacion.total, 'producto')}
              </span>
            </div>

            <div className="productos-encontrados-lista">
              {productosEncontrados.map((producto) => (
                <Link
                  key={producto.id}
                  className="producto-encontrado"
                  to={`/comercios/${producto.comercio_id}`}
                >
                  <MiniaturaRubro
                    categoria={producto.categoria}
                    porDefecto={Package}
                    src={urlImagen(producto.imagen)}
                    className="producto-encontrado-icono miniatura-chica"
                  />
                  <span className="producto-encontrado-info">
                    <strong>{producto.nombre}</strong>
                    <small>en {producto.comercio_nombre}</small>
                  </span>
                  <span className="producto-encontrado-precio">{formatearPrecio(producto.precio)}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <div className="comercios-header">
          <div>
            <p className="eyebrow">{soloFavoritos ? 'TUS FAVORITOS' : 'CERCA TUYO'}</p>
            <h2>{categoria || (soloFavoritos ? 'Comercios guardados' : 'Comercios disponibles')}</h2>
          </div>

          {comercios.datos && <span className="comercios-count">{plural(total, 'comercio')}</span>}
        </div>

        <MensajeError error={comercios.error} alReintentar={comercios.recargar} />

        {pideFavoritosSinSesion ? (
          <EstadoVacio
            icono={Heart}
            titulo="Tus favoritos"
            accion={
              <div className="acciones">
                <Link className="boton boton-primario" to={`/login?volver=${encodeURIComponent('/comercios?favoritos=1')}`}>
                  Iniciar sesión
                </Link>
                <button type="button" className="boton boton-secundario" onClick={limpiarFiltros}>
                  Ver todos los comercios
                </button>
              </div>
            }
          >
            Iniciá sesión como cliente para ver tus favoritos
          </EstadoVacio>
        ) : comercios.cargando && !comercios.datos ? (
          <Cargando texto="Buscando comercios…" />
        ) : lista.length === 0 && !comercios.error ? (
          <EstadoVacio
            icono={soloFavoritos ? Heart : Store}
            titulo={soloFavoritosSinMas ? 'Sin favoritos todavía' : 'No encontramos comercios'}
            accion={
              (categoria || buscar || soloFavoritos || soloBuenas || soloAbiertos) && (
                <button type="button" className="boton boton-secundario" onClick={limpiarFiltros}>
                  {soloFavoritosSinMas ? 'Ver todos los comercios' : 'Sacar los filtros'}
                </button>
              )
            }
          >
            {soloFavoritosSinMas
              ? 'Todavía no guardaste comercios. Tocá el corazón de uno para tenerlo a mano.'
              : soloAbiertos
                ? 'Ahora no hay comercios abiertos con esos filtros. Probá más tarde o sacá los filtros.'
                : buscar || categoria || soloBuenas
                  ? 'Probá con otra búsqueda o sacá los filtros.'
                  : 'Todavía no hay comercios activos en la plataforma.'}
          </EstadoVacio>
        ) : (
          <div className="comercios-grid">
            {lista.map((comercio) => (
              <article className="comercio-card" key={comercio.id}>
                {favoritos.habilitado && (
                  <BotonFavorito
                    className="comercio-favorito"
                    activo={favoritos.esFavorito(comercio.id)}
                    nombre={comercio.nombre}
                    alAlternar={() => alternarFavorito(comercio)}
                  />
                )}

                <MiniaturaRubro categoria={comercio.categoria} src={urlImagen(comercio.logo)} logo className="comercio-icon" />

                <div className="comercio-info">
                  <span className="comercio-category">{comercio.categoria}</span>
                  <h3>{comercio.nombre}</h3>
                  <Estrellas
                    className="comercio-estrellas"
                    valor={comercio.calificacion_promedio}
                    cantidad={comercio.calificacion_cantidad}
                  />

                  {/* Solo si cargó horario: sin franjas el comercio no es ni abierto ni cerrado. El texto
                      lo arma el backend ("Abierto · cierra a las 20:00" o "Abre mañana a las 09:00") */}
                  {typeof comercio.abierto_ahora === 'boolean' && (
                    <span className={`comercio-estado-horario ${comercio.abierto_ahora ? 'abierto' : 'cerrado'}`}>
                      {comercio.abierto_ahora ? comercio.estado_horario : `Cerrado · ${comercio.estado_horario}`}
                    </span>
                  )}

                  <p>
                    <MapPin size={16} /> {comercio.direccion}
                    <br />
                    <Clock size={16} /> {comercio.horario_atencion}
                  </p>

                  <Link className="comercio-button" to={`/comercios/${comercio.id}`}>
                    Ver comercio
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}

        <Paginacion
          paginacion={comercios.datos?.paginacion}
          alCambiar={(nueva) => cambiarFiltros({ pagina: nueva > 1 ? String(nueva) : undefined })}
        />
      </section>
    </main>
  )
}
