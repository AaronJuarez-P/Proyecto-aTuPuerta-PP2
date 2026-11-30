const { obtenerPaginacion } = require('../utils/paginacion');
const { obtenerTextoQuery } = require('../utils/validacion');

// ---------------------------------------------------------------------------
// Catalogo de comercios (CU03)
//
// Lo arman GET /api/comercios y GET /api/favoritos con la misma consulta. La lista y su
// COUNT(*) salen de un solo FROM ... WHERE, asi que el total que informa la paginacion
// cuenta siempre lo mismo que la lista: si cada una armara sus condiciones por su lado,
// tarde o temprano un filtro nuevo se sumaria a una sola y el total dejaria de coincidir.
// Los filtros y los campos que se agreguen al catalogo se suman aca, no en los controllers.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Orden del catalogo: "recomendados" (el de por defecto) o "nombre"
//
// "Recomendados" ordena por un promedio AJUSTADO y no por el promedio comun. Es como si cada
// comercio arrancara con PRIOR_PESO calificaciones de PRIOR_PUNTAJE estrellas:
//
//     ajustado = (suma + PRIOR_PUNTAJE x PRIOR_PESO) / (cantidad + PRIOR_PESO)
//
// Con el promedio comun, un comercio con una sola calificacion de 5 le ganaria a uno con 4,8
// sobre cincuenta: una calificacion sola no dice casi nada. Con el ajustado, el primero queda
// en (5 + 6) / 3 = 3,67 y el segundo en (240 + 6) / 52 = 4,73: la duda se paga hasta que hay
// datos. Un comercio sin calificaciones vale PRIOR_PUNTAJE (3), asi que mientras nadie califique
// todos empatan y desempata el nombre: el orden de siempre. En pantalla se muestra el promedio
// comun, nunca el ajustado.
// ---------------------------------------------------------------------------
const PRIOR_PUNTAJE = 3;
const PRIOR_PESO = 2;
const AJUSTADO = `((COALESCE(ca.suma, 0) + ${PRIOR_PUNTAJE * PRIOR_PESO}) / (COALESCE(ca.cantidad, 0) + ${PRIOR_PESO}))`;

// El ORDER BY sale de este mapa fijo: del request solo llega la clave, y solo vale si es una
// de estas. El id desempata los nombres iguales: sin eso, dos comercios que se llaman igual
// podrian saltar de una pagina a otra entre una consulta y la siguiente.
const ORDENES_CATALOGO = {
    recomendados: `${AJUSTADO} DESC, c.nombre ASC, c.id ASC`,
    nombre: 'c.nombre ASC, c.id ASC'
};

const ORDEN_POR_DEFECTO = 'recomendados';

// Lee los filtros del query string. Devuelve { categoria, buscar, orden, calificacionMin,
// limite, pagina, offset } (orden ya con su valor por defecto, y calificacionMin en null si no
// vino), o { error } con el mensaje del 400.
//
// Express parsea ?buscar[]=x como un arreglo y ?buscar[a]=x como un objeto: no siempre son
// strings (ver obtenerTextoQuery). Un solo lugar para las dos rutas del catalogo, asi no
// pueden aceptar filtros distintos.
const leerFiltrosCatalogo = (query) => {
    const categoria = obtenerTextoQuery(query.categoria);
    const buscar = obtenerTextoQuery(query.buscar);

    if (categoria === null || buscar === null) {
        return { error: "Los filtros categoria y buscar tienen que ser texto" };
    }

    const orden = obtenerTextoQuery(query.orden);

    // Object.hasOwn y no "in": "constructor" o "toString" estan en el prototipo, y no son un orden
    if (orden === null || (orden !== '' && !Object.hasOwn(ORDENES_CATALOGO, orden))) {
        return { error: `orden tiene que ser uno de: ${Object.keys(ORDENES_CATALOGO).join(', ')}` };
    }

    // Un entero de 1 a 5, escrito de una sola forma ("04" no vale): se compara con el promedio
    const minimo = obtenerTextoQuery(query.calificacion_min);

    if (minimo === null || (minimo !== '' && !/^[1-5]$/.test(minimo))) {
        return { error: "calificacion_min tiene que ser un número entero de 1 a 5" };
    }

    return {
        categoria,
        buscar,
        orden: orden === '' ? ORDEN_POR_DEFECTO : orden,
        calificacionMin: minimo === '' ? null : Number(minimo),
        ...obtenerPaginacion(query)
    };
};

