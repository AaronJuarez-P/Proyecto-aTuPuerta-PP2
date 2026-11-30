const database = require('../database/database');
const { obtenerPaginacion } = require('../utils/paginacion');
const {
    obtenerIdValido,
    obtenerTextoValido,
    obtenerTextoQuery,
    obtenerFechaQuery
} = require('../utils/validacion');
const { cambiarEstadoPedido, ESTADOS_EN_EL_COMERCIO } = require('../services/pedido.service');
const { leerFiltrosCatalogo, consultarComercios } = require('../services/catalogo.service');
const { resumenComercio } = require('../services/calificacion.service');
const {
    momentoLocal,
    validarFranjas,
    estadoHorario,
    cargarHorarios,
    reemplazarHorarios,
    abiertoAhoraSql,
    parametrosDelMomento
} = require('../services/horario.service');
const { emitirEstadoDePedido } = require('../services/tiemporeal.service');
const { geocodificarDireccion } = require('../services/maps.service');
const { guardarImagen, borrarImagen } = require('../services/imagen.service');
const { enviarNotificaciones, enviarNotificacionRepartidores } = require('./notificaciones.controller');

// Estados que el comercio ve como ventas (CU17): todos menos pago_espera. Un pedido sin
// pagar todavia no es una venta, y el comercio ni siquiera se entero de que existe
// (se le avisa recien cuando se aprueba el pago, y desde ahi el pedido espera en por_aceptar).
const ESTADOS_VENTA = ['por_aceptar', 'aceptado', 'en_preparacion', 'preparado', 'en_camino', 'entregado', 'cancelado'];

// Lo que cuenta como "en curso" en el resumen de ventas: lo que el comercio tiene entre manos mas lo
// que ya salio con una repartidora.
const ESTADOS_EN_CURSO = [...ESTADOS_EN_EL_COMERCIO, 'en_camino'];

// Respuesta de error de validacion, para no repetir el mismo objeto en cada filtro
const responderError = (res, codigo, mensaje) => {
    return res.status(codigo).json({
        codigo,
        estado: "error",
        datos: { mensaje }
    });
};

// CU03 - Explorar comercios
// GET /api/comercios?categoria=&buscar=&orden=&calificacion_min=&abiertos=&pagina=&limite=
//
// orden: recomendados (por defecto: los mejor calificados primero, y los cerrados ahora al final)
// o nombre.
// calificacion_min: un entero de 1 a 5.
// abiertos: 1 deja solo los comercios con horario cargado que estan abiertos ahora.
//
// La consulta vive en catalogo.service.js: GET /api/favoritos arma el mismo listado, y
// asi los dos aceptan los mismos filtros y cuentan el total igual.
const listarComercios = async (req, res) => {
    try {
        const filtros = leerFiltrosCatalogo(req.query);

        if (filtros.error) {
            return responderError(res, 400, filtros.error);
        }

        const { comercios, total } = await consultarComercios(database, filtros);

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                comercios,
                paginacion: { pagina: filtros.pagina, limite: filtros.limite, total }
            }
        });

    } catch (error) {
        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    }
};

// CU03 - Ver el detalle de un comercio
// GET /api/comercios/:id
const obtenerComercio = async (req, res) => {
    try {
        const id = obtenerIdValido(req.params.id);

        if (id === null) {
            return responderError(res, 400, "El id del comercio debe ser un número válido");
        }

        // El "ahora" se calcula una vez y sirve para el SQL (abierto_ahora) y para el texto: asi
        // no pueden discrepar. Es el mismo calculo que el del catalogo (ver catalogo.service.js).
        const momento = momentoLocal();

        const [comercios] = await database.query(
            `SELECT c.id, c.nombre, c.categoria, c.direccion, c.horario_atencion, c.logo,
                    ${abiertoAhoraSql('c')} AS abierto_ahora
            FROM comercios c
            WHERE c.id = ? AND c.activo = TRUE`,
            [...parametrosDelMomento(momento), id]
        );

        if (comercios.length === 0) {
            return responderError(res, 404, "Comercio no encontrado");
        }

        // calificacion: { promedio, cantidad }. Las opiniones con comentario estan en
        // GET /api/comercios/:id/calificaciones.
        const calificacion = await resumenComercio(database, id);

        // horarios: las franjas de la semana, para que el cliente vea cuando atiende. Vacio si el
        // comercio no cargo ninguna: en ese caso abierto_ahora y estado_horario son null.
        const horarios = (await cargarHorarios(database, [id])).get(id) ?? [];
        const { abierto_ahora, ...datosDelComercio } = comercios[0];

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                comercio: {
                    ...datosDelComercio,
                    abierto_ahora: abierto_ahora === null ? null : Boolean(Number(abierto_ahora)),
                    estado_horario: estadoHorario(horarios, momento).texto,
                    horarios,
                    calificacion
                }
            }
        });

    } catch (error) {
        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    }
};

