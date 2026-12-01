// Las reglas que tienen que cumplir los datos de la demo antes de tocar la base. Las corren
// prueba-demo.js y cargar-demo.js (con --validar, o siempre antes de cargar). No usan la base ni la red.
//
// validarDatos() devuelve { reglas: [{ nombre, errores: [...] }] }: una regla esta bien si no tiene errores.

const fs = require('fs');
const path = require('path');
const { esCuitValido, esEmailValido, esDniValido } = require('../../src/utils/validacion');
const { validarFranjas, estadoHorario } = require('../../src/services/horario.service');
const { validarLicencia } = require('../../src/services/repartidor.service');
const { distanciaHaversineKm } = require('../../src/services/maps.service');
const { cargarDatos, listarImagenes, CARPETA_IMAGENES } = require('./datos');
const { RECORRIDO_MAXIMO_KM } = require('./plan');
const CIUDADES = require('./datos/ciudades');
const { sinTildes } = require('./lib');

// Cuantos comercios hay de cada rubro
const COMERCIOS_POR_RUBRO = {
    'Supermercado': 4, 'Almacén': 3, 'Verdulería': 4, 'Panadería': 4, 'Kiosco': 4, 'Bebidas': 3, 'Farmacia': 4,
    'Perfumería': 2, 'Librería': 4, 'Ferretería': 4, 'Indumentaria': 4, 'Calzado': 2, 'Mascotas': 3,
    'Electrónica': 3, 'Juguetería': 2
};

// Los rubros a los que apuntan los cuatro enlaces de la portada (Landing.jsx)
const RUBROS_DE_LA_PORTADA = ['Supermercado', 'Librería', 'Ferretería', 'Indumentaria'];

// Hasta cuantos productos puede mostrar un comercio (ver cargar-demo.js)
const MAXIMO_DE_PRODUCTOS = 13;

// Los momentos de la presentacion (martes, a la tarde) en que casi todos tienen que estar abiertos
const MOMENTOS_DE_LA_PRESENTACION = ['12:00:00', '13:30:00', '15:00:00', '16:30:00', '18:00:00'];

// La app no limita la distancia de un pedido (solo el tope de la columna), pero el generador de pedidos
// (plan.js) no empareja a un cliente con un comercio mas lejos que RECORRIDO_MAXIMO_KM. Es el recorrido de
// maps.service.js en modo mock: la linea recta por el factor de callejero (MAPS_FACTOR_RUTA, 1,3 por defecto).
// Cada comercio necesita clientes a su alcance para poder tener pedidos.
const CLIENTES_CERCA_MINIMO = 10;
const FACTOR_DE_RUTA = 1.3;

const recorridoKm = (comercio, cliente) =>
    distanciaHaversineKm(
        { latitud: comercio.lat, longitud: comercio.lon },
        { latitud: cliente.lat, longitud: cliente.lon }
    ) * FACTOR_DE_RUTA;

const normalizar = (texto) => sinTildes(texto).toLowerCase().trim();

const repetidos = (valores) => {
    const vistos = new Set();
    const repetidos = new Set();

    for (const valor of valores) {
        if (vistos.has(valor)) {
            repetidos.add(valor);
        }

        vistos.add(valor);
    }

    return [...repetidos];
};

