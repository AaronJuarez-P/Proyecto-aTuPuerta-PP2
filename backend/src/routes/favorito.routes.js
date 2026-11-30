const express = require('express');
const router = express.Router();
const {
    listarFavoritos,
    listarIdsFavoritos,
    guardarFavorito,
    quitarFavorito
} = require('../controllers/favorito.controller');
const { verificarToken, verificarRol } = require('../middlewares/autenticacion.middleware');
const { resolverCliente } = require('../middlewares/cliente.middleware');

// Los favoritos son siempre del cliente autenticado: token valido -> rol cliente ->
// req.clienteId resuelto contra la base. La misma cadena que el carrito y los pagos.
const soloCliente = [verificarToken, verificarRol('cliente'), resolverCliente];

// Los comercios guardados, con la misma forma que GET /api/comercios
router.get('/favoritos', soloCliente, listarFavoritos);

// Solo los ids, para pintar los corazones. /favoritos/ids no choca con /favoritos/:comercioId
// porque esa ruta solo existe para PUT y DELETE.
router.get('/favoritos/ids', soloCliente, listarIdsFavoritos);

router.put('/favoritos/:comercioId', soloCliente, guardarFavorito);
router.delete('/favoritos/:comercioId', soloCliente, quitarFavorito);

module.exports = router;