// CU03 - Listar los productos de un comercio
// GET /api/comercios/:id/productos?categoria=&buscar=&pagina=&limite=
const listarProductosDeComercio = async (req, res) => {
    try {
        const id = obtenerIdValido(req.params.id);

        if (id === null) {
            return responderError(res, 400, "El id del comercio debe ser un número válido");
        }

        const categoria = obtenerTextoQuery(req.query.categoria);
        const buscar = obtenerTextoQuery(req.query.buscar);

        if (categoria === null || buscar === null) {
            return responderError(res, 400, "Los filtros categoria y buscar tienen que ser texto");
        }

        // Se valida que el comercio exista para poder distinguir un comercio
        // inexistente (404) de un comercio que todavia no cargo productos (lista vacia)
        const [comercios] = await database.query(
            `SELECT id, nombre FROM comercios WHERE id = ? AND activo = TRUE`,
            [id]
        );

        if (comercios.length === 0) {
            return responderError(res, 404, "Comercio no encontrado");
        }

        const { limite, pagina, offset } = obtenerPaginacion(req.query);

        const condiciones = ['comercio_id = ?', 'activo = TRUE'];
        const parametros = [id];

        if (categoria !== "") {
            condiciones.push('categoria = ?');
            parametros.push(categoria);
        }

        if (buscar !== "") {
            condiciones.push('(nombre LIKE ? OR descripcion LIKE ?)');
            parametros.push(`%${buscar}%`, `%${buscar}%`);
        }

        const where = `WHERE ${condiciones.join(' AND ')}`;

        const [total] = await database.query(
            `SELECT COUNT(*) AS cantidad FROM productos ${where}`,
            parametros
        );

        const [productos] = await database.query(
            `SELECT id, comercio_id, nombre, descripcion, imagen, categoria, precio, stock
            FROM productos
            ${where}
            ORDER BY nombre ASC
            LIMIT ? OFFSET ?`,
            [...parametros, limite, offset]
        );

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                comercio: comercios[0],
                productos,
                paginacion: { pagina, limite, total: total[0].cantidad }
            }
        });

    } catch (error) {
        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    }
};

// ---------------------------------------------------------------------------
// El comercio atiende un pedido propio en tres pasos (semana 7; aceptar y preparar, 30/11)
//
//   por_aceptar --aceptar--> aceptado --preparar--> en_preparacion --subir--> preparado
//
// - PATCH /api/comercios/pedidos/:id/aceptar   por_aceptar -> aceptado
// - PATCH /api/comercios/pedidos/:id/preparar  aceptado -> en_preparacion
// - PATCH /api/comercios/pedidos/:id/subir     en_preparacion -> preparado
//
// (ver TRANSICIONES_PEDIDO en pedido.service.js). El pedido le llega al comercio en por_aceptar
// cuando se aprueba el pago o se confirma el carrito en efectivo (ver aplicarResultadoPago en
// pago.controller.js y confirmarCarrito en carrito.controller.js).
//
// Los tres hacen lo mismo con otro estado de partida y de llegada: una transaccion que bloquea el
// pedido, comprueba que sea de este comercio y que este donde tiene que estar, lo mueve con
// cambiarEstadoPedido (que lo deja en auditoria_pedidos) y despues del commit emite por el socket
// y avisa. Por eso viven sobre un solo ayudante, atenderPedido: que no haya tres copias del mismo
// SELECT ... FOR UPDATE.
//
// Recien al empezar a preparar (preparar) lo ven los repartidores: los pedidos por_aceptar y
// aceptado no estan en ESTADOS_PARA_REPARTIR. El codigo de entrega NO lo genera este archivo sino
// asignarPedido en pedido.controller.js, cuando un repartidor lo toma.
// ---------------------------------------------------------------------------

