import { useEffect, useState } from 'react'

// Cuenta hacia atrás, en segundos, desde un número que da el backend (por ejemplo cuánto le
// queda al cliente para cancelar su pedido). Devuelve los segundos que faltan, o null si no hay
// cuenta (segundos null o undefined).
//
// Cuenta desde ESE número y no desde una hora: el backend lo calcula con el reloj de la base, y
// el del navegador puede estar corrido. Del navegador solo se usa el reloj monotónico
// (performance.now) para medir cuánto pasó desde que llegó el número, que no depende de la hora
// que marque el celular. Y se mide con la diferencia, no sumando un segundo por cada tick: una
// pestaña en segundo plano frena los intervalos, y la cuenta se atrasaría.
//
// Vuelve a arrancar cada vez que llega un número distinto: por ejemplo cuando se recarga el
// detalle del pedido, o cuando el pedido cambió de estado y ya no hay cuenta.
export function useCuentaRegresiva(segundos) {
  const [estado, setEstado] = useState({ recibidos: segundos, restantes: segundos })

  // Un número nuevo reinicia la cuenta enseguida, sin esperar al próximo tick. Se ajusta durante
  // el render, que es lo que React recomienda para derivar estado de un valor que llega de afuera.
  if (estado.recibidos !== segundos) {
    setEstado({ recibidos: segundos, restantes: segundos })
  }

  useEffect(() => {
    if (segundos === null || segundos === undefined) {
      return undefined
    }

    const inicio = performance.now()

    const intervalo = setInterval(() => {
      const pasados = Math.floor((performance.now() - inicio) / 1000)
      const restantes = Math.max(segundos - pasados, 0)

      setEstado({ recibidos: segundos, restantes })

      // Llegó a 0: no hace falta seguir despertando la pantalla cada segundo
      if (restantes === 0) {
        clearInterval(intervalo)
      }
    }, 1000)

    return () => clearInterval(intervalo)
  }, [segundos])

  if (segundos === null || segundos === undefined) {
    return null
  }

  // En el render en que llega un número nuevo, el estado todavía es el viejo (se corrige recién
  // en el que sigue): se usa el número recién llegado
  return estado.recibidos === segundos ? estado.restantes : segundos
}