const validarDatos = () => {
    const datos = cargarDatos();
    const { comercios, clientes, repartidores } = datos;
    const reglas = [];

    const regla = (nombre, comprobar) => {
        const errores = [];

        try {
            comprobar((mensaje) => errores.push(mensaje));
        } catch (error) {
            errores.push(`la regla se cortó: ${error.message}`);
        }

        reglas.push({ nombre, errores });
    };

    regla('hay 50 comercios y dos son los de la semilla (Librería del Sur y Ferretería Central)', (falla) => {
        if (comercios.length !== 50) {
            falla(`hay ${comercios.length} comercios y tienen que ser 50`);
        }

        const semilla = comercios.filter((comercio) => comercio.semilla).map((comercio) => comercio.nombre).sort();

        if (JSON.stringify(semilla) !== JSON.stringify(['Ferretería Central', 'Librería del Sur'])) {
            falla(`los de la semilla son ${JSON.stringify(semilla)}`);
        }
    });

    regla('los nombres, los correos y los CUIT de los comercios no se repiten y los CUIT son válidos', (falla) => {
        for (const [campo, valores] of [
            ['nombre', comercios.map((comercio) => normalizar(comercio.nombre))],
            ['correo', comercios.map((comercio) => comercio.email.toLowerCase())],
            ['CUIT', comercios.map((comercio) => comercio.cuit)]
        ]) {
            for (const valor of repetidos(valores)) {
                falla(`${campo} repetido: ${valor}`);
            }
        }

        for (const comercio of comercios.filter((c) => !c.semilla && !esCuitValido(c.cuit))) {
            falla(`${comercio.nombre}: CUIT no válido (${comercio.cuit})`);
        }
    });

    regla('cada comercio tiene un rubro con catálogo y con estilo, y una ciudad conocida', (falla) => {
        for (const comercio of comercios) {
            if (!comercio.propios && !datos.CATALOGOS[comercio.rubro]) {
                falla(`${comercio.nombre}: el rubro "${comercio.rubro}" no tiene catálogo`);
            }

            if (!datos.ESTILO_RUBRO[comercio.rubro]) {
                falla(`${comercio.nombre}: el rubro "${comercio.rubro}" no tiene estilo`);
            }

            if (!CIUDADES[comercio.ciudad]) {
                falla(`${comercio.nombre}: ciudad desconocida "${comercio.ciudad}"`);
            }
        }
    });

    regla('hay los comercios previstos en cada rubro y las dos ciudades están equilibradas (22 a 28)', (falla) => {
        for (const [rubro, esperados] of Object.entries(COMERCIOS_POR_RUBRO)) {
            const hay = comercios.filter((comercio) => comercio.rubro === rubro).length;

            if (hay !== esperados) {
                falla(`${rubro}: hay ${hay} y tienen que ser ${esperados}`);
            }
        }

        for (const ciudad of Object.keys(CIUDADES)) {
            const hay = comercios.filter((comercio) => comercio.ciudad === ciudad).length;

            if (hay < 22 || hay > 28) {
                falla(`${ciudad}: ${hay} comercios`);
            }
        }
    });

    regla('los textos entran en las columnas de la base (nombre 100, rubro 50, dirección 200, horario 100, correo 150)', (falla) => {
        for (const comercio of comercios) {
            const largos = [
                ['nombre', comercio.nombre, 100], ['rubro', comercio.rubro, 50], ['dirección', comercio.direccionTexto ?? '', 200],
                ['horario', comercio.horarioTexto, 100], ['correo', comercio.email, 150]
            ];

            for (const [campo, texto, maximo] of largos) {
                if (texto.length === 0 || texto.length > maximo) {
                    falla(`${comercio.nombre}: ${campo} de ${texto.length} caracteres (máximo ${maximo})`);
                }
            }

            if (!esEmailValido(comercio.email)) {
                falla(`${comercio.nombre}: correo no válido (${comercio.email})`);
            }
        }
    });

    regla('los horarios son válidos y solo los dos de la semilla quedan sin franjas', (falla) => {
        for (const comercio of comercios) {
            if (comercio.franjas.length === 0) {
                if (!comercio.semilla) {
                    falla(`${comercio.nombre}: sin horario`);
                }

                continue;
            }

            const { error } = validarFranjas(comercio.franjas);

            if (error) {
                falla(`${comercio.nombre}: ${error}`);
            }
        }
    });

    regla('los colores son hexadecimales y no se repiten', (falla) => {
        for (const comercio of comercios) {
            if (!/^#[0-9a-f]{6}$/i.test(comercio.color)) {
                falla(`${comercio.nombre}: color no válido (${comercio.color})`);
            }
        }

        for (const color of repetidos(comercios.map((comercio) => comercio.color.toLowerCase()))) {
            falla(`color repetido: ${color}`);
        }
    });

    regla('la popularidad y la calificación son coherentes (2 recién llegados sin calificar, el resto entre 3,5 y 5)', (falla) => {
        const nuevos = comercios.filter((comercio) => comercio.pop === 0);

        if (nuevos.length !== 2) {
            falla(`hay ${nuevos.length} comercios recién llegados y tienen que ser 2`);
        }

        for (const comercio of comercios) {
            if (!Number.isInteger(comercio.pop) || comercio.pop < 0 || comercio.pop > 5) {
                falla(`${comercio.nombre}: popularidad ${comercio.pop}`);
            }

            const sinCalificar = comercio.pop === 0;

            if (sinCalificar ? comercio.rating !== null : !(comercio.rating >= 3.5 && comercio.rating <= 5)) {
                falla(`${comercio.nombre}: calificación ${comercio.rating}`);
            }
        }
    });

    regla('cada dirección tiene coordenadas dentro de su ciudad y ninguna se repite', (falla) => {
        const puntos = [];

        for (const entrada of [...comercios, ...clientes]) {
            const etiqueta = entrada.nombre;

            if (entrada.lat === null || entrada.lon === null || !entrada.direccionTexto) {
                falla(`${etiqueta}: la dirección "${entrada.direccion}" no tiene coordenadas (correr resolver-direcciones.js)`);
                continue;
            }

            const [latMin, latMax, lonMin, lonMax] = CIUDADES[entrada.ciudad].recuadro;

            if (entrada.lat < latMin || entrada.lat > latMax || entrada.lon < lonMin || entrada.lon > lonMax) {
                falla(`${etiqueta}: ${entrada.lat}, ${entrada.lon} cae fuera de ${CIUDADES[entrada.ciudad].nombre}`);
            }

            puntos.push(`${entrada.lat},${entrada.lon}`);
        }

        for (const punto of repetidos(puntos)) {
            falla(`dos direcciones tienen las mismas coordenadas: ${punto}`);
        }
    });

    regla(`los catálogos tienen productos válidos, sin repetidos, con ${MAXIMO_DE_PRODUCTOS + 1} o más y en 3 o más categorías`, (falla) => {
        const catalogos = { ...datos.CATALOGOS, ...Object.fromEntries(Object.entries(datos.PROPIOS).map(([clave, lista]) => [`propio:${clave}`, lista])) };

        for (const [nombre, productos] of Object.entries(catalogos)) {
            if (productos.length <= MAXIMO_DE_PRODUCTOS) {
                falla(`${nombre}: solo ${productos.length} productos`);
            }

            if (new Set(productos.map((producto) => producto.categoria)).size < 3) {
                falla(`${nombre}: menos de 3 categorías`);
            }

            for (const nombreProducto of repetidos(productos.map((producto) => normalizar(producto.nombre)))) {
                falla(`${nombre}: producto repetido "${nombreProducto}"`);
            }

            for (const producto of productos) {
                const donde = `${nombre} / ${producto.nombre}`;

                if (!producto.nombre || producto.nombre.length > 100) {
                    falla(`${donde}: nombre vacío o de más de 100 caracteres`);
                }

                if (!producto.categoria || producto.categoria.length > 50) {
                    falla(`${donde}: categoría vacía o de más de 50 caracteres`);
                }

                if (!(producto.precio > 0 && producto.precio < 99999999)) {
                    falla(`${donde}: precio ${producto.precio}`);
                }

                if (!Number.isInteger(producto.stock) || producto.stock < 0) {
                    falla(`${donde}: stock ${producto.stock}`);
                }

                if (!producto.emoji || !producto.descripcion) {
                    falla(`${donde}: sin emoji o sin descripción`);
                }
            }
        }
    });

    regla('los catálogos propios y los productos extra que citan los comercios existen', (falla) => {
        for (const comercio of comercios) {
            if (comercio.propios && !datos.PROPIOS[comercio.propios]) {
                falla(`${comercio.nombre}: no existe el catálogo propio "${comercio.propios}"`);
            }

            if (comercio.extras && !datos.EXTRAS[comercio.extras]) {
                falla(`${comercio.nombre}: no existen los extras "${comercio.extras}"`);
            }
        }
    });

    regla('los clientes tienen correo válido y distinto, y hay de las dos ciudades (10 o más de cada una)', (falla) => {
        for (const cliente of clientes) {
            if (!esEmailValido(cliente.email) || cliente.nombre.length > 100 || cliente.direccionTexto?.length > 200) {
                falla(`${cliente.nombre}: correo, nombre o dirección no válidos`);
            }
        }

        for (const correo of repetidos(clientes.map((cliente) => cliente.email.toLowerCase()))) {
            falla(`correo de cliente repetido: ${correo}`);
        }

        for (const ciudad of Object.keys(CIUDADES)) {
            const hay = clientes.filter((cliente) => cliente.ciudad === ciudad).length;

            if (hay < 10) {
                falla(`${ciudad}: solo ${hay} clientes`);
            }
        }
    });

    regla('los repartidores tienen DNI, licencia y patente válidos, y distintos', (falla) => {
        for (const repartidor of repartidores) {
            const licencia = repartidor.vehiculo === 'bicicleta' ? 'No aplica' : repartidor.dni;

            if (!esDniValido(repartidor.dni)) {
                falla(`${repartidor.nombre}: DNI no válido (${repartidor.dni})`);
            }

            const errorDeLicencia = validarLicencia({ tipo_vehiculo: repartidor.vehiculo, numero_licencia: licencia, dni: repartidor.dni });

            if (errorDeLicencia) {
                falla(`${repartidor.nombre}: ${errorDeLicencia}`);
            }

            if (!repartidor.patente || repartidor.patente.length > 10) {
                falla(`${repartidor.nombre}: patente "${repartidor.patente}"`);
            }
        }

        for (const [campo, valores] of [
            ['DNI', repartidores.map((repartidor) => repartidor.dni)],
            ['patente', repartidores.map((repartidor) => repartidor.patente)]
        ]) {
            for (const valor of repetidos(valores)) {
                falla(`${campo} de repartidor repetido: ${valor}`);
            }
        }
    });

    regla('ningún correo se repite entre comercios, clientes y repartidores, y todos son válidos', (falla) => {
        const correos = [...comercios, ...clientes, ...repartidores].map((persona) => persona.email.toLowerCase());

        for (const correo of repetidos(correos)) {
            falla(`correo repetido: ${correo}`);
        }

        for (const persona of [...clientes, ...repartidores].filter((p) => !esEmailValido(p.email))) {
            falla(`${persona.nombre}: correo no válido`);
        }
    });

    regla('la portada tiene comercios en sus cuatro rubros (Supermercado, Librería, Ferretería, Indumentaria)', (falla) => {
        for (const rubro of RUBROS_DE_LA_PORTADA) {
            if (!comercios.some((comercio) => comercio.rubro === rubro)) {
                falla(`no hay ningún comercio de ${rubro}`);
            }
        }
    });

    regla('el martes a la tarde (12:00, 13:30, 15:00, 16:30 y 18:00) está abierto el 85 % o más', (falla) => {
        for (const hora of MOMENTOS_DE_LA_PRESENTACION) {
            const abiertos = comercios.filter((comercio) =>
                comercio.franjas.length === 0 || estadoHorario(comercio.franjas, { dia: 2, hora }).abierto === true
            ).length;

            if (abiertos / comercios.length < 0.85) {
                falla(`a las ${hora} están abiertos ${abiertos} de ${comercios.length}`);
            }
        }
    });

    regla('dos comercios no abren los martes, cinco tienen horario cortado y tres atienden las 24 h', (falla) => {
        const conHorario = comercios.filter((comercio) => comercio.franjas.length > 0);
        const cierranElMartes = conHorario.filter((comercio) => !comercio.franjas.some((franja) => franja.dia === 2));
        const cortados = conHorario.filter((comercio) =>
            [1, 2, 3, 4, 5, 6, 7].some((dia) => comercio.franjas.filter((franja) => franja.dia === dia).length > 1)
        );
        const todoElDia = conHorario.filter((comercio) =>
            comercio.franjas.length === 7 && comercio.franjas.every((franja) => franja.abre === '00:00' && franja.cierra === '24:00')
        );

        if (cierranElMartes.length !== 2) {
            falla(`cierran los martes ${cierranElMartes.length}: ${cierranElMartes.map((c) => c.nombre).join(', ')}`);
        }

        if (cortados.length !== 5) {
            falla(`tienen horario cortado ${cortados.length}: ${cortados.map((c) => c.nombre).join(', ')}`);
        }

        if (todoElDia.length !== 3) {
            falla(`atienden las 24 h ${todoElDia.length}: ${todoElDia.map((c) => c.nombre).join(', ')}`);
        }
    });

    regla('cada comercio y cada producto de los catálogos tiene su imagen WebP (de 1 a 150 KB)', (falla) => {
        const faltan = [];

        for (const { ruta } of listarImagenes(datos)) {
            const archivo = path.join(CARPETA_IMAGENES, ruta);

            if (!fs.existsSync(archivo)) {
                faltan.push(ruta);
                continue;
            }

            const bytes = fs.readFileSync(archivo);
            const esWebp = bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';

            if (!esWebp || bytes.length < 1024 || bytes.length > 150 * 1024) {
                falla(`${ruta}: no es un WebP de 1 a 150 KB (${bytes.length} bytes)`);
            }
        }

        if (faltan.length > 0) {
            falla(`faltan ${faltan.length} imágenes, por ejemplo ${faltan.slice(0, 3).join(', ')} (correr generar-imagenes.js)`);
        }
    });

    regla(`cada comercio tiene ${CLIENTES_CERCA_MINIMO} o más clientes a ${RECORRIDO_MAXIMO_KM} km o menos de recorrido`, (falla) => {
        for (const comercio of comercios) {
            const cerca = clientes.filter((cliente) => recorridoKm(comercio, cliente) <= RECORRIDO_MAXIMO_KM).length;

            if (cerca < CLIENTES_CERCA_MINIMO) {
                falla(`${comercio.nombre}: solo ${cerca} clientes a ${RECORRIDO_MAXIMO_KM} km o menos`);
            }
        }
    });

    return { reglas, datos };
};

module.exports = { validarDatos, COMERCIOS_POR_RUBRO, MAXIMO_DE_PRODUCTOS };
