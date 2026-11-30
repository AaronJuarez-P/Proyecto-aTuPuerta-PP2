// Horario de atencion de los comercios (29/11).
//
// Un comercio carga franjas por dia (horarios_comercio): de que hora a que hora atiende cada dia
// de la semana, hasta dos franjas por dia para el horario cortado de la siesta. Con franjas, fuera
// de horario el cliente puede mirar el comercio y armar el carrito, pero no confirmar. Sin
// franjas el comercio queda como siempre: sin cartel, y se le puede pedir en cualquier momento.
// El texto libre comercios.horario_atencion no cambia: es lo que lee el cliente, y las franjas
// son lo que decide si le pueden pedir.
//
// Las funciones puras (momentoLocal, validarFranjas, estadoHorario) no tocan la base y se prueban
// solas en scripts/prueba-horarios.js. Las que reciben una conexion (cargarHorarios,
// reemplazarHorarios, buscarComerciosCerrados) comparten la transaccion de quien llama.

// ---------------------------------------------------------------------------
// La hora de "ahora": siempre la de ZONA_HORARIA, no la de la maquina
//
// Si el backend corriera con la hora local del servidor, un comercio cerraria a la hora del
// huso donde este el servidor y no a la que dice. Tampoco sirve NOW() de la base: es la zona de
// MySQL, que en XAMPP es la de la maquina. Por eso el dia y la hora se calculan aca con Intl, en
// la zona de ZONA_HORARIA (por defecto, la de Argentina), y se le pasan a las consultas como
// parametros.
// ---------------------------------------------------------------------------
const ZONA_POR_DEFECTO = 'America/Argentina/Buenos_Aires';

// Un valor mal escrito en el .env no tiene que tirar abajo cada pedido al catalogo: si la zona no
// existe, se avisa una vez y se usa la de Argentina.
const elegirZona = (valor) => {
    if (!valor) {
        return ZONA_POR_DEFECTO;
    }

    try {
        new Intl.DateTimeFormat('en-US', { timeZone: valor });
        return valor;
    } catch (error) {
        console.warn(`ZONA_HORARIA "${valor}" no es una zona horaria valida: se usa ${ZONA_POR_DEFECTO}`);
        return ZONA_POR_DEFECTO;
    }
};

const ZONA_HORARIA = elegirZona(process.env.ZONA_HORARIA);

// hourCycle 'h23' y no hour12: false: este ultimo devuelve "24" para la medianoche en algunos
// motores, y la medianoche es 00:00:00
const FORMATEADOR_DE_MOMENTO = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA_HORARIA,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
});

const DIA_DE_LA_SEMANA = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

const NOMBRES_DIA = { 1: 'lunes', 2: 'martes', 3: 'miércoles', 4: 'jueves', 5: 'viernes', 6: 'sábado', 7: 'domingo' };

// El dia (1 = lunes ... 7 = domingo) y la hora (HH:MM:SS) que son en ZONA_HORARIA en el instante
// dado, o ahora. Es lo que se compara con las franjas.
const momentoLocal = (fecha = new Date()) => {
    const partes = FORMATEADOR_DE_MOMENTO.formatToParts(fecha);
    const valorDe = (tipo) => partes.find((parte) => parte.type === tipo)?.value;

    return {
        dia: DIA_DE_LA_SEMANA[valorDe('weekday')],
        hora: `${valorDe('hour')}:${valorDe('minute')}:${valorDe('second')}`
    };
};

// ---------------------------------------------------------------------------
// Horas
// ---------------------------------------------------------------------------

// "09:30" o "09:30:00" -> segundos desde la medianoche. "24:00" es 86400: el fin del dia.
const aSegundos = (hora) => {
    const [horas, minutos, segundos = '0'] = String(hora).split(':');
    return Number(horas) * 3600 + Number(minutos) * 60 + Number(segundos);
};

// "09:30:00" -> "09:30". Lo que viaja en la API y lo que escribe el comercio es HH:MM.
const aHoraYMinutos = (hora) => String(hora).slice(0, 5);

// ---------------------------------------------------------------------------
// Validar las franjas que carga el comercio
// ---------------------------------------------------------------------------

const MAXIMO_DE_FRANJAS_POR_DIA = 2;

// HH:MM de 00:00 a 23:59
const FORMATO_DE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

