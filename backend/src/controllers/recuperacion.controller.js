const bcrypt = require('bcryptjs');
const database = require('../database/database');
const { verificacionActiva, exponeCodigo, enviarCodigoRecuperacion } = require('../services/email.service');
const {
    MINUTOS_VIGENCIA,
    INTENTOS_MAXIMOS,
    SEGUNDOS_REENVIO,
    generarCodigo,
    hashearCodigo,
    codigoCoincide,
    esCodigoBienFormado
} = require('../services/verificacion.service');
const { esEmailValido, esContrasenaValida } = require('../utils/validacion');

// ---------------------------------------------------------------------------
// Recuperar la contraseña
//
// POST /api/recuperarContrasena manda un codigo de 6 dígitos al correo de una cuenta
// activa y lo guarda (como HMAC) en recuperaciones_contrasena. La confirmacion, en
// POST /api/recuperarContrasena/confirmar, lo compara y, si coincide, cambia
// usuarios.contrasena. Es el mismo esquema que la verificacion del correo al registrarse
// (registro.controller.js): codigo con vencimiento, intentos, una espera entre envios y
// el envio fuera de toda transaccion. Cambia que aca la persona ya tiene cuenta, y por eso:
//
// - El codigo NUNCA viaja en la respuesta, tampoco con EMAIL_MODO=mock. Sale por correo
//   (smtp) o por la consola del backend (mock y consola). Con un codigo_mock, quien
//   llegue a la API le cambiaria la contraseña a cualquier cuenta con saber el correo.
// - El pedido contesta siempre lo mismo, exista o no la cuenta (y este o no en la
//   espera), para que no sirva para averiguar que correos tienen cuenta.
// - Funciona para cualquier cuenta activa (cliente, comercio, repartidor o administrador):
//   la contraseña es una sola por cuenta. No cierra las sesiones abiertas, igual que
//   cambiarla desde el perfil.
// ---------------------------------------------------------------------------

const responderError = (res, codigo, mensaje, extra = {}) => {
    return res.status(codigo).json({
        codigo,
        estado: "error",
        datos: { mensaje, ...extra }
    });
};

// A quien pullea el codigo y todavia no corrio la migracion, el 500 solo no le dice nada
const avisarSiFaltaLaTabla = (error) => {
    if (error?.code === 'ER_NO_SUCH_TABLE' && String(error.message).includes('recuperaciones_contrasena')) {
        console.error("Falta la tabla recuperaciones_contrasena: corré scripts/migraciones/20261128_recuperaciones_contrasena.sql, o reimportá scripts/aTuPuerta.sql.");
        return true;
    }

    return false;
};

// Separa este codigo del de la verificacion del registro (ver hashearCodigo)
const PROPOSITO = 'recuperacion-contrasena';

const SIN_RECUPERACION = "La recuperación de la contraseña no está disponible: este servidor no manda correos (EMAIL_MODO=off).";
const SIN_CORREO = "No pudimos mandarte el correo con el código. Probá de nuevo en unos minutos.";

// El mismo texto para "no hay codigo", "ya vencio", "la cuenta no existe" y "esta
// suspendida": ninguno tiene que delatar cual es.
const CODIGO_INCORRECTO_O_VENCIDO = "El código no es correcto o venció. Pedí uno nuevo.";

// La unica respuesta del pedido de codigo (202 y no 200: se acepto, pero el cambio de la
// contraseña todavia no existe). Sale de una sola funcion para que los tres casos (no hay
// cuenta, esta en la espera, se mando) sean identicos campo por campo.
//
// email es lo que escribio la persona, no el de la cuenta. modo_prueba depende solo del
// modo del backend: el front lo usa para avisar "el codigo esta en la terminal del
// backend", y si dependiera de la cuenta delataria cuales existen. exponeCodigo() es true
// solo con EMAIL_MODO=mock, el unico modo en que no hay correo ni pantalla para el codigo.
const responderPedidoAceptado = (res, email) => {
    return res.status(202).json({
        codigo: 202,
        estado: "exito",
        datos: {
            mensaje: "Si el correo corresponde a una cuenta, te mandamos un código.",
            email,
            minutos_vigencia: MINUTOS_VIGENCIA,
            segundos_reenvio: SEGUNDOS_REENVIO,
            modo_prueba: exponeCodigo()
        }
    });
};

// Manda el codigo y devuelve si salio. Si no salio libera la espera entre codigos
// (ultimo_envio_en = NULL): nadie recibio nada, asi que hay que poder reintentar
// enseguida en vez de esperar por un correo que nunca se mando.
const mandarCodigo = async (usuarioId, email, codigoRecuperacion) => {
    try {
        await enviarCodigoRecuperacion({ email, codigo: codigoRecuperacion, minutos: MINUTOS_VIGENCIA });
        return true;
    } catch (error) {
        console.error(`[email] No se pudo mandar el código de recuperación: ${error.message}`);

        await database.query(
            `UPDATE recuperaciones_contrasena SET ultimo_envio_en = NULL WHERE usuario_id = ?`,
            [usuarioId]
        ).catch(() => {});

        return false;
    }
};

