const database = require('../database/database');
const { obtenerPaginacion } = require('../utils/paginacion');
const { obtenerIdValido } = require('../utils/validacion');
const { validarCalificacion, formatearAutor, resumenComercio } = require('../services/calificacion.service');

// ---------------------------------------------------------------------------
// Calificaciones de los pedidos
//
// Las reglas (puntajes, comentario, como se firma una opinion) estan en
// calificacion.service.js. El cliente que califica sale de req.clienteId
// (resolverCliente), nunca del body.
// ---------------------------------------------------------------------------

const responderError = (res, codigo, mensaje) => {
    return res.status(codigo).json({
        codigo,
        estado: "error",
        datos: { mensaje }
    });
};

const errorInterno = (res) => responderError(res, 500, "Error interno del servidor");

// Por que no se pudo insertar, para contestar con el codigo y el texto que corresponden.
// Los mismos mensajes que buscarPedidoPropio en pedidoCliente.controller.js: el cliente ya
// los conoce.
const explicarCalificacionRechazada = async (conexion, pedidoId, clienteId) => {
    const [pedidos] = await conexion.query(
        `SELECT cliente_id FROM pedidos WHERE id = ?`,
        [pedidoId]
    );

    if (pedidos.length === 0) {
        return { codigo: 404, mensaje: "Pedido no encontrado" };
    }

    if (pedidos[0].cliente_id !== clienteId) {
        return { codigo: 403, mensaje: "Ese pedido no es tuyo" };
    }

    return { codigo: 409, mensaje: "Solo se puede calificar un pedido entregado" };
};

// POST /api/pedidos/:id/calificacion
// Body: { puntaje_comercio, puntaje_repartidor?, comentario? }
//
// Se guarda con UNA sola sentencia, INSERT ... SELECT: la fila nace de leer el pedido, y el
// WHERE exige a la vez que sea de este cliente y que este entregado. No hay "consultar y
// despues escribir", asi que nada se cuela entre las dos cosas, y el comercio y el
// repartidor se copian del pedido sin que el cliente pueda mandar otros.
//
// El doble clic lo frena UNIQUE (pedido_id): de dos envios a la vez, uno inserta y el otro
// da ER_DUP_ENTRY, que se contesta 409. Nunca dos filas ni un 500.
//
// Si no se inserto nada (affectedRows = 0), una lectura averigua por que: el pedido no
// existe (404), es de otro (403) o todavia no se entrego (409).
const calificarPedido = async (req, res) => {
    try {
        const pedidoId = obtenerIdValido(req.params.id);

        if (pedidoId === null) {
            return responderError(res, 400, "El id del pedido no es válido");
        }

        const datos = validarCalificacion(req.body);

        if (datos.error) {
            return responderError(res, 400, datos.error);
        }

        let resultado;

        try {
            [resultado] = await database.query(
                `INSERT INTO calificaciones
                    (pedido_id, cliente_id, comercio_id, repartidor_id,
                     puntaje_comercio, puntaje_repartidor, comentario)
                 SELECT pe.id, pe.cliente_id, pe.comercio_id, pe.repartidor_id, ?, ?, ?
                 FROM pedidos pe
                 WHERE pe.id = ? AND pe.cliente_id = ? AND pe.estado = 'entregado'`,
                [datos.puntajeComercio, datos.puntajeRepartidor, datos.comentario, pedidoId, req.clienteId]
            );
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                return responderError(res, 409, "Ya calificaste este pedido");
            }

            throw error;
        }

        if (resultado.affectedRows === 0) {
            const motivo = await explicarCalificacionRechazada(database, pedidoId, req.clienteId);
            return responderError(res, motivo.codigo, motivo.mensaje);
        }

        const [calificaciones] = await database.query(
            `SELECT id, pedido_id, puntaje_comercio, puntaje_repartidor, comentario, created_at
             FROM calificaciones
             WHERE id = ?`,
            [resultado.insertId]
        );

        return res.status(201).json({
            codigo: 201,
            estado: "exito",
            datos: {
                mensaje: "¡Gracias por calificar!",
                calificacion: calificaciones[0]
            }
        });

    } catch (error) {
        return errorInterno(res);
    }
};

// GET /api/comercios/:id/calificaciones?pagina=&limite=   (publica)
//
// resumen cuenta TODAS las calificaciones del comercio; calificaciones trae solo las que
// tienen comentario, las mas nuevas primero, y paginacion.total cuenta esas. Cada una
// lleva el puntaje, el comentario, la fecha y el autor: "María G.", nunca el correo.
const listarCalificacionesDeComercio = async (req, res) => {
    try {
        const comercioId = obtenerIdValido(req.params.id);

        if (comercioId === null) {
            return responderError(res, 400, "El id del comercio debe ser un número válido");
        }

        // Un comercio dado de baja se contesta como si no existiera, igual que
        // GET /api/comercios/:id
        const [comercios] = await database.query(
            `SELECT id FROM comercios WHERE id = ? AND activo = TRUE`,
            [comercioId]
        );

        if (comercios.length === 0) {
            return responderError(res, 404, "Comercio no encontrado");
        }

        const { limite, pagina, offset } = obtenerPaginacion(req.query);

        const resumen = await resumenComercio(database, comercioId);

        const [total] = await database.query(
            `SELECT COUNT(*) AS cantidad
             FROM calificaciones
             WHERE comercio_id = ? AND comentario IS NOT NULL`,
            [comercioId]
        );

        // El id desempata las que se guardaron en el mismo segundo: created_at no tiene
        // fracciones, y sin esto dos opiniones seguidas podrian saltar de pagina
        const [opiniones] = await database.query(
            `SELECT ca.puntaje_comercio, ca.comentario, ca.created_at, u.nombre
             FROM calificaciones ca
             INNER JOIN clientes cl ON cl.id = ca.cliente_id
             INNER JOIN usuarios u ON u.id = cl.usuario_id
             WHERE ca.comercio_id = ? AND ca.comentario IS NOT NULL
             ORDER BY ca.created_at DESC, ca.id DESC
             LIMIT ? OFFSET ?`,
            [comercioId, limite, offset]
        );

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                resumen,
                calificaciones: opiniones.map((opinion) => ({
                    puntaje: opinion.puntaje_comercio,
                    comentario: opinion.comentario,
                    autor: formatearAutor(opinion.nombre),
                    created_at: opinion.created_at
                })),
                paginacion: { pagina, limite, total: Number(total[0].cantidad) }
            }
        });

    } catch (error) {
        return errorInterno(res);
    }
};

module.exports = {
    calificarPedido,
    listarCalificacionesDeComercio
};