// Valida lo que mando el comercio y lo ordena. Devuelve { franjas } (cada una { dia, abre, cierra },
// por dia y por hora de apertura, sin campos de mas) o { error } con el motivo en castellano para
// el 400. Un arreglo vacio es valido: deja al comercio sin horario.
//
// Las reglas:
// - dia es un entero de 1 (lunes) a 7 (domingo).
// - abre es HH:MM de 00:00 a 23:59, y cierra, de 00:01 a 24:00. Tiene que cerrar despues de abrir.
//   Una franja NO cruza la medianoche: de 20 a 2 se carga como 20:00-24:00 y 00:00-02:00 del dia
//   siguiente. Asi un dia es siempre un tramo del mismo dia y no hay que mirar el anterior para
//   saber si el comercio esta abierto.
// - Hasta dos franjas por dia, que pueden tocarse (hasta las 13:00 y desde las 13:00) pero no
//   superponerse.
const validarFranjas = (valor) => {
    if (!Array.isArray(valor)) {
        return { error: 'franjas tiene que ser una lista de franjas (puede estar vacía)' };
    }

    const franjas = [];

    for (const [indice, entrada] of valor.entries()) {
        if (entrada === null || typeof entrada !== 'object' || Array.isArray(entrada)) {
            return { error: `La franja ${indice + 1} no es válida: tiene que tener dia, abre y cierra` };
        }

        const { dia, abre, cierra } = entrada;

        if (!Number.isInteger(dia) || dia < 1 || dia > 7) {
            return { error: `La franja ${indice + 1} tiene un día que no existe: tiene que ser un número del 1 (lunes) al 7 (domingo)` };
        }

        const nombreDia = NOMBRES_DIA[dia];

        if (typeof abre !== 'string' || !FORMATO_DE_HORA.test(abre)) {
            return { error: `La franja del ${nombreDia} tiene una hora de apertura que no vale: tiene que ser HH:MM, de 00:00 a 23:59` };
        }

        // 24:00 es una hora de cierre valida ("hasta la medianoche") pero no una de apertura, y
        // 00:00 es una de apertura valida pero no de cierre: una franja que cierra a las 00:00 no
        // tendria duracion
        const cierreValido = typeof cierra === 'string' && cierra !== '00:00' && (FORMATO_DE_HORA.test(cierra) || cierra === '24:00');

        if (!cierreValido) {
            return { error: `La franja del ${nombreDia} tiene una hora de cierre que no vale: tiene que ser HH:MM, de 00:01 a 24:00` };
        }

        if (aSegundos(abre) >= aSegundos(cierra)) {
            return {
                error: `La franja del ${nombreDia} abre a las ${abre} y cierra a las ${cierra}: tiene que cerrar después de abrir. ` +
                    'Si atendés hasta pasada la medianoche, cargala en dos partes: hasta las 24:00 y desde las 00:00 del día siguiente'
            };
        }

        franjas.push({ dia, abre, cierra });
    }

    // La misma hora de apertura de dos franjas del mismo dia se desempata por la de cierre, para
    // que el orden no dependa de como las mando
    franjas.sort((a, b) => a.dia - b.dia || aSegundos(a.abre) - aSegundos(b.abre) || aSegundos(a.cierra) - aSegundos(b.cierra));

    for (let dia = 1; dia <= 7; dia++) {
        const delDia = franjas.filter((franja) => franja.dia === dia);

        if (delDia.length > MAXIMO_DE_FRANJAS_POR_DIA) {
            return { error: `El ${NOMBRES_DIA[dia]} tiene más de dos franjas: el máximo son dos por día` };
        }

        // Ya estan ordenadas por apertura: alcanza con mirar cada una contra la anterior. Si una abre
        // antes de que la anterior cierre, se pisan; si abre justo cuando cierra, solo se tocan.
        for (let i = 1; i < delDia.length; i++) {
            if (aSegundos(delDia[i].abre) < aSegundos(delDia[i - 1].cierra)) {
                return { error: `El ${NOMBRES_DIA[dia]} tiene dos franjas que se superponen` };
            }
        }
    }

    return { franjas };
};

// ---------------------------------------------------------------------------
// Abierto o cerrado, y que decirle al cliente
// ---------------------------------------------------------------------------

