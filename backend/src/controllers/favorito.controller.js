const database = require('../database/database');
const { obtenerIdValido } = require('../utils/validacion');
const { leerFiltrosCatalogo, consultarComercios } = require('../services/catalogo.service');

// ---------------------------------------------------------------------------
// Comercios favoritos (rol cliente)
//
// El cliente sale siempre de req.clienteId (resolverCliente), nunca del body ni de la
// URL: nadie puede leer ni tocar los favoritos de otro.
//
// La tabla favoritos tiene clave primaria (cliente_id, comercio_id), asi que guardar el
// mismo comercio dos veces no duplica nada y PUT es idempotente sin consultar antes.
// ---------------------------------------------------------------------------

const responderError = (res, codigo, mensaje) => {
    return res.status(codigo).json({
        codigo,
        estado: "error",
        datos: { mensaje }
    });
};

const errorInterno = (res) => responderError(res, 500, "Error interno del servidor");

// GET /api/favoritos?categoria=&buscar=&orden=&calificacion_min=&pagina=&limite=
//
// Los comercios guardados, con la misma forma y los mismos filtros que GET /api/comercios
// (tambien orden y calificacion_min): los dos listados salen de consultarComercios. Un
// comercio dado de baja no aparece.
const listarFavoritos = async (req, res) => {
    try {
        const filtros = leerFiltrosCatalogo(req.query);

        if (filtros.error) {
            return responderError(res, 400, filtros.error);
        }

        const { comercios, total } = await consultarComercios(database, {
            ...filtros,
            favoritosDe: req.clienteId
        });

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                comercios,
                paginacion: { pagina: filtros.pagina, limite: filtros.limite, total }
            }
        });

    } catch (error) {
        return errorInterno(res);
    }
};

// GET /api/favoritos/ids
//
// Solo los ids, para pintar los corazones del catalogo sin traer los comercios enteros.
// Los comercios dados de baja no cuentan, igual que en el listado.
const listarIdsFavoritos = async (req, res) => {
    try {
        const [filas] = await database.query(
            `SELECT f.comercio_id
             FROM favoritos f
             INNER JOIN comercios c ON c.id = f.comercio_id
             WHERE f.cliente_id = ? AND c.activo = TRUE
             ORDER BY f.comercio_id ASC`,
            [req.clienteId]
        );

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: { ids: filas.map((fila) => fila.comercio_id) }
        });

    } catch (error) {
        return errorInterno(res);
    }
};

// PUT /api/favoritos/:comercioId
//
// Idempotente: 201 si es nuevo, 200 si ya estaba. Primero se comprueba que el comercio
// exista y este activo (un comercio dado de baja no se puede guardar, y se contesta como si
// no existiera, igual que GET /api/comercios/:id). Despues INSERT IGNORE: si el par ya
// estaba, no inserta nada y affectedRows es 0.
const guardarFavorito = async (req, res) => {
    try {
        const comercioId = obtenerIdValido(req.params.comercioId);

        if (comercioId === null) {
            return responderError(res, 400, "El id del comercio debe ser un número válido");
        }

        const [comercios] = await database.query(
            `SELECT id, nombre FROM comercios WHERE id = ? AND activo = TRUE`,
            [comercioId]
        );

        if (comercios.length === 0) {
            return responderError(res, 404, "Comercio no encontrado");
        }

        const [resultado] = await database.query(
            `INSERT IGNORE INTO favoritos (cliente_id, comercio_id) VALUES (?, ?)`,
            [req.clienteId, comercioId]
        );

        const esNuevo = resultado.affectedRows === 1;
        const nombre = comercios[0].nombre;

        return res.status(esNuevo ? 201 : 200).json({
            codigo: esNuevo ? 201 : 200,
            estado: "exito",
            datos: {
                mensaje: esNuevo
                    ? `Guardaste ${nombre} en tus favoritos`
                    : `${nombre} ya estaba en tus favoritos`,
                comercio_id: comercioId
            }
        });

    } catch (error) {
        return errorInterno(res);
    }
};

// DELETE /api/favoritos/:comercioId
//
// Idempotente: contesta 200 haya estado o no. A quien lo saca no le importa si ya no
// estaba; lo que importa es que despues no esta.
const quitarFavorito = async (req, res) => {
    try {
        const comercioId = obtenerIdValido(req.params.comercioId);

        if (comercioId === null) {
            return responderError(res, 400, "El id del comercio debe ser un número válido");
        }

        await database.query(
            `DELETE FROM favoritos WHERE cliente_id = ? AND comercio_id = ?`,
            [req.clienteId, comercioId]
        );

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: { mensaje: "Sacaste el comercio de tus favoritos" }
        });

    } catch (error) {
        return errorInterno(res);
    }
};

module.exports = {
    listarFavoritos,
    listarIdsFavoritos,
    guardarFavorito,
    quitarFavorito
};