// Cada paso dice de que estado sale el pedido, a cual llega, como se nombra en el 409 y que avisa.
// avisar recibe el pedido que se leyo con lock y corre despues del commit.
const PASOS_DEL_COMERCIO = {
    aceptar: {
        desde: 'por_aceptar',
        hasta: 'aceptado',
        accion: 'aceptar',
        mensajeDeExito: "Pedido aceptado correctamente",
        avisar: async (pedido) => {
            await enviarNotificaciones(pedido.cliente_usuario_id, {
                tipo: "pedido_aceptado",
                titulo: "Tu pedido fue aceptado",
                mensaje: `${pedido.comercio_nombre} aceptó tu pedido #${pedido.id} y en breve empieza a prepararlo`,
                url: `/cliente/pedidos/${pedido.id}`
            });
        }
    },
    preparar: {
        desde: 'aceptado',
        hasta: 'en_preparacion',
        accion: 'empezar a preparar',
        mensajeDeExito: "El pedido está en preparación",
        avisar: async (pedido) => {
            await enviarNotificaciones(pedido.cliente_usuario_id, {
                tipo: "pedido_en_preparacion",
                titulo: "Están preparando tu pedido",
                mensaje: `${pedido.comercio_nombre} empezó a preparar tu pedido #${pedido.id}`,
                url: `/cliente/pedidos/${pedido.id}`
            });

            // Una sola notificacion general para el rol y no una fila por repartidor, igual que el
            // aviso de "listo para retirar" (ver enviarNotificacionRepartidores). Es lo primero que
            // se entera una repartidora: hasta aca el pedido no estaba en su lista.
            await enviarNotificacionRepartidores({
                titulo: "Nuevo pedido disponible",
                mensaje: `El pedido #${pedido.id} de ${pedido.comercio_nombre} se está preparando y está disponible para repartir${pedido.metodo_pago === 'efectivo' ? '. Se cobra en efectivo.' : ''}`,
                url: "/repartidor/pedidos"
            });
        }
    },
    subir: {
        desde: 'en_preparacion',
        hasta: 'preparado',
        accion: 'subir como preparado',
        mensajeDeExito: "Pedido subido correctamente como preparado",
        avisar: async (pedido) => {
            await enviarNotificaciones(pedido.cliente_usuario_id, {
                tipo: "pedido_preparado",
                titulo: "Tu pedido está listo",
                mensaje: `Tu pedido #${pedido.id} fue preparado y ya va a salir hacia tu domicilio`,
                url: `/cliente/pedidos/${pedido.id}`
            });

            // Una sola notificacion general para el rol y no una fila por repartidor (ver
            // enviarNotificacionRol).
            await enviarNotificacionRepartidores({
                titulo: "Pedido listo para retirar",
                mensaje: `El pedido #${pedido.id} está listo para retirar en ${pedido.comercio_nombre}`,
                url: "/repartidor/pedidos-disponibles"
            });
        }
    }
};