// franjas: las de UN comercio ({ dia, abre, cierra }, con la hora como HH:MM o HH:MM:SS).
// momento: { dia, hora }, como lo devuelve momentoLocal.
//
// Devuelve { abierto, texto }. Sin franjas, los dos son null: el comercio no tiene horario, no es
// ni abierto ni cerrado.
//
// Una franja incluye la hora en que abre y excluye en la que cierra: de 09:00 a 13:00 esta abierto
// a las 09:00:00 y cerrado a las 13:00:00. Es lo mismo que hace la consulta del catalogo
// (abiertoAhoraSql), y tienen que coincidir.
//
// - Abierto: "Abierto · cierra a las 20:00", o "Abierto · cierra a la medianoche" si la franja
//   termina a las 24:00.
// - Cerrado: la proxima apertura, buscada hasta 7 dias hacia adelante ("Abre hoy a las 17:00",
//   "Abre mañana a las 09:00" o "Abre el lunes a las 09:00"). Con 7 dias se cubre la semana
//   entera: si la unica franja es la de hoy y ya paso, dice "el <dia>" de la semana que viene.
const estadoHorario = (franjas, momento) => {
    if (!Array.isArray(franjas) || franjas.length === 0) {
        return { abierto: null, texto: null };
    }

    const ahora = aSegundos(momento.hora);

    const actual = franjas.find((franja) =>
        franja.dia === momento.dia && aSegundos(franja.abre) <= ahora && ahora < aSegundos(franja.cierra));

    if (actual) {
        const cierre = aSegundos(actual.cierra) >= 24 * 3600 ? 'a la medianoche' : `a las ${aHoraYMinutos(actual.cierra)}`;
        return { abierto: true, texto: `Abierto · cierra ${cierre}` };
    }

    for (let adelante = 0; adelante <= 7; adelante++) {
        const dia = ((momento.dia - 1 + adelante) % 7) + 1;

        // Hoy solo cuentan las que todavia no abrieron; en los dias que siguen, todas
        const proximas = franjas
            .filter((franja) => franja.dia === dia && (adelante > 0 || aSegundos(franja.abre) > ahora))
            .sort((a, b) => aSegundos(a.abre) - aSegundos(b.abre));

        if (proximas.length > 0) {
            const cuando = adelante === 0 ? 'hoy' : adelante === 1 ? 'mañana' : `el ${NOMBRES_DIA[dia]}`;
            return { abierto: false, texto: `Abre ${cuando} a las ${aHoraYMinutos(proximas[0].abre)}` };
        }
    }

    // No deberia pasar: hay franjas, asi que algun dia de los proximos 7 abre
    return { abierto: false, texto: null };
};

// ---------------------------------------------------------------------------
// La base
// ---------------------------------------------------------------------------

// Las franjas de los comercios dados: un Map de comercio_id a [{ dia, abre, cierra }] ordenadas por
// dia y por apertura, con la hora como HH:MM. Un comercio sin franjas no esta en el Map.
// conexion es el pool o una conexion de una transaccion.
const cargarHorarios = async (conexion, comercioIds) => {
    const horarios = new Map();

    // Un IN () vacio es un error de sintaxis en SQL
    if (comercioIds.length === 0) {
        return horarios;
    }

    const [filas] = await conexion.query(
        `SELECT comercio_id, dia_semana, abre, cierra
         FROM horarios_comercio
         WHERE comercio_id IN (?)
         ORDER BY comercio_id ASC, dia_semana ASC, abre ASC, cierra ASC`,
        [comercioIds]
    );

    for (const fila of filas) {
        if (!horarios.has(fila.comercio_id)) {
            horarios.set(fila.comercio_id, []);
        }

        horarios.get(fila.comercio_id).push({
            dia: fila.dia_semana,
            abre: aHoraYMinutos(fila.abre),
            cierra: aHoraYMinutos(fila.cierra)
        });
    }

    return horarios;
};

