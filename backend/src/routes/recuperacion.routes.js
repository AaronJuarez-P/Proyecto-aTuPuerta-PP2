const express = require('express');
const router = express.Router();
const { pedirCodigoRecuperacion, confirmarRecuperacion } = require('../controllers/recuperacion.controller');
const { limitadorRecuperacion, limitadorEnvioCodigos } = require('../middlewares/limites.middleware');

// Recuperar la contraseña con un codigo por correo.
//
// El pedido manda un correo, asi que lleva el limite de envios (solo cuenta con
// EMAIL_MODO=smtp). La confirmacion es donde se prueban los codigos: cada codigo
// incorrecto cuenta como intento fallido, con un contador propio que no comparte con los
// logins (ver limitadorRecuperacion).
router.post('/recuperarContrasena', limitadorEnvioCodigos, pedirCodigoRecuperacion);
router.post('/recuperarContrasena/confirmar', limitadorRecuperacion, confirmarRecuperacion);

module.exports = router;