// POST /api/recuperarContrasena
// Body: { "email": "..." }
//
// 202 siempre igual, haya o no cuenta. Los unicos errores son los que no dependen de la
// cuenta: 400 por un email mal escrito, 503 por EMAIL_MODO=off o porque el correo no salio.
const pedirCodigoRecuperacion = async (req, res) => {
    try {
        // Con off no hay forma de mandar el codigo: mejor decirlo que fingir que salio
        if (!verificacionActiva()) {
            return responderError(res, 503, SIN_RECUPERACION);
        }

        const { email } = req.body ?? {};

        if (typeof email !== "string" || !email.trim()) {
            return responderError(res, 400, "El email es obligatorio");
        }

        if (!esEmailValido(email)) {
            return responderError(res, 400, "El email no tiene un formato válido");
        }

        const emailLimpio = email.trim();

        // Solo cuentas activas: a una suspendida o dada de baja no se le manda nada.
        // Un correo que solo esta en registros_pendientes tampoco tiene cuenta todavia.
        const [usuarios] = await database.query(
            `SELECT id, email FROM usuarios WHERE email = ? AND activo = TRUE`,
            [emailLimpio]
        );

        if (usuarios.length === 0) {
            return responderPedidoAceptado(res, emailLimpio);
        }

        // El codigo va al correo GUARDADO, no al escrito: la base no distingue mayusculas
        // ni tildes, asi que ana@gmáil.com encuentra la cuenta de ana@gmail.com
        const { id: usuarioId, email: emailDeLaCuenta } = usuarios[0];

        const codigoRecuperacion = generarCodigo();
        const codigoHash = hashearCodigo(codigoRecuperacion, PROPOSITO);

        // El WHERE "reserva el turno" de forma atomica, igual que registrarPendiente: si
        // dos pedidos llegan juntos, solo uno afecta la fila y manda el correo
        const [reemplazo] = await database.query(
            `UPDATE recuperaciones_contrasena
             SET codigo_hash = ?, codigo_expira_en = NOW() + INTERVAL ? MINUTE,
                 intentos_fallidos = 0, ultimo_envio_en = NOW()
             WHERE usuario_id = ?
               AND (ultimo_envio_en IS NULL OR ultimo_envio_en <= NOW() - INTERVAL ? SECOND)`,
            [codigoHash, MINUTOS_VIGENCIA, usuarioId, SEGUNDOS_REENVIO]
        );

        if (reemplazo.affectedRows === 0) {
            // O no habia codigo para esta cuenta, o hay uno mandado hace instantes. El
            // INSERT los distingue sin una consulta previa: el UNIQUE por usuario_id
            // rechaza el segundo caso.
            try {
                await database.query(
                    `INSERT INTO recuperaciones_contrasena (usuario_id, codigo_hash, codigo_expira_en, ultimo_envio_en)
                     VALUES (?, ?, NOW() + INTERVAL ? MINUTE, NOW())`,
                    [usuarioId, codigoHash, MINUTOS_VIGENCIA]
                );
            } catch (error) {
                if (error.code !== 'ER_DUP_ENTRY') {
                    throw error;
                }

                // En la espera: se contesta lo mismo y no se manda nada. El codigo
                // anterior sigue valiendo, y avisar "esperá N segundos" diria que hay cuenta.
                return responderPedidoAceptado(res, emailLimpio);
            }
        }

        // Llamada de red, fuera de toda transaccion (misma regla que Mapbox y MercadoPago).
        // Sin el correo no hay nada que hacer, asi que se espera y, si falla, se avisa.
        if (!(await mandarCodigo(usuarioId, emailDeLaCuenta, codigoRecuperacion))) {
            return responderError(res, 503, SIN_CORREO);
        }

        return responderPedidoAceptado(res, emailLimpio);

    } catch (error) {
        avisarSiFaltaLaTabla(error);
        return responderError(res, 500, "Error interno del servidor");
    }
};

