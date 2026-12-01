// Junta los datos de la demo ya listos para cargar: a cada comercio le suma lo que sale de calcularse
// (su correo, su CUIT, sus franjas y el texto del horario) y a cada direccion, las coordenadas que
// resolvio resolver-direcciones.js. No toca la base ni la red.

const path = require('path');
const { parsearHorario, textoHorario, asignarCuits, slug, emailDeComercio, rutaLogo, rutaImagenProducto } = require('../lib');
const CIUDADES = require('./ciudades');
const comercios = require('./comercios');
const { clientes, repartidores, COMENTARIOS_POR_PUNTAJE, COMENTARIOS_POR_RUBRO } = require('./personas');
const catalogos = require('./catalogos');
const direcciones = require('./direcciones.json');

// { direccionTexto, lat, lon } de una entrada. Los comercios de la semilla traen sus coordenadas; las
// demas se buscan en direcciones.json (null si todavia no se resolvieron: lo marca validar-datos.js).
const ubicar = (entrada) => {
    if (entrada.lat !== undefined) {
        return { direccionTexto: `${entrada.direccion}, ${CIUDADES[entrada.ciudad].nombre}`, lat: entrada.lat, lon: entrada.lon };
    }

    const resuelta = direcciones[`${entrada.direccion}|${entrada.ciudad}`];

    return resuelta
        ? { direccionTexto: resuelta.direccion, lat: resuelta.lat, lon: resuelta.lon }
        : { direccionTexto: null, lat: null, lon: null };
};

const cargarDatos = () => {
    const cuits = asignarCuits(comercios);

    return {
        comercios: comercios.map((comercio, indice) => {
            const franjas = comercio.horario ? parsearHorario(comercio.horario) : [];

            return {
                ...comercio,
                ...ubicar(comercio),
                slug: slug(comercio.nombre),
                email: emailDeComercio(comercio),
                cuit: cuits[indice],
                franjas,
                horarioTexto: comercio.horarioTexto ?? textoHorario(franjas)
            };
        }),
        clientes: clientes.map((cliente) => ({ ...cliente, ...ubicar(cliente) })),
        repartidores,
        comentariosPorPuntaje: COMENTARIOS_POR_PUNTAJE,
        comentariosPorRubro: COMENTARIOS_POR_RUBRO,
        ...catalogos
    };
};

// ---------------------------------------------------------------------------
// Imagenes
// ---------------------------------------------------------------------------

// Donde las deja generar-imagenes.js y de donde las toma cargar-demo.js
const CARPETA_IMAGENES = path.join(__dirname, '..', 'imagenes');

// De que catalogo salen los productos de un comercio, para armar la ruta de su imagen (ver lib.js)
const origenDelCatalogo = (comercio) =>
    comercio.propios ? `propios/${comercio.propios}` : `rubros/${slug(comercio.rubro)}`;

const origenDeExtras = (comercio) => `extras/${comercio.extras}`;

// Todas las imagenes que tiene que haber: el logo de cada comercio y un dibujo por cada producto de cada
// catalogo (se generan todos, no solo los que despues elige cada comercio). rubro dice con que estilo de
// color se dibuja.
const listarImagenes = (datos) => {
    const imagenes = datos.comercios.map((comercio) => ({ tipo: 'logo', ruta: rutaLogo(comercio), comercio, rubro: comercio.rubro }));

    for (const [rubro, productos] of Object.entries(datos.CATALOGOS)) {
        for (const producto of productos) {
            imagenes.push({ tipo: 'producto', ruta: rutaImagenProducto(`rubros/${slug(rubro)}`, producto), producto, rubro });
        }
    }

    // Un catalogo propio o unos extras se dibujan con el estilo del rubro del comercio que los usa
    for (const [clave, productos] of Object.entries(datos.PROPIOS)) {
        const dueno = datos.comercios.find((comercio) => comercio.propios === clave);

        for (const producto of productos) {
            imagenes.push({ tipo: 'producto', ruta: rutaImagenProducto(`propios/${clave}`, producto), producto, rubro: dueno.rubro });
        }
    }

    for (const [clave, productos] of Object.entries(datos.EXTRAS)) {
        const dueno = datos.comercios.find((comercio) => comercio.extras === clave);

        for (const producto of productos) {
            imagenes.push({ tipo: 'producto', ruta: rutaImagenProducto(`extras/${clave}`, producto), producto, rubro: dueno.rubro });
        }
    }

    return imagenes;
};

module.exports = { cargarDatos, listarImagenes, origenDelCatalogo, origenDeExtras, CARPETA_IMAGENES };
