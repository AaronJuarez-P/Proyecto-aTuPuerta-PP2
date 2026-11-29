const { rateLimit } = require('express-rate-limit');
const { enviaCorreos } = require('../services/email.service');

// Limites de pedidos por IP (semana 14).
//
// Los contadores viven en memoria: alcanza mientras el backend corra en un solo
// proceso, que es el mismo supuesto del canal de Socket.IO (ver tiemporeal.service.js).
// Con varias instancias cada una contaria por su lado y haria falta un store compartido.

const numeroDelEntorno = (nombre, porDefecto) => {
    const valor = Number(process.env[nombre]);
    return Number.isFinite(valor) && valor > 0 ? valor : porDefecto;
};

const ventanaMs = () => numeroDelEntorno('RATE_LIMIT_VENTANA_MINUTOS', 15) * 60 * 1000;

// El 429 con el mismo envoltorio { codigo, estado, datos } que el resto de la API: sin
// esto express-rate-limit contesta texto plano y el front tendria que parsear dos
// formatos de error.
const responderLimite = (mensaje) => (req, res, next, opciones) => {
    return res.status(opciones.statusCode).json({
        codigo: opciones.statusCode,
        estado: "error",
        datos: { mensaje }
    });
};

// General, para toda la API. Es generoso a proposito: tiene que frenar a un script que
// martilla el servidor, no a una persona usando la app ni a quien corre las guias de
// Postman de punta a punta.
const limitadorGeneral = rateLimit({
    windowMs: ventanaMs(),
    limit: numeroDelEntorno('RATE_LIMIT_MAX', 1000),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: responderLimite("Demasiadas solicitudes. Esperá unos minutos y volvé a intentar")
});

// Para todo lo que verifica una contraseña: los cuatro logins, los tres registros (los
// de comercio y repartidor comparan la contraseña de una cuenta que ya existe),
// verificar el codigo del registro y pedir otro (comparan la del registro pendiente, y
// verificar ademas es donde se prueban los codigos), cambiar la contraseña y dar de
// baja la cuenta.
//
// Cuenta solo los intentos FALLIDOS (skipSuccessfulRequests): alcanza para que
// adivinar una contraseña probando de a una sea impracticable, y quien entra bien
// nunca se lo cruza.
const limitadorAutenticacion = rateLimit({
    windowMs: ventanaMs(),
    limit: numeroDelEntorno('RATE_LIMIT_LOGIN_MAX', 10),
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: responderLimite("Demasiados intentos fallidos. Esperá unos minutos y volvé a intentar")
});

// Para confirmar la recuperacion de la contraseña (POST /api/recuperarContrasena/
// confirmar), que es donde se prueban los codigos.
//
// Misma regla que limitadorAutenticacion (cuenta solo los intentos FALLIDOS), pero con su
// propio contador: quien se olvido la contraseña suele venir de fallar varios logins, y
// si el contador fuera el mismo quedaria bloqueado justo cuando mas necesita recuperarla.
// Al reves, cada codigo mal tipeado le gastaria intentos de login.
const limitadorRecuperacion = rateLimit({
    windowMs: ventanaMs(),
    limit: numeroDelEntorno('RATE_LIMIT_LOGIN_MAX', 10),
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: responderLimite("Demasiados intentos fallidos. Esperá unos minutos y volvé a intentar")
});

// Para las preguntas al Portero, el asistente de ayuda. En modo rag cada pregunta es una
// llamada a Gemini, que tiene un cupo por minuto y por dia: cuentan todas las preguntas,
// no solo las fallidas, porque lo que se gasta es el cupo.
const limitadorAyuda = rateLimit({
    windowMs: ventanaMs(),
    limit: numeroDelEntorno('RATE_LIMIT_AYUDA_MAX', 30),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: responderLimite("Demasiadas preguntas al Portero. Esperá unos minutos y volvé a intentar")
});

// Para lo que manda un correo: el registro con verificacion y el reenvio del codigo.
//
// Al reves que limitadorAutenticacion, cuenta solo los pedidos que SALEN BIEN
// (skipFailedRequests), que son los que mandaron un correo: una validacion que falla o
// un "esperá para pedir otro" no gastan nada.
//
// Cubre lo que la espera entre codigos no cubre, porque esa es por direccion: un script
// que cambia de correo en cada pedido. Eso gasta el cupo diario de envios de la cuenta
// y le llena la casilla de codigos a gente que nunca se registro.
//
// Solo corre con EMAIL_MODO=smtp. En mock, consola y off no sale ningun correo: no hay nada
// que cuidar, y frenaria justamente la carga de usuarios de prueba.
const limitadorEnvioCodigos = rateLimit({
    windowMs: ventanaMs(),
    limit: numeroDelEntorno('RATE_LIMIT_CODIGOS_MAX', 20),
    skipFailedRequests: true,
    skip: () => !enviaCorreos(),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: responderLimite("Pediste demasiados códigos. Esperá unos minutos y volvé a intentar")
});

module.exports = { limitadorGeneral, limitadorAutenticacion, limitadorRecuperacion, limitadorAyuda, limitadorEnvioCodigos };