// Devuelve el handler de un paso. Responde { mensaje, pedidoId, estado }, con el estado al que llego.
const atenderPedido = (paso) => async (req, res) => {
    let connection;
    try {
        const idPedido = obtenerIdValido(req.params.id);

        if (idPedido === null) {
            return responderError(res, 400, "El id del pedido debe ser un número válido");
        }

        connection = await database.getConnection();
        await connection.beginTransaction();

        // El pedido con lock, para que dos confirmaciones simultaneas no pasen las dos.
        // El comercio sale de req.comercioId (resolverComercio), nunca del body.
        const [pedidos] = await connection.query(
            `SELECT p.id, p.estado, p.comercio_id, p.metodo_pago,
                    c.usuario_id AS cliente_usuario_id,
                    co.nombre AS comercio_nombre
             FROM pedidos p
             INNER JOIN clientes c ON c.id = p.cliente_id
             INNER JOIN comercios co ON co.id = p.comercio_id
             WHERE p.id = ?
             FOR UPDATE`,
            [idPedido]
        );

        if (pedidos.length === 0) {
            await connection.rollback();
            return responderError(res, 404, "Pedido no encontrado");
        }
        const pedido = pedidos[0];

        if (pedido.comercio_id !== req.comercioId) {
            await connection.rollback();
            return responderError(res, 403, "Este pedido no pertenece a tu comercio");
        }

        // El pedido tiene que estar justo en el estado de donde sale este paso: pagado (o en efectivo)
        // y sin que se haya salteado ninguno. Un pedido que ya tomo un repartidor esta en_camino, y uno
        // cancelado en cancelado: ninguno de los dos es de aca.
        if (pedido.estado !== paso.desde) {
            await connection.rollback();
            return responderError(res, 409, `El pedido está en estado "${pedido.estado}" y no se puede ${paso.accion}`);
        }

        // Pasa por la maquina de estados: antes era un UPDATE suelto y el cambio no
        // quedaba en auditoria_pedidos.
        await cambiarEstadoPedido(connection, {
            pedidoId: idPedido,
            nuevoEstado: paso.hasta,
            usuarioId: req.usuario.id
        });

        await connection.commit();

        // CU26: el cliente que tiene el seguimiento abierto ve el cambio en vivo.
        emitirEstadoDePedido({ pedidoId: idPedido, estado: paso.hasta }).catch(() => {});

        await paso.avisar(pedido);

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                mensaje: paso.mensajeDeExito,
                pedidoId: pedido.id,
                estado: paso.hasta
            }
        });

    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
            }
        }

        if (error.codigoHttp) {
            return responderError(res, error.codigoHttp, error.message);
        }

        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    } finally {
        if (connection) connection.release();
    }
};

const aceptarPedido = atenderPedido(PASOS_DEL_COMERCIO.aceptar);
const prepararPedido = atenderPedido(PASOS_DEL_COMERCIO.preparar);
const subirPedido = atenderPedido(PASOS_DEL_COMERCIO.subir);

// ---------------------------------------------------------------------------
// Semana 3 - Perfil del comercio (CU12)
// El comercio sale siempre de req.comercioId, nunca del body
// ---------------------------------------------------------------------------

const buscarPerfilComercio = async (conexion, comercioId) => {
    const [comercios] = await conexion.query(
        `SELECT c.id, c.nombre, c.cuit_cuil, c.categoria, c.direccion, c.latitud, c.longitud,
                c.horario_atencion, c.logo, c.activo,
                u.id AS usuario_id, u.email, u.telefono
         FROM comercios c
         INNER JOIN usuarios u ON u.id = c.usuario_id
         WHERE c.id = ?`,
        [comercioId]
    );

    const comercio = comercios[0];
    return comercio && { ...comercio, activo: Boolean(comercio.activo) };
};

// GET /api/comercio/perfil
const obtenerPerfilComercio = async (req, res) => {
    try {
        const comercio = await buscarPerfilComercio(database, req.comercioId);

        // Lo que ven sus clientes: el promedio y cuantas calificaciones tiene
        const calificacion = await resumenComercio(database, req.comercioId);

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: { comercio: { ...comercio, calificacion } }
        });

    } catch (error) {
        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    }
};

// ---------------------------------------------------------------------------
// Horario de atencion (29/11)
// El comercio sale siempre de req.comercioId, nunca del body
// ---------------------------------------------------------------------------

// GET /api/comercio/horarios
//
// Las franjas del comercio y como esta ahora: { franjas, estado: { abierto, texto } }. Sin franjas,
// franjas es [] y el estado es { abierto: null, texto: null }.
const obtenerMiHorario = async (req, res) => {
    try {
        const franjas = (await cargarHorarios(database, [req.comercioId])).get(req.comercioId) ?? [];

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: { franjas, estado: estadoHorario(franjas, momentoLocal()) }
        });

    } catch (error) {
        return responderError(res, 500, "Error interno del servidor");
    }
};

// PUT /api/comercio/horarios
// Body: { "franjas": [{ "dia": 1, "abre": "09:00", "cierra": "13:00" }, ...] }
//
// REEMPLAZA el horario entero: borra las franjas que habia y guarda las nuevas, en una
// transaccion (ver reemplazarHorarios). Un arreglo vacio deja al comercio sin horario. Las reglas
// estan en validarFranjas: un 400 trae el motivo en castellano y no cambia nada.
const guardarMiHorario = async (req, res) => {
    let connection;
    try {
        const { franjas, error } = validarFranjas(req.body?.franjas);

        if (error) {
            return responderError(res, 400, error);
        }

        connection = await database.getConnection();
        await connection.beginTransaction();

        await reemplazarHorarios(connection, req.comercioId, franjas);

        await connection.commit();

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                mensaje: "Guardaste el horario",
                franjas,
                estado: estadoHorario(franjas, momentoLocal())
            }
        });

    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
            }
        }

        return responderError(res, 500, "Error interno del servidor");
    } finally {
        if (connection) connection.release();
    }
};

