import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { guardarMiHorario, obtenerMiHorario } from '../../api/comercio'
import { useAvisos } from '../../context/avisos'
import { useCarga } from '../../hooks/useCarga'
import { DIAS_SEMANA, MAXIMO_FRANJAS_POR_DIA } from '../../utils/horarios'
import { Cargando, MensajeError } from '../Comunes/Comunes'
import './EditorHorario.css'

// <input type="time"> no sabe decir 24:00: el máximo es 23:59 y la medianoche es 00:00. Por eso un
// cierre de 24:00 (el del backend) se muestra como 00:00, y un cierre de 00:00 se manda como 24:00.
// Una franja nunca cierra a las 00:00 del mismo día que abre (no tendría duración), así que 00:00
// como cierre solo puede querer decir medianoche.
const aValorDelCampo = (hora) => (hora === '24:00' ? '00:00' : hora)
const aHoraDelBackend = (cierra) => (cierra === '00:00' ? '24:00' : cierra)

// Las franjas por día que se editan: { 1: [{ abre, cierra }], ..., 7: [] }
function diasDesdeFranjas(franjas) {
  return Object.fromEntries(
    DIAS_SEMANA.map(({ numero }) => [
      numero,
      franjas
        .filter((franja) => franja.dia === numero)
        .map((franja) => ({ abre: franja.abre, cierra: aValorDelCampo(franja.cierra) })),
    ])
  )
}

// Lo que se manda: una lista plana de { dia, abre, cierra }
function franjasDesdeDias(dias) {
  return DIAS_SEMANA.flatMap(({ numero }) =>
    dias[numero].map((franja) => ({ dia: numero, abre: franja.abre, cierra: aHoraDelBackend(franja.cierra) }))
  )
}

// La tarjeta "Horario de atención" del perfil del comercio: un renglón por día, que está "Cerrado" o
// tiene una o dos franjas. Guarda el horario entero con "Guardar horario". El estado de arriba
// ("Ahora: Abierto · cierra a las 20:00") lo calcula el backend con la hora de Argentina.
export default function EditorHorario() {
  const horario = useCarga(() => obtenerMiHorario(), [])

  if (!horario.datos) {
    return horario.error ? <MensajeError error={horario.error} alReintentar={horario.recargar} /> : <Cargando />
  }

  return (
    // La clave reinicia el borrador cuando llega un horario nuevo del backend (al guardar)
    <FormularioDeHorario
      key={JSON.stringify(horario.datos.franjas)}
      franjas={horario.datos.franjas}
      estado={horario.datos.estado}
      alGuardar={(respuesta) => horario.setDatos({ franjas: respuesta.franjas, estado: respuesta.estado })}
    />
  )
}

function FormularioDeHorario({ franjas, estado, alGuardar }) {
  const avisar = useAvisos()
  const [dias, setDias] = useState(() => diasDesdeFranjas(franjas))
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const hayCambios = JSON.stringify(franjasDesdeDias(dias)) !== JSON.stringify(franjas)

  function cambiarFranja(dia, indice, campo, valor) {
    setDias((actual) => ({
      ...actual,
      [dia]: actual[dia].map((franja, i) => (i === indice ? { ...franja, [campo]: valor } : franja)),
    }))
  }

  function agregarFranja(dia) {
    // Una propuesta razonable: la mañana, o la tarde si ya hay una. Se cambia con los campos.
    const propuesta = dias[dia].length === 0 ? { abre: '09:00', cierra: '13:00' } : { abre: '17:00', cierra: '21:00' }
    setDias((actual) => ({ ...actual, [dia]: [...actual[dia], propuesta] }))
  }

  function quitarFranja(dia, indice) {
    setDias((actual) => ({ ...actual, [dia]: actual[dia].filter((_, i) => i !== indice) }))
  }

  async function guardar(evento) {
    evento.preventDefault()
    setError('')

    const incompleta = DIAS_SEMANA.find(({ numero }) => dias[numero].some((franja) => !franja.abre || !franja.cierra))

    if (incompleta) {
      setError(`Completá la hora de apertura y de cierre de cada franja del ${incompleta.nombre.toLowerCase()}, o quitala.`)
      return
    }

    setGuardando(true)

    try {
      const respuesta = await guardarMiHorario(franjasDesdeDias(dias))
      avisar('Guardaste el horario.')
      alGuardar(respuesta)
    } catch (errorGuardar) {
      setError(errorGuardar.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form className="editor-horario formulario" onSubmit={guardar}>
      <p className="editor-horario-estado">
        {estado.texto ? (
          <>Ahora: <strong className={estado.abierto ? 'abierto' : 'cerrado'}>{estado.texto}</strong></>
        ) : (
          'Todavía no cargaste ninguna franja: los clientes te pueden pedir a cualquier hora.'
        )}
      </p>

      <p className="texto-apagado">
        El texto de &quot;Mi comercio&quot; es el que leen los clientes; este horario decide si te pueden pedir.
        Fuera de horario te pueden ver y dejar productos en el carrito, pero no confirmar el pedido. Para cerrar
        a la medianoche, poné 00:00.
      </p>

      <ul className="editor-horario-dias">
        {DIAS_SEMANA.map(({ numero, nombre }) => (
          <li className="editor-horario-dia" key={numero}>
            <span className="editor-horario-nombre">{nombre}</span>

            <div className="editor-horario-franjas">
              {dias[numero].length === 0 ? (
                <span className="editor-horario-cerrado">Cerrado</span>
              ) : (
                dias[numero].map((franja, indice) => (
                  <div className="editor-horario-franja" key={indice}>
                    <label>
                      <span>Abre</span>
                      <input
                        type="time"
                        value={franja.abre}
                        onChange={(evento) => cambiarFranja(numero, indice, 'abre', evento.target.value)}
                        aria-label={`${nombre}, franja ${indice + 1}: abre`}
                        required
                      />
                    </label>
                    <label>
                      <span>Cierra</span>
                      <input
                        type="time"
                        value={franja.cierra}
                        onChange={(evento) => cambiarFranja(numero, indice, 'cierra', evento.target.value)}
                        aria-label={`${nombre}, franja ${indice + 1}: cierra`}
                        required
                      />
                    </label>
                    <button
                      type="button"
                      className="editor-horario-quitar"
                      aria-label={`Quitar la franja ${indice + 1} del ${nombre.toLowerCase()}`}
                      onClick={() => quitarFranja(numero, indice)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))
              )}
            </div>

            {dias[numero].length < MAXIMO_FRANJAS_POR_DIA && (
              <button type="button" className="boton boton-secundario boton-chico" onClick={() => agregarFranja(numero)}>
                <Plus size={14} /> Agregar franja
              </button>
            )}
          </li>
        ))}
      </ul>

      {error && <p className="aviso-form aviso-form-error" role="alert">{error}</p>}

      <div className="acciones">
        <button type="submit" className="boton boton-primario" disabled={guardando || !hayCambios}>
          {guardando ? 'Guardando…' : 'Guardar horario'}
        </button>
      </div>
    </form>
  )
}
