import { Heart } from 'lucide-react'
import './BotonFavorito.css'

// El corazón para guardar un comercio en favoritos. Es un botón de dos estados: relleno si
// el comercio está guardado, solo el contorno si no. aria-pressed dice el estado a quien
// usa un lector de pantalla, y como el botón solo tiene un ícono lleva aria-label.
//
// Dónde va (arriba a la derecha de una tarjeta, junto al nombre del comercio) lo decide el
// CSS de cada página, con className.
export default function BotonFavorito({ activo, nombre, alAlternar, className = '' }) {
  return (
    <button
      type="button"
      className={`boton-favorito ${activo ? 'activo' : ''} ${className}`.trim()}
      aria-pressed={activo}
      aria-label={activo ? `Sacar ${nombre} de favoritos` : `Guardar ${nombre} en favoritos`}
      onClick={alAlternar}
    >
      <Heart size={20} fill={activo ? 'currentColor' : 'none'} />
    </button>
  )
}
