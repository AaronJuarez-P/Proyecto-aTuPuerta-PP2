const express = require('express');
const router = express.Router();
const {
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
} = require('../controllers/comercio.controller');
const { verificarToken, verificarRol } = require('../middlewares/autenticacion.middleware');
const { resolverComercio } = require('../middlewares/comercio.middleware');
const { recibirImagen } = require('../middlewares/imagen.middleware');

// Cadena de middlewares: token valido -> rol comercio -> req.comercioId resuelto contra
// la base. Misma forma que en producto.routes.js.
const soloComercio = [verificarToken, verificarRol('comercio'), resolverComercio];

// CU03 - Explorar comercios. Son publicos: el catalogo se puede mirar sin cuenta
router.get('/comercios', listarComercios);
router.get('/comercios/:id', obtenerComercio);
router.get('/comercios/:id/productos', listarProductosDeComercio);

// El comercio atiende un pedido propio en tres pasos: lo acepta, empieza a prepararlo y lo marca
// listo (semana 7; aceptar y preparar, 30/11)
router.patch('/comercios/pedidos/:id/aceptar', soloComercio, aceptarPedido);
router.patch('/comercios/pedidos/:id/preparar', soloComercio, prepararPedido);
router.patch('/comercios/pedidos/:id/subir', soloComercio, subirPedido);

// Lo del comercio autenticado va en singular, /comercio/..., igual que /repartidor/...
// En plural chocaria con /comercios/:id, que es publico y se tragaria /comercios/ventas
// con "ventas" como id.

// Semana 3 (CU12) - Perfil del comercio
router.get('/comercio/perfil', soloComercio, obtenerPerfilComercio);
router.patch('/comercio/perfil', soloComercio, actualizarPerfilComercio);

// Horario de atencion: las franjas en las que atiende, y si ahora esta abierto o cerrado
router.get('/comercio/horarios', soloComercio, obtenerMiHorario);
router.put('/comercio/horarios', soloComercio, guardarMiHorario);

// Logo del comercio. El archivo viaja como multipart/form-data en el campo imagen, y
// recibirImagen va despues de soloComercio: sin sesion valida no se lee ningun archivo.
router.put('/comercio/logo', soloComercio, recibirImagen, subirLogo);
router.delete('/comercio/logo', soloComercio, quitarLogo);

// Semana 12 (CU17) - Historial de ventas
router.get('/comercio/ventas', soloComercio, listarVentas);
router.get('/comercio/ventas/:id', soloComercio, obtenerVenta);

module.exports = router;
