// ---------------------------------------------------------------------------
// Calificaciones de los pedidos
//
// El cliente califica un pedido ENTREGADO: de 1 a 5 al comercio (obligatoria), de 1 a 5 al
// repartidor (opcional) y un comentario de hasta 300 caracteres. Una por pedido, y no se
// edita ni se borra. El comercio y el repartidor se copian del pedido a la fila (ver
// calificaciones en aTuPuerta.sql), asi los promedios se suman sin pasar por pedidos.
// ---------------------------------------------------------------------------

const PUNTAJE_MINIMO = 1;
const PUNTAJE_MAXIMO = 5;
const COMENTARIO_MAXIMO = 300;

// Con lo que se firma una opinion cuando el nombre no se puede mostrar (ver formatearAutor)
const AUTOR_ANONIMO = 'Cliente';

// Exige typeof number y no acepta "5": igual que las coordenadas (ver obtenerCoordenadaValida),
// un cliente que manda texto tiene que enterarse con un 400 y no ver su "5" convertido en 5
const esPuntajeValido = (valor) =>
    typeof valor === 'number' && Number.isInteger(valor) && valor >= PUNTAJE_MINIMO && valor <= PUNTAJE_MAXIMO;

// Valida el body de POST /api/pedidos/:id/calificacion. Devuelve
// { puntajeComercio, puntajeRepartidor, comentario } o { error } con el mensaje del 400.
//
// puntaje_repartidor y comentario pueden faltar o venir en null. Un comentario en blanco
// se guarda como NULL, no como texto vacio: la lista de opiniones trae solo las que tienen
// comentario, y un "" la mostraria vacia.
const validarCalificacion = (cuerpo) => {
    const puntajeComercio = cuerpo?.puntaje_comercio;

    if (!esPuntajeValido(puntajeComercio)) {
        return { error: `puntaje_comercio es obligatorio y tiene que ser un número entero de ${PUNTAJE_MINIMO} a ${PUNTAJE_MAXIMO}` };
    }

    const puntajeRepartidor = cuerpo.puntaje_repartidor ?? null;

    if (puntajeRepartidor !== null && !esPuntajeValido(puntajeRepartidor)) {
        return { error: `puntaje_repartidor, si lo mandás, tiene que ser un número entero de ${PUNTAJE_MINIMO} a ${PUNTAJE_MAXIMO}` };
    }

    let comentario = cuerpo.comentario ?? null;

    if (comentario !== null) {
        if (typeof comentario !== 'string') {
            return { error: "El comentario tiene que ser un texto" };
        }

        comentario = comentario.trim();

        if (comentario.length > COMENTARIO_MAXIMO) {
            return { error: `El comentario puede tener hasta ${COMENTARIO_MAXIMO} caracteres` };
        }

        if (comentario === '') {
            comentario = null;
        }
    }

    return { puntajeComercio, puntajeRepartidor, comentario };
};

// Como se firma una opinion publica: el nombre y la inicial del apellido ("María Gómez" ->
// "María G."), nunca el correo. Un nombre de una sola palabra queda igual.
//
// usuarios.nombre es texto libre: alguien puede haber escrito su correo en ese campo. Un
// nombre con "@" no se publica, para que el correo no se cuele por ahi.
const formatearAutor = (nombre) => {
    const texto = String(nombre ?? '').trim();

    if (texto === '' || texto.includes('@')) {
        return AUTOR_ANONIMO;
    }

    const partes = texto.split(/\s+/);

    if (partes.length === 1) {
        return partes[0];
    }

    // Array.from separa por caracteres y no por unidades de UTF-16, asi una inicial que no
    // es de la base (un emoji, un nombre en otro alfabeto) no queda cortada a la mitad
    const inicial = Array.from(partes[partes.length - 1])[0].toUpperCase();
    return `${partes[0]} ${inicial}.`;
};

// { cantidad, promedio }. mysql2 devuelve AVG y ROUND como texto ("4.0"): se convierten aca.
// Sin calificaciones el promedio es null y no 0: "todavia no tiene" no es "tiene cero estrellas".
const resumirPuntajes = (fila) => ({
    promedio: fila.promedio === null ? null : Number(fila.promedio),
    cantidad: Number(fila.cantidad)
});

// El promedio sale redondeado a un decimal de la base y no de Node: asi coincide, al decimal,
// con el que arma el catalogo (ver consultarComercios), que tambien redondea en SQL.
//
// conexion es el pool o una conexion de una transaccion.
const resumenComercio = async (conexion, comercioId) => {
    const [filas] = await conexion.query(
        `SELECT COUNT(*) AS cantidad, ROUND(AVG(puntaje_comercio), 1) AS promedio
         FROM calificaciones
         WHERE comercio_id = ?`,
        [comercioId]
    );

    return resumirPuntajes(filas[0]);
};

// Solo cuentan las que tienen puntaje para el repartidor: es opcional, y calificar solo al
// comercio no le suma ni le resta nada al repartidor.
const resumenRepartidor = async (conexion, repartidorId) => {
    const [filas] = await conexion.query(
        `SELECT COUNT(puntaje_repartidor) AS cantidad, ROUND(AVG(puntaje_repartidor), 1) AS promedio
         FROM calificaciones
         WHERE repartidor_id = ?`,
        [repartidorId]
    );

    return resumirPuntajes(filas[0]);
};

module.exports = {
    PUNTAJE_MINIMO,
    PUNTAJE_MAXIMO,
    COMENTARIO_MAXIMO,
    validarCalificacion,
    formatearAutor,
    resumenComercio,
    resumenRepartidor
};
