import { useId } from 'react'
import { Star } from 'lucide-react'
import { plural } from '../../utils/formato'
import './Estrellas.css'

const ESTRELLAS = [1, 2, 3, 4, 5]

// "4,6": un decimal y con coma, como se escribe en Argentina
const formatoPromedio = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

// Las estrellas de una calificación.
//
// - valor: el promedio, o el puntaje de una calificación suelta. null si todavía no hay.
// - cantidad: cuántas calificaciones componen el promedio. Con cantidad 0 (o sin valor) dice
//   "Nuevo". Sin cantidad es una calificación suelta, y no se muestra ni el número ni el conteo.
//
// Un promedio de 4,6 llena 4 estrellas y el 60% de la quinta. Las estrellas son decorativas
// (aria-hidden): el valor lo dice el aria-label del conjunto, por ejemplo "4,6 de 5 estrellas
// (23 calificaciones)".
export function Estrellas({ valor, cantidad, className = '' }) {
  if (valor === null || valor === undefined || cantidad === 0) {
    return <span className={`estrellas-nuevo ${className}`.trim()}>Nuevo</span>
  }

  const etiqueta = cantidad === undefined
    ? `${valor} de 5 estrellas`
    : `${formatoPromedio.format(valor)} de 5 estrellas (${plural(cantidad, 'calificación', 'calificaciones')})`

  return (
    <span className={`estrellas ${className}`.trim()} role="img" aria-label={etiqueta}>
      <span className="estrellas-iconos" aria-hidden="true">
        {ESTRELLAS.map((numero) => (
          <span className="estrella" key={numero}>
            <Star size={16} />
            <span className="estrella-llena" style={{ width: `${Math.min(1, Math.max(0, valor - (numero - 1))) * 100}%` }}>
              <Star size={16} fill="currentColor" />
            </span>
          </span>
        ))}
      </span>

      {cantidad !== undefined && (
        <span className="estrellas-texto" aria-hidden="true">
          <strong>{formatoPromedio.format(valor)}</strong> ({cantidad})
        </span>
      )}
    </span>
  )
}

// Para elegir de 1 a 5 estrellas. Son cinco radios de verdad, ocultos, con el ícono Star como
// etiqueta: se manejan con el teclado (Tab para entrar, las flechas para cambiar) y el lector
// de pantalla los lee como un grupo con su leyenda.
//
// - valor: el elegido (0 o null: ninguno). alCambiar(n) recibe el número de estrellas.
// - alLimpiar: si se pasa, aparece "Quitar" cuando hay una elegida (para lo opcional: no hay
//   forma de destildar un radio).
export function SelectorEstrellas({ valor, alCambiar, leyenda, alLimpiar, deshabilitado = false }) {
  const nombre = useId()
  const elegido = valor ?? 0

  return (
    <fieldset className="selector-estrellas" disabled={deshabilitado}>
      <legend>{leyenda}</legend>

      <div className="selector-estrellas-opciones">
        {ESTRELLAS.map((numero) => (
          <label key={numero} className={numero <= elegido ? 'llena' : ''}>
            <input
              type="radio"
              name={nombre}
              value={numero}
              checked={elegido === numero}
              onChange={() => alCambiar(numero)}
            />
            <Star size={30} fill={numero <= elegido ? 'currentColor' : 'none'} />
            <span className="texto-oculto">{plural(numero, 'estrella')}</span>
          </label>
        ))}

        {alLimpiar && elegido > 0 && (
          <button type="button" className="selector-estrellas-quitar" onClick={alLimpiar}>
            Quitar
          </button>
        )}
      </div>
    </fieldset>
  )
}