// Campos editables del comercio y el largo maximo de cada columna. El CUIT no esta:
// es con lo que el comercio inicia sesion y lo que lo identifica ante AFIP.
const CAMPOS_COMERCIO = {
    nombre: 100,
    categoria: 50,
    direccion: 200,
    horario_atencion: 100
};

// PATCH /api/comercio/perfil
// Body: cualquier subconjunto de { nombre, categoria, direccion, horario_atencion }
const actualizarPerfilComercio = async (req, res) => {
    try {
        const cambios = {};

        for (const [campo, largoMaximo] of Object.entries(CAMPOS_COMERCIO)) {
            if (req.body?.[campo] === undefined) {
                continue;
            }

            const valor = obtenerTextoValido(req.body[campo], { max: largoMaximo });
            if (valor === null) {
                return responderError(res, 400, `${campo} tiene que ser un texto de entre 1 y ${largoMaximo} caracteres`);
            }

            cambios[campo] = valor;
        }

        if (Object.keys(cambios).length === 0) {
            return responderError(res, 400, `Mandá al menos un campo para actualizar: ${Object.keys(CAMPOS_COMERCIO).join(', ')}`);
        }

        // Direccion nueva: se geocodifica ANTES de escribir, porque es una llamada de
        // red (misma regla que el registro). Si no se puede ubicar, las coordenadas
        // quedan en NULL y se completan solas la primera vez que hagan falta
        // (asegurarCoordenadasComercio): lo que no puede pasar es que queden las de la
        // direccion vieja.
        if (cambios.direccion !== undefined) {
            const punto = await geocodificarDireccion(cambios.direccion);
            cambios.latitud = punto?.latitud ?? null;
            cambios.longitud = punto?.longitud ?? null;
        }

        // Los nombres de columna salen de CAMPOS_COMERCIO, nunca del body: el body
        // solo aporta valores, que van con placeholders.
        const columnas = Object.keys(cambios);

        await database.query(
            `UPDATE comercios SET ${columnas.map((columna) => `${columna} = ?`).join(', ')} WHERE id = ?`,
            [...columnas.map((columna) => cambios[columna]), req.comercioId]
        );

        const comercio = await buscarPerfilComercio(database, req.comercioId);

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                mensaje: "Perfil del comercio actualizado",
                comercio
            }
        });

    } catch (error) {
        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    }
};

// ---------------------------------------------------------------------------
// Logo del comercio (ver imagen.service.js)
// ---------------------------------------------------------------------------

// PUT /api/comercio/logo
// multipart/form-data con el archivo en el campo imagen (ver recibirImagen)
//
// El archivo nuevo se escribe antes de abrir la transaccion, como cualquier cosa que no
// es de la base, y el viejo se borra recien despues del commit. Si la transaccion no se
// confirma, el finally borra el nuevo: la base nunca apunta a un archivo que no existe.
const subirLogo = async (req, res) => {
    let connection;
    let nuevo = null;
    let confirmado = false;

    try {
        if (!req.file) {
            return responderError(res, 400, "Falta la imagen: mandala en el campo imagen, como multipart/form-data");
        }

        nuevo = await guardarImagen(req.file, 'comercio');

        connection = await database.getConnection();
        await connection.beginTransaction();

        // Con lock: dos subidas a la vez leerian el mismo logo viejo, y el archivo de una
        // de las dos quedaria suelto
        const [comercios] = await connection.query(
            `SELECT logo FROM comercios WHERE id = ? FOR UPDATE`,
            [req.comercioId]
        );

        await connection.query(
            `UPDATE comercios SET logo = ? WHERE id = ?`,
            [nuevo, req.comercioId]
        );

        await connection.commit();
        confirmado = true;

        await borrarImagen(comercios[0]?.logo);

        const comercio = await buscarPerfilComercio(database, req.comercioId);

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                mensaje: "Logo del comercio actualizado",
                comercio
            }
        });

    } catch (error) {
        if (connection && !confirmado) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
            }
        }

        if (error.codigoHttp) {
            return responderError(res, error.codigoHttp, error.message);
        }

        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    } finally {
        if (!confirmado) {
            await borrarImagen(nuevo);
        }
        if (connection) connection.release();
    }
};

