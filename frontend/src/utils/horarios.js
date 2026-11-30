// El horario de atención de un comercio (franjas por día de la semana). Las reglas de verdad las
// aplica el backend (services/horario.service.js); acá solo lo que hace falta para mostrarlas y
// para armar el formulario.

// Los días van de 1 (lunes) a 7 (domingo), como en el backend
export const DIAS_SEMANA = [
  { numero: 1, nombre: 'Lunes' },
  { numero: 2, nombre: 'Martes' },
  { numero: 3, nombre: 'Miércoles' },
  { numero: 4, nombre: 'Jueves' },
  { numero: 5, nombre: 'Viernes' },
  { numero: 6, nombre: 'Sábado' },
  { numero: 7, nombre: 'Domingo' },
]

// Hasta dos franjas por día: es el horario cortado de la siesta
export const MAXIMO_FRANJAS_POR_DIA = 2

// "Abre mañana a las 09:00" -> "abre mañana a las 09:00", para ponerlo en medio de una frase
export const textoEnFrase = (texto) => (texto ? texto.charAt(0).toLowerCase() + texto.slice(1) : '')

// Las franjas de la semana, un renglón por día: [{ numero, nombre, texto }] con texto como
// "09:00 a 13:00 y 17:00 a 21:00", o "Cerrado" si ese día no atiende. 24:00 se dice "medianoche".
export function resumenDeLaSemana(franjas) {
  return DIAS_SEMANA.map(({ numero, nombre }) => {
    const delDia = franjas.filter((franja) => franja.dia === numero)

    return {
      numero,
      nombre,
      texto: delDia.length === 0
        ? 'Cerrado'
        : delDia.map((franja) => `${franja.abre} a ${franja.cierra === '24:00' ? 'medianoche' : franja.cierra}`).join(' y '),
    }
  })
}