// Las calificaciones de cada comercio, sumadas: una fila por comercio que tenga alguna, con
// cuantas son (cantidad) y cuanto suman (suma). Es LEFT JOIN: un comercio sin calificaciones
// sigue en el catalogo, con cantidad y suma en NULL. Se guarda la suma y no el promedio para
// poder compararlo sin dividir (ver el filtro de calificacion minima).
const UNION_CALIFICACIONES = `LEFT JOIN (
        SELECT comercio_id, COUNT(*) AS cantidad, SUM(puntaje_comercio) AS suma
        FROM calificaciones
        GROUP BY comercio_id
     ) ca ON ca.comercio_id = c.id`;

// Los comercios activos, en el orden pedido (ver ORDENES_CATALOGO), y cuantos hay en total con
// esos filtros. Cada uno trae su calificacion: calificacion_cantidad y calificacion_promedio
// (un decimal, o null si todavia no tiene ninguna).
//
// favoritosDe es un cliente_id: con el, solo los comercios que ese cliente guardo. Un
// comercio dado de baja no aparece aunque siga guardado: la fila de favoritos queda y
// vuelve a verse si lo reactivan.
//
// calificacionMin (1 a 5): solo los que tienen promedio de esas estrellas o mas. Los que no
// tienen ninguna calificacion no pasan.
//
// Devuelve { comercios, total }. conexion es el pool o una conexion de una transaccion.
const consultarComercios = async (conexion, {
    categoria = '',
    buscar = '',
    favoritosDe = null,
    orden = ORDEN_POR_DEFECTO,
    calificacionMin = null,
    limite,
    offset
}) => {
    // Es un error de quien llama y no del request (los controllers ya validaron): el ORDER BY
    // se interpola, y solo puede salir del mapa
    if (!Object.hasOwn(ORDENES_CATALOGO, orden)) {
        throw new Error(`Orden de catalogo desconocido: ${orden}`);
    }

    // Los ? se reemplazan por posicion: primero los del FROM (los JOIN) y despues los del
    // WHERE, en el mismo orden en que aparecen en el texto
    const uniones = [];
    const parametrosFrom = [];
    const condiciones = ['c.activo = TRUE'];
    const parametrosWhere = [];

    if (favoritosDe !== null) {
        uniones.push('INNER JOIN favoritos f ON f.comercio_id = c.id AND f.cliente_id = ?');
        parametrosFrom.push(favoritosDe);
    }

    uniones.push(UNION_CALIFICACIONES);

    if (categoria !== '') {
        condiciones.push('c.categoria = ?');
        parametrosWhere.push(categoria);
    }

    if (buscar !== '') {
        condiciones.push('c.nombre LIKE ?');
        parametrosWhere.push(`%${buscar}%`);
    }

    if (calificacionMin !== null) {
        // Sin dividir: suma >= minimo x cantidad es lo mismo que promedio >= minimo, pero un
        // promedio de 3,999 no pasa el filtro de 4 por un redondeo. Sin calificaciones (cantidad
        // en NULL) no hay promedio: no pasan.
        condiciones.push('ca.cantidad > 0 AND ca.suma >= ? * ca.cantidad');
        parametrosWhere.push(calificacionMin);
    }

    // Los fragmentos salen de listas fijas de este archivo; los valores van con placeholders.
    // La lista y el COUNT(*) comparten esto.
    const desde = `FROM comercios c ${uniones.join(' ')} WHERE ${condiciones.join(' AND ')}`;
    const parametros = [...parametrosFrom, ...parametrosWhere];

    const [total] = await conexion.query(`SELECT COUNT(*) AS cantidad ${desde}`, parametros);

    // logo: el nombre del archivo, que se sirve en /imagenes/<logo>, o null.
    // El promedio se redondea en SQL, igual que resumenComercio (calificacion.service.js), para
    // que los dos coincidan al decimal. Sin calificaciones, suma / cantidad es NULL. Lo que se
    // muestra es ese promedio comun: el ajustado de "recomendados" solo decide el orden.
    const [filas] = await conexion.query(
        `SELECT c.id, c.nombre, c.categoria, c.direccion, c.horario_atencion, c.logo,
                COALESCE(ca.cantidad, 0) AS calificacion_cantidad,
                ROUND(ca.suma / ca.cantidad, 1) AS calificacion_promedio
         ${desde}
         ORDER BY ${ORDENES_CATALOGO[orden]}
         LIMIT ? OFFSET ?`,
        [...parametros, limite, offset]
    );

    // mysql2 devuelve COUNT, SUM y ROUND como texto o como BigInt: se convierten para que el
    // front no tenga que acordarse
    const comercios = filas.map((fila) => ({
        ...fila,
        calificacion_cantidad: Number(fila.calificacion_cantidad),
        calificacion_promedio: fila.calificacion_promedio === null ? null : Number(fila.calificacion_promedio)
    }));

    return { comercios, total: Number(total[0].cantidad) };
};

module.exports = { leerFiltrosCatalogo, consultarComercios };