// DELETE /api/comercio/logo
// Sin logo, el front vuelve a mostrar el icono del rubro
const quitarLogo = async (req, res) => {
    let connection;
    try {
        connection = await database.getConnection();
        await connection.beginTransaction();

        const [comercios] = await connection.query(
            `SELECT logo FROM comercios WHERE id = ? FOR UPDATE`,
            [req.comercioId]
        );
        const logo = comercios[0]?.logo;

        if (!logo) {
            await connection.rollback();
            return responderError(res, 400, "Tu comercio no tiene logo");
        }

        await connection.query(
            `UPDATE comercios SET logo = NULL WHERE id = ?`,
            [req.comercioId]
        );

        await connection.commit();

        await borrarImagen(logo);

        const comercio = await buscarPerfilComercio(database, req.comercioId);

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                mensaje: "Quitaste el logo del comercio",
                comercio
            }
        });

    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
            }
        }

        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    } finally {
        if (connection) connection.release();
    }
};

// ---------------------------------------------------------------------------
// Semana 12 - Historial de ventas del comercio (CU17)
// ---------------------------------------------------------------------------

// GET /api/comercio/ventas?estado=&desde=&hasta=&pagina=&limite=
//
// Todos los pedidos pagados del comercio, los mas nuevos primero. Sirve como
// historial y tambien como bandeja de trabajo: ?estado=por_aceptar son los pedidos nuevos que
// tiene que aceptar, y ?estado=aceptado o ?estado=en_preparacion los que tiene que preparar.
//
// resumen se calcula sobre el filtro completo y no sobre la pagina: el total vendido
// de marzo no cambia segun en que pagina este el que mira.
const listarVentas = async (req, res) => {
    try {
        const estado = obtenerTextoQuery(req.query.estado);
        const desde = obtenerFechaQuery(req.query.desde);
        const hasta = obtenerFechaQuery(req.query.hasta);

        if (estado === null || (estado !== "" && !ESTADOS_VENTA.includes(estado))) {
            return responderError(res, 400, `El estado tiene que ser uno de: ${ESTADOS_VENTA.join(', ')}`);
        }

        if (desde === null || hasta === null) {
            return responderError(res, 400, "desde y hasta tienen que ser fechas con formato AAAA-MM-DD");
        }

        if (desde && hasta && desde > hasta) {
            return responderError(res, 400, "desde no puede ser posterior a hasta");
        }

        const { limite, pagina, offset } = obtenerPaginacion(req.query);

        const condiciones = ['pe.comercio_id = ?', "pe.estado <> 'pago_espera'"];
        const parametros = [req.comercioId];

        if (estado !== "") {
            condiciones.push('pe.estado = ?');
            parametros.push(estado);
        }

        if (desde) {
            condiciones.push('pe.created_at >= ?');
            parametros.push(desde);
        }

        // hasta es inclusivo: "hasta el 31" incluye todo el dia 31
        if (hasta) {
            condiciones.push('pe.created_at < DATE_ADD(?, INTERVAL 1 DAY)');
            parametros.push(hasta);
        }

        const where = `WHERE ${condiciones.join(' AND ')}`;

        const [resumenFilas] = await database.query(
            `SELECT COUNT(*) AS cantidad,
                    COALESCE(SUM(pe.estado = 'entregado'), 0) AS entregados,
                    COALESCE(SUM(pe.estado = 'cancelado'), 0) AS cancelados,
                    COALESCE(SUM(pe.estado IN (?)), 0) AS en_curso,
                    COALESCE(SUM(CASE WHEN pe.estado = 'entregado' THEN pe.total ELSE 0 END), 0) AS total_vendido
             FROM pedidos pe
             ${where}`,
            [ESTADOS_EN_CURSO, ...parametros]
        );

        const [ventas] = await database.query(
            `SELECT pe.id, pe.estado, pe.total, pe.motivo_cancelacion, pe.created_at, pe.updated_at,
                    uc.nombre AS cliente,
                    ur.nombre AS repartidor,
                    (SELECT COALESCE(SUM(ip.cantidad), 0)
                     FROM items_pedido ip
                     WHERE ip.pedido_id = pe.id) AS cantidad_productos
             FROM pedidos pe
             INNER JOIN clientes cl ON cl.id = pe.cliente_id
             INNER JOIN usuarios uc ON uc.id = cl.usuario_id
             LEFT  JOIN repartidores re ON re.id = pe.repartidor_id
             LEFT  JOIN usuarios ur ON ur.id = re.usuario_id
             ${where}
             ORDER BY pe.created_at DESC, pe.id DESC
             LIMIT ? OFFSET ?`,
            [...parametros, limite, offset]
        );

        // mysql2 devuelve DECIMAL y SUM como string: se convierten para que el front
        // no tenga que acordarse
        const resumen = resumenFilas[0];
        const entregados = Number(resumen.entregados);
        const totalVendido = Number(resumen.total_vendido);

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                ventas: ventas.map((venta) => ({
                    ...venta,
                    total: Number(venta.total),
                    cantidad_productos: Number(venta.cantidad_productos)
                })),
                resumen: {
                    pedidos: Number(resumen.cantidad),
                    entregados,
                    cancelados: Number(resumen.cancelados),
                    en_curso: Number(resumen.en_curso),
                    total_vendido: totalVendido,
                    ticket_promedio: entregados > 0 ? Math.round((totalVendido / entregados) * 100) / 100 : 0
                },
                paginacion: { pagina, limite, total: Number(resumen.cantidad) }
            }
        });

    } catch (error) {
        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    }
};

