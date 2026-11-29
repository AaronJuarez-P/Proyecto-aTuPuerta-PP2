import { useEffect, useRef, useState } from 'react'
import { pedirCodigoRecuperacion, recuperarContrasena } from '../../api/auth'
import '../Comunes/Comunes.css'
import './RecuperarContrasena.css'

const LARGO_CODIGO = 6
const CONTRASENA_MINIMA = 8
const CONTRASENA_MAXIMA = 72

const enMinutos = (cantidad) => `${cantidad} ${cantidad === 1 ? 'minuto' : 'minutos'}`

// Recuperar la contraseña, en dos pasos: el correo de la cuenta y, con el código que llegó,
// la contraseña nueva.
//
// No tiene ruta propia. Lo muestra Login dentro de su tarjeta, igual que VerificarCorreo,
// y vive en un solo componente para que la espera entre códigos sobreviva a volver del
// paso del código al del correo.
//
// El backend contesta siempre lo mismo al pedir el código, exista la cuenta o no: por eso
// los textos dicen "si el correo corresponde a una cuenta". Y el código nunca viaja en la
// respuesta: llega por correo o, con EMAIL_MODO=mock, sale por la terminal del backend.
//
// alTerminar(email) se llama cuando la contraseña ya cambió. No se inicia sesión: la
// persona entra con la nueva, como cualquier otra vez.
export default function RecuperarContrasena({ emailInicial = '', alTerminar, alVolver }) {
  const [paso, setPaso] = useState('email')
  const [email, setEmail] = useState(emailInicial)
  // Lo que contestó el backend al pedir el último código ({ minutos_vigencia,
  // segundos_reenvio, modo_prueba }) y el correo al que se pidió
  const [envio, setEnvio] = useState(null)
  const [emailDelEnvio, setEmailDelEnvio] = useState('')
  const [codigo, setCodigo] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [aviso, setAviso] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const campoCodigo = useRef(null)

  // La espera para pedir otro código se guarda como el momento en que termina, no como
  // segundos que se van restando: el navegador frena los temporizadores de las pestañas
  // que no se ven, y justo acá la persona se va a otra a mirar el correo.
  const [esperaHasta, setEsperaHasta] = useState(0)
  const [ahora, setAhora] = useState(() => Date.now())

  const segundosDeEspera = Math.max(0, Math.ceil((esperaHasta - ahora) / 1000))
  const enEspera = segundosDeEspera > 0

  useEffect(() => {
    if (!enEspera) {
      return undefined
    }

    const reloj = setInterval(() => setAhora(Date.now()), 500)
    return () => clearInterval(reloj)
  }, [enEspera])

  function empezarEspera(segundos) {
    const desde = Date.now()
    setAhora(desde)
    setEsperaHasta(desde + segundos * 1000)
  }

  // Pide el código. Devuelve true si el backend lo aceptó. Sirve para el primer pedido y
  // para "Reenviar código", que es lo mismo: el backend contesta igual y, si todavía no
  // pasó la espera, no manda nada (el código anterior sigue valiendo).
  async function solicitarCodigo() {
    setAviso(null)
    setOcupado(true)

    try {
      const respuesta = await pedirCodigoRecuperacion(email)

      setEnvio(respuesta)
      setEmailDelEnvio(email.trim())
      empezarEspera(respuesta.segundos_reenvio ?? 0)
      return true
    } catch (errorPedido) {
      setAviso({ tipo: 'error', texto: errorPedido.message })
      return false
    } finally {
      setOcupado(false)
    }
  }

  async function mandarCodigo(evento) {
    evento.preventDefault()

    // Volvió al paso del correo con un código recién mandado a ese mismo correo: no se
    // pide otro, el que ya tiene sigue valiendo. Sin esto, volver y apretar de nuevo
    // saltearía la espera.
    if (enEspera && email.trim() === emailDelEnvio) {
      setAviso(null)
      setPaso('codigo')
      return
    }

    if (await solicitarCodigo()) {
      setCodigo('')
      setPaso('codigo')
    }
  }

  async function pedirOtroCodigo() {
    if (await solicitarCodigo()) {
      // El código anterior dejó de servir: lo que estaba escrito ya no vale
      setCodigo('')
      setAviso({ tipo: 'ok', texto: 'Listo: si el correo corresponde a una cuenta, te mandamos un código nuevo.' })
      campoCodigo.current?.focus()
    }
  }

  async function confirmar(evento) {
    evento.preventDefault()
    setAviso(null)

    if (codigo.length !== LARGO_CODIGO) {
      setAviso({ tipo: 'error', texto: `El código tiene ${LARGO_CODIGO} dígitos.` })
      return
    }

    if (nueva.length < CONTRASENA_MINIMA || nueva.length > CONTRASENA_MAXIMA) {
      setAviso({ tipo: 'error', texto: `La contraseña nueva tiene que tener entre ${CONTRASENA_MINIMA} y ${CONTRASENA_MAXIMA} caracteres.` })
      return
    }

    if (nueva !== repetida) {
      setAviso({ tipo: 'error', texto: 'Las dos contraseñas no coinciden.' })
      return
    }

    setOcupado(true)

    try {
      await recuperarContrasena({ email: emailDelEnvio, codigo, contrasena_nueva: nueva })
    } catch (errorCambio) {
      setAviso({ tipo: 'error', texto: errorCambio.message })
      setOcupado(false)
      // Queda seleccionado: lo próximo que se tipee lo reemplaza
      campoCodigo.current?.select()
      return
    }

    // Desde acá Login desmonta este componente: no hay nada más que actualizar
    alTerminar(emailDelEnvio)
  }

  if (paso === 'email') {
    return (
      <form className="recuperar-contrasena formulario" onSubmit={mandarCodigo}>
        <p className="recuperar-texto">
          Escribí el correo de tu cuenta y te mandamos un código de {LARGO_CODIGO} dígitos para
          que elijas una contraseña nueva.
        </p>

        <div className="campo-form">
          <label htmlFor="recuperar-email">Correo electrónico</label>
          <input
            id="recuperar-email"
            type="email"
            value={email}
            onChange={(evento) => setEmail(evento.target.value)}
            placeholder="tu@email.com"
            autoComplete="email"
            required
            autoFocus
          />
          <small>
            Si te registraste y nunca ingresaste el código del correo, registrate de nuevo: esa
            cuenta todavía no existe.
          </small>
        </div>

        {aviso && (
          <p className={`aviso-form aviso-form-${aviso.tipo}`} role={aviso.tipo === 'error' ? 'alert' : 'status'}>
            {aviso.texto}
          </p>
        )}

        <button type="submit" className="boton boton-primario boton-bloque" disabled={ocupado}>
          {ocupado ? 'Enviando…' : 'Mandarme un código'}
        </button>

        <div className="recuperar-acciones">
          <button type="button" className="recuperar-enlace recuperar-enlace-suave" onClick={alVolver} disabled={ocupado}>
            Volver al inicio de sesión
          </button>
        </div>
      </form>
    )
  }

  let textoReenviar = 'Reenviar código'

  if (ocupado) {
    textoReenviar = 'Enviando…'
  } else if (enEspera) {
    textoReenviar = `Reenviar código en ${segundosDeEspera} s`
  }

  return (
    <form className="recuperar-contrasena formulario" onSubmit={confirmar}>
      <p className="recuperar-texto">
        Si <strong>{emailDelEnvio}</strong> corresponde a una cuenta, te mandamos un código de{' '}
        {LARGO_CODIGO} dígitos. Vale por {enMinutos(envio.minutos_vigencia)}.
      </p>

      {envio.modo_prueba && (
        <div className="recuperar-prueba">
          <p>
            <strong>Modo de prueba.</strong> El backend no está mandando correos (
            <code>EMAIL_MODO</code>): el código está en la terminal donde corre el backend.
          </p>
        </div>
      )}

      <div className="campo-form recuperar-codigo">
        <label htmlFor="recuperar-codigo">Código</label>
        <input
          id="recuperar-codigo"
          ref={campoCodigo}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={codigo}
          // Sin maxLength a propósito: recortaría un código pegado con espacios
          // ("123 456") antes de que este filtro se los saque
          onChange={(evento) => setCodigo(evento.target.value.replace(/\D/g, '').slice(0, LARGO_CODIGO))}
          autoFocus
        />
        {!envio.modo_prueba && (
          <small>Si no lo ves en la bandeja de entrada, revisá el correo no deseado.</small>
        )}
      </div>

      <div className="campo-form">
        <label htmlFor="recuperar-nueva">Contraseña nueva</label>
        <input
          id="recuperar-nueva"
          type="password"
          value={nueva}
          onChange={(evento) => setNueva(evento.target.value)}
          autoComplete="new-password"
          placeholder={`Entre ${CONTRASENA_MINIMA} y ${CONTRASENA_MAXIMA} caracteres`}
        />
      </div>

      <div className="campo-form">
        <label htmlFor="recuperar-repetida">Repetí la contraseña nueva</label>
        <input
          id="recuperar-repetida"
          type="password"
          value={repetida}
          onChange={(evento) => setRepetida(evento.target.value)}
          autoComplete="new-password"
        />
      </div>

      {aviso && (
        <p className={`aviso-form aviso-form-${aviso.tipo}`} role={aviso.tipo === 'error' ? 'alert' : 'status'}>
          {aviso.texto}
        </p>
      )}

      <button type="submit" className="boton boton-primario boton-bloque" disabled={ocupado}>
        {ocupado ? 'Cambiando…' : 'Cambiar contraseña'}
      </button>

      <div className="recuperar-acciones">
        <button type="button" className="recuperar-enlace" onClick={pedirOtroCodigo} disabled={ocupado || enEspera}>
          {textoReenviar}
        </button>
        <button
          type="button"
          className="recuperar-enlace recuperar-enlace-suave"
          onClick={() => { setAviso(null); setPaso('email') }}
          disabled={ocupado}
        >
          Usar otro correo
        </button>
        <button type="button" className="recuperar-enlace recuperar-enlace-suave" onClick={alVolver} disabled={ocupado}>
          Volver al inicio de sesión
        </button>
      </div>
    </form>
  )
}