// Reemplaza TODAS las franjas del comercio por las dadas (ya validadas con validarFranjas): borra
// las que habia y inserta las nuevas. Va en la transaccion de quien llama, asi el comercio nunca
// queda a medias (sin horario por un instante, o con el viejo y el nuevo mezclados).
//
// Primero se bloquea la fila del comercio: dos guardados a la vez (un doble clic) se turnan en
// vez de pelearse por los bloqueos del DELETE y del INSERT, que es la receta de un deadlock.
const reemplazarHorarios = async (conexion, comercioId, franjas) => {
    await conexion.query(`SELECT id FROM comercios WHERE id = ? FOR UPDATE`, [comercioId]);
    await conexion.query(`DELETE FROM horarios_comercio WHERE comercio_id = ?`, [comercioId]);

    if (franjas.length > 0) {
        await conexion.query(
            `INSERT INTO horarios_comercio (comercio_id, dia_semana, abre, cierra) VALUES ?`,
            [franjas.map((franja) => [comercioId, franja.dia, `${franja.abre}:00`, `${franja.cierra}:00`])]
        );
    }
};

// De los comercios dados, los que estan cerrados en ese momento, con lo que hace falta para
// avisarle al cliente: [{ comercio_id, comercio_nombre, estado_horario }]. Un comercio sin franjas
// no esta cerrado, es "siempre abierto". El momento se pasa para que quien llama use el mismo en
// toda la respuesta.
const buscarComerciosCerrados = async (conexion, comercioIds, momento = momentoLocal()) => {
    const ids = comercioIds.map(Number);
    const horarios = await cargarHorarios(conexion, ids);

    const cerrados = ids
        .map((id) => ({ id, estado: estadoHorario(horarios.get(id) ?? [], momento) }))
        .filter(({ estado }) => estado.abierto === false);

    if (cerrados.length === 0) {
        return [];
    }

    const [nombres] = await conexion.query(
        `SELECT id, nombre FROM comercios WHERE id IN (?)`,
        [cerrados.map(({ id }) => id)]
    );
    const nombrePorId = new Map(nombres.map((comercio) => [comercio.id, comercio.nombre]));

    return cerrados.map(({ id, estado }) => ({
        comercio_id: id,
        comercio_nombre: nombrePorId.get(id) ?? null,
        estado_horario: estado.texto
    }));
};

// ---------------------------------------------------------------------------
// Fragmentos de SQL para el catalogo
//
// El catalogo filtra y ordena por "abierto ahora" (abiertos=1, y "recomendados" manda al final a los
// cerrados), asi que tiene que salir del SQL y no de recorrer la lista despues: con paginacion, el
// total tiene que contar lo mismo que la pagina. Usan el dia y la hora que se les pasa (los de
// momentoLocal) como parametros, nunca NOW(). Tienen que decidir lo mismo que estadoHorario: abre
// incluida, cierra excluida.
// ---------------------------------------------------------------------------

// El alias es el de la tabla comercios en la consulta ('c'). Se interpola en el SQL, asi que tiene
// que ser un literal del codigo y nunca algo del request: se rechaza todo lo que no sea un
// identificador simple.
const validarAlias = (alias) => {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(alias)) {
        throw new Error(`Alias de tabla invalido: ${alias}`);
    }

    return alias;
};

// Alguna franja del comercio contiene el momento. Pide 3 parametros, en este orden: dia, hora, hora
// (ver parametrosDelMomento).
const estaAbiertoSql = (alias = 'c') =>
    `EXISTS (SELECT 1 FROM horarios_comercio h
             WHERE h.comercio_id = ${validarAlias(alias)}.id
               AND h.dia_semana = ? AND h.abre <= ? AND h.cierra > ?)`;

// NULL si el comercio no tiene franjas, 1 si alguna contiene el momento y 0 si no. Pide los mismos 3
// parametros que estaAbiertoSql.
const abiertoAhoraSql = (alias = 'c') =>
    `CASE
        WHEN NOT EXISTS (SELECT 1 FROM horarios_comercio hs WHERE hs.comercio_id = ${validarAlias(alias)}.id) THEN NULL
        WHEN ${estaAbiertoSql(alias)} THEN 1
        ELSE 0
     END`;

// Los parametros que piden estaAbiertoSql y abiertoAhoraSql, en el orden de sus ?
const parametrosDelMomento = (momento) => [momento.dia, momento.hora, momento.hora];

module.exports = {
    ZONA_HORARIA,
    NOMBRES_DIA,
    momentoLocal,
    validarFranjas,
    estadoHorario,
    cargarHorarios,
    reemplazarHorarios,
    buscarComerciosCerrados,
    estaAbiertoSql,
    abiertoAhoraSql,
    parametrosDelMomento
};