// GET /api/comercio/ventas/:id
//
// Detalle de una venta propia con sus items. Muestra el nombre del cliente pero no su
// direccion ni su telefono: el comercio prepara el pedido, quien lo lleva es el
// repartidor.
const obtenerVenta = async (req, res) => {
    try {
        const id = obtenerIdValido(req.params.id);

        if (id === null) {
            return responderError(res, 400, "El id del pedido debe ser un número válido");
        }

        const [pedidos] = await database.query(
            `SELECT pe.id, pe.comercio_id, pe.estado, pe.total, pe.motivo_cancelacion,
                    pe.created_at, pe.updated_at,
                    uc.nombre AS cliente,
                    ur.nombre AS repartidor
             FROM pedidos pe
             INNER JOIN clientes cl ON cl.id = pe.cliente_id
             INNER JOIN usuarios uc ON uc.id = cl.usuario_id
             LEFT  JOIN repartidores re ON re.id = pe.repartidor_id
             LEFT  JOIN usuarios ur ON ur.id = re.usuario_id
             WHERE pe.id = ?`,
            [id]
        );

        // Un pedido sin pagar no es una venta: se contesta igual que si no existiera
        if (pedidos.length === 0 || pedidos[0].estado === 'pago_espera') {
            return responderError(res, 404, "Venta no encontrada");
        }

        const { comercio_id, ...venta } = pedidos[0];

        if (comercio_id !== req.comercioId) {
            return responderError(res, 403, "Este pedido no pertenece a tu comercio");
        }

        const [items] = await database.query(
            `SELECT ip.producto_id, p.nombre, ip.cantidad, ip.precio_unit, ip.subtotal
             FROM items_pedido ip
             INNER JOIN productos p ON p.id = ip.producto_id
             WHERE ip.pedido_id = ?
             ORDER BY p.nombre ASC`,
            [id]
        );

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                venta: {
                    ...venta,
                    total: Number(venta.total),
                    items: items.map((item) => ({
                        ...item,
                        precio_unit: Number(item.precio_unit),
                        subtotal: Number(item.subtotal)
                    }))
                }
            }
        });

    } catch (error) {
        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    }
};

module.exports = {
    listarComercios,
    obtenerComercio,
    listarProductosDeComercio,
    aceptarPedido,
    prepararPedido,
    subirPedido,
    obtenerPerfilComercio,
    actualizarPerfilComercio,
    obtenerMiHorario,
    guardarMiHorario,
    subirLogo,
    quitarLogo,
    listarVentas,
    obtenerVenta
};