// POST /api/recuperarContrasena/confirmar
// Body: { "email": "...", "codigo": "123456", "contrasena_nueva": "..." }
//
// Con el codigo correcto cambia la contraseña y borra el codigo: no sirve dos veces. No
// cierra las sesiones abiertas, igual que cambiarla desde el perfil.
const confirmarRecuperacion = async (req, res) => {
    let connection;
    try {
        if (!verificacionActiva()) {
            return responderError(res, 503, SIN_RECUPERACION);
        }

        const { email, codigo, contrasena_nueva } = req.body ?? {};

        if (typeof email !== "string" || typeof codigo !== "string" || typeof contrasena_nueva !== "string" ||
            !email.trim() || !codigo.trim() || !contrasena_nueva) {
            return responderError(res, 400, "Email, código y contraseña nueva son obligatorios");
        }

        if (!esEmailValido(email)) {
            return responderError(res, 400, "El email no tiene un formato válido");
        }

        if (!esCodigoBienFormado(codigo)) {
            return responderError(res, 400, "El código tiene que ser de 6 dígitos");
        }

        if (!esContrasenaValida(contrasena_nueva)) {
            return responderError(res, 400, "La contraseña nueva tiene que tener entre 8 y 72 caracteres");
        }

        const emailLimpio = email.trim();

        // Antes de buscar la cuenta y fuera de la transaccion: es la parte lenta (unos
        // 70 ms). Si solo se calculara cuando la cuenta existe, el tiempo de respuesta
        // delataria cuales existen.
        const contrasenaHash = await bcrypt.hash(contrasena_nueva, 10);

        const [usuarios] = await database.query(
            `SELECT id FROM usuarios WHERE email = ? AND activo = TRUE`,
            [emailLimpio]
        );

        if (usuarios.length === 0) {
            return responderError(res, 400, CODIGO_INCORRECTO_O_VENCIDO);
        }

        const usuarioId = usuarios[0].id;

        connection = await database.getConnection();
        await connection.beginTransaction();

        // FOR UPDATE: dos pedidos a la vez no cuelan intentos de mas ni cambian la contraseña
        // dos veces. Solo se bloquea esta tabla y no usuarios, para no cruzarse con el
        // DELETE en cascada de eliminarCuentaDefinitivamente.
        //
        // El vencimiento se compara en el SQL, contra el mismo NOW() con el que se guardo:
        // no depende del reloj ni de la zona horaria del backend.
        const [recuperaciones] = await connection.query(
            `SELECT id, codigo_hash, intentos_fallidos, (codigo_expira_en < NOW()) AS vencido
             FROM recuperaciones_contrasena
             WHERE usuario_id = ?
             FOR UPDATE`,
            [usuarioId]
        );

        if (recuperaciones.length === 0) {
            await connection.rollback();
            return responderError(res, 400, CODIGO_INCORRECTO_O_VENCIDO);
        }

        const recuperacion = recuperaciones[0];

        // Antes de mirar el codigo: con los intentos agotados no sirve ni el correcto, que
        // si no el limite seria solo un cartel
        if (recuperacion.intentos_fallidos >= INTENTOS_MAXIMOS) {
            await connection.rollback();
            return responderError(res, 429, "Agotaste los intentos con este código. Pedí uno nuevo.");
        }

        if (recuperacion.vencido) {
            await connection.rollback();
            return responderError(res, 400, CODIGO_INCORRECTO_O_VENCIDO);
        }

        if (!codigoCoincide(codigo.trim(), recuperacion.codigo_hash, PROPOSITO)) {
            await connection.query(
                `UPDATE recuperaciones_contrasena SET intentos_fallidos = intentos_fallidos + 1 WHERE id = ?`,
                [recuperacion.id]
            );

            // commit y no rollback: el intento tiene que quedar contado
            await connection.commit();

            const restantes = INTENTOS_MAXIMOS - recuperacion.intentos_fallidos - 1;
            const mensaje = restantes > 0
                ? `El código no es correcto. Te ${restantes === 1 ? 'queda 1 intento' : `quedan ${restantes} intentos`}.`
                : "El código no es correcto y ya no te quedan intentos. Pedí uno nuevo.";

            return responderError(res, 400, mensaje, { intentos_restantes: restantes });
        }

        // AND activo: si la suspendieron mientras tanto, no se le cambia nada
        const [cambio] = await connection.query(
            `UPDATE usuarios SET contrasena = ? WHERE id = ? AND activo = TRUE`,
            [contrasenaHash, usuarioId]
        );

        if (cambio.affectedRows === 0) {
            await connection.rollback();
            return responderError(res, 400, CODIGO_INCORRECTO_O_VENCIDO);
        }

        await connection.query(
            `DELETE FROM recuperaciones_contrasena WHERE id = ?`,
            [recuperacion.id]
        );

        await connection.commit();

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: { mensaje: "Listo: cambiamos tu contraseña. Iniciá sesión con la nueva." }
        });

    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
            }
        }

        avisarSiFaltaLaTabla(error);
        return responderError(res, 500, "Error interno del servidor");
    } finally {
        if (connection) connection.release();
    }
};

module.exports = { pedirCodigoRecuperacion, confirmarRecuperacion };
