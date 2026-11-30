const express = require('express');
const router = express.Router();
const {
    calificarPedido,
    listarCalificacionesDeComercio
} = require('../controllers/calificacion.controller');
const { verificarToken, verificarRol } = require('../middlewares/autenticacion.middleware');
const { resolverCliente } = require('../middlewares/cliente.middleware');

// Calificar es del cliente dueño del pedido: token valido -> rol cliente -> req.clienteId
// resuelto contra la base. La misma cadena que el carrito y los favoritos.
const soloCliente = [verificarToken, verificarRol('cliente'), resolverCliente];

router.post('/pedidos/:id/calificacion', soloCliente, calificarPedido);

// Las opiniones de un comercio son publicas, como el resto del catalogo: se pueden mirar sin cuenta
router.get('/comercios/:id/calificaciones', listarCalificacionesDeComercio);

module.exports = router;
