// Prueba de las funciones puras de scripts/demo/lib.js y de los datos de la demo (50 comercios).
// No necesita servidor ni base: solo requiere los modulos del demo y unos pocos del backend.
//
// Uso (desde backend/):
//   node scripts/demo/prueba-demo.js
//
// Sale con codigo distinto de 0 si algo falla. Mismo formato que scripts/prueba-horarios.js.

const { validarFranjas } = require('../../src/services/horario.service');
const { esCuitValido } = require('../../src/utils/validacion');

let pasos = 0;
let fallos = 0;

const verificar = (descripcion, condicion, detalle) => {
    pasos++;

    if (condicion) {
        console.log(`  [OK]    ${descripcion}`);
    } else {
        fallos++;
        console.log(`  [FALLO] ${descripcion}`);
        if (detalle !== undefined) {
            console.log(`          ${detalle}`);
        }
    }
};

// Corre una verificacion que puede explotar (porque la funcion no existe todavia): en vez de cortar
// el script, la cuenta como FALLO y sigue
const intentar = (descripcion, fn) => {
    try {
        const { condicion, detalle } = fn();
        verificar(descripcion, condicion, detalle);
    } catch (error) {
        verificar(descripcion, false, `se cortó: ${error.message}`);
    }
};

let lib = {};
try {
    lib = require('./lib');
} catch (error) {
    console.log(`  (no se pudo cargar ./lib: ${error.message})`);
}

const igual = (obtenido, esperado) => ({
    condicion: JSON.stringify(obtenido) === JSON.stringify(esperado),
    detalle: `esperado ${JSON.stringify(esperado)}, obtenido ${JSON.stringify(obtenido)}`
});

console.log('\nAzar con semilla');

intentar('la misma semilla da la misma secuencia', () => {
    const a = lib.crearAzar('demo');
    const b = lib.crearAzar('demo');
    const sa = [a.siguiente(), a.siguiente(), a.siguiente(), a.siguiente()];
    const sb = [b.siguiente(), b.siguiente(), b.siguiente(), b.siguiente()];
    return igual(sa, sb);
});

intentar('semillas distintas dan secuencias distintas', () => {
    const a = lib.crearAzar('demo');
    const b = lib.crearAzar('otra');
    return { condicion: a.siguiente() !== b.siguiente() };
});

intentar('entero(3, 5) queda en el rango y alcanza los tres valores', () => {
    const azar = lib.crearAzar('rango');
    const vistos = new Set();
    for (let i = 0; i < 1000; i++) {
        vistos.add(azar.entero(3, 5));
    }
    return igual([...vistos].sort(), [3, 4, 5]);
});

intentar('barajar no toca el original y conserva los elementos', () => {
    const original = [1, 2, 3, 4, 5, 6];
    const barajado = lib.crearAzar('baraja').barajar(original);
    return {
        condicion: JSON.stringify(original) === '[1,2,3,4,5,6]' &&
            JSON.stringify([...barajado].sort()) === JSON.stringify(original),
        detalle: `barajado ${JSON.stringify(barajado)}`
    };
});

intentar('pesado respeta los pesos (un peso 0 nunca sale)', () => {
    const azar = lib.crearAzar('pesos');
    const cuenta = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < 2000; i++) {
        cuenta[azar.pesado(['a', 'b', 'c'], (x) => ({ a: 9, b: 1, c: 0 })[x])]++;
    }
    return { condicion: cuenta.c === 0 && cuenta.a > cuenta.b * 4, detalle: JSON.stringify(cuenta) };
});

console.log('\nHorarios compactos');

const CORTADO = 'L-V 08:30-13:00,16:30-21:00; S 09:00-13:00';

intentar('parsearHorario arma 11 franjas, en orden, y validarFranjas las acepta', () => {
    const franjas = lib.parsearHorario(CORTADO);
    const validas = validarFranjas(franjas);
    return {
        condicion: franjas.length === 11 && !validas.error &&
            JSON.stringify(franjas[0]) === JSON.stringify({ dia: 1, abre: '08:30', cierra: '13:00' }) &&
            JSON.stringify(franjas[10]) === JSON.stringify({ dia: 6, abre: '09:00', cierra: '13:00' }),
        detalle: `${franjas.length} franjas, error de validarFranjas: ${validas.error}`
    };
});

intentar('parsearHorario entiende listas de dias ("L,X-S")', () => {
    const dias = lib.parsearHorario('L,X-S 08:00-20:00').map((franja) => franja.dia);
    return igual(dias, [1, 3, 4, 5, 6]);
});

intentar('parsearHorario acepta 24 horas todos los dias', () => {
    const franjas = lib.parsearHorario('L-D 00:00-24:00');
    return { condicion: franjas.length === 7 && !validarFranjas(franjas).error };
});

intentar('parsearHorario rechaza un dia que no existe', () => {
    try {
        lib.parsearHorario('Z 08:00-12:00');
        return { condicion: false, detalle: 'no tiro error' };
    } catch (error) {
        // El mensaje tiene que ser el de parsearHorario: un "is not a function" no vale
        return { condicion: /Día no válido.*"Z"/.test(error.message), detalle: error.message };
    }
});

intentar('textoHorario de una sola franja imita el de la semilla', () => {
    return igual(lib.textoHorario(lib.parsearHorario('L-S 08:00-20:00')), 'Lun a Sáb 08:00-20:00');
});

intentar('textoHorario junta las dos franjas del dia y separa los grupos con un punto medio', () => {
    return igual(
        lib.textoHorario(lib.parsearHorario(CORTADO)),
        'Lun a Vie 08:30-13:00 y 16:30-21:00 · Sáb 09:00-13:00'
    );
});

intentar('textoHorario de 24 horas', () => {
    return igual(lib.textoHorario(lib.parsearHorario('L-D 00:00-24:00')), 'Todos los días, las 24 h');
});

intentar('textoHorario de todos los dias con el mismo horario', () => {
    return igual(lib.textoHorario(lib.parsearHorario('L-D 08:00-22:00')), 'Todos los días 08:00-22:00');
});

intentar('textoHorario de dias salteados', () => {
    return igual(lib.textoHorario(lib.parsearHorario('L,X,V 09:00-12:00')), 'Lun, Mié y Vie 09:00-12:00');
});

intentar('textoHorario de un dia suelto y una corrida', () => {
    return igual(lib.textoHorario(lib.parsearHorario('M,J-S 10:00-18:00')), 'Mar y Jue a Sáb 10:00-18:00');
});

console.log('\nCUIT');

intentar('generarCuit da 300 CUIT validos, con el prefijo pedido', () => {
    const azar = lib.crearAzar('cuit');
    const lista = Array.from({ length: 300 }, () => lib.generarCuit(azar, '30'));
    const invalido = lista.find((cuit) => !esCuitValido(cuit) || !cuit.startsWith('30'));
    return { condicion: invalido === undefined, detalle: `primer invalido: ${invalido}` };
});

console.log('\nNombres');

intentar('slug saca tildes, signos y espacios', () => {
    return igual(
        [lib.slug('Panadería La Espiga'), lib.slug('Súper El Puente'), lib.slug('Ñandú & Co.')],
        ['panaderia-la-espiga', 'super-el-puente', 'nandu-co']
    );
});

intentar('siglaDe toma las iniciales de las palabras que no son genericas', () => {
    return igual(
        [
            lib.siglaDe('Panadería La Espiga'),
            lib.siglaDe('Súper El Puente'),
            lib.siglaDe('Juguetería El Mundo de Lolo'),
            lib.siglaDe('Computación Bit'),
            lib.siglaDe('Tecno Store')
        ],
        ['LE', 'EP', 'ML', 'CB', 'TS']
    );
});

intentar('siglaDe con una sola palabra util usa sus dos primeras letras', () => {
    return igual(
        [
            lib.siglaDe('Tienda Alma'),
            lib.siglaDe('Farmacia Belgrano 24 h'),
            lib.siglaDe('Pet Shop Huellitas'),
            lib.siglaDe('Librería del Sur')
        ],
        ['AL', 'BE', 'HU', 'SU']
    );
});

console.log('\nPrecios');

intentar('redondearPrecio redondea segun la magnitud', () => {
    return igual(
        [lib.redondearPrecio(458), lib.redondearPrecio(2917), lib.redondearPrecio(3470), lib.redondearPrecio(31877), lib.redondearPrecio(124300)],
        [460, 2900, 3450, 31900, 124500]
    );
});

console.log('\nFechas (reloj de pared, sin zona horaria)');

intentar('diaSemana: el 1/12/2026 es martes (2) y el 6/12/2026 domingo (7)', () => {
    return igual(
        [lib.diaSemana(lib.fecha(2026, 12, 1)), lib.diaSemana(lib.fecha(2026, 12, 6))],
        [2, 7]
    );
});

intentar('sumarMinutos pasa de dia y aSql lo escribe como lo espera MySQL', () => {
    const tarde = lib.sumarMinutos(lib.fecha(2026, 11, 30, 23, 50), 25);
    return igual(lib.aSql(tarde), '2026-12-01 00:15:00');
});

intentar('segundosDelDia', () => {
    return igual(lib.segundosDelDia(lib.fecha(2026, 12, 1, 13, 30, 15)), 13 * 3600 + 30 * 60 + 15);
});

console.log('\nProductos de un comercio');

intentar('seleccionarProductos da la cantidad pedida, sin repetidos, y cubre varias categorias', () => {
    const catalogo = [];
    for (const categoria of ['A', 'B', 'C', 'D', 'E']) {
        for (let i = 1; i <= 6; i++) {
            catalogo.push({ nombre: `${categoria}${i}`, categoria });
        }
    }
    const elegidos = lib.seleccionarProductos(lib.crearAzar('sel'), catalogo, 10, 4);
    const nombres = new Set(elegidos.map((p) => p.nombre));
    const categorias = new Set(elegidos.map((p) => p.categoria));
    return {
        condicion: elegidos.length === 10 && nombres.size === 10 && categorias.size >= 4,
        detalle: `${elegidos.length} productos, ${categorias.size} categorias`
    };
});

console.log('\nImagenes');

intentar('rutaLogo y rutaImagenProducto arman la ruta de cada archivo desde el nombre', () => {
    return igual(
        [
            lib.rutaLogo({ nombre: 'Panadería La Espiga' }),
            lib.rutaImagenProducto('rubros/panaderia', { nombre: 'Pan francés x kg' }),
            lib.rutaImagenProducto('extras/confiteriaDelCentro', { nombre: 'Café con leche y dos medialunas' })
        ],
        [
            'logos/panaderia-la-espiga.webp',
            'productos/rubros/panaderia/pan-frances-x-kg.webp',
            'productos/extras/confiteriaDelCentro/cafe-con-leche-y-dos-medialunas.webp'
        ]
    );
});

console.log('\nCuentas de los comercios');

intentar('emailDeComercio arma el correo desde el nombre y respeta el de la semilla', () => {
    return igual(
        [
            lib.emailDeComercio({ nombre: 'Panadería La Espiga' }),
            lib.emailDeComercio({ nombre: 'Urbano Jeans & Co.' }),
            lib.emailDeComercio({ nombre: 'Librería del Sur', email: 'libreria.sur@test.com' })
        ],
        ['panaderia.la.espiga@demo.test', 'urbano.jeans.co@demo.test', 'libreria.sur@test.com']
    );
});

intentar('asignarCuits da un CUIT valido y distinto a cada comercio, y respeta los de la semilla', () => {
    const comercios = require('./datos/comercios');
    const cuits = lib.asignarCuits(comercios);
    const invalido = cuits.find((cuit, i) => !comercios[i].semilla && !esCuitValido(cuit));
    const semilla = comercios.map((c, i) => (c.semilla ? [c.cuit, cuits[i]] : null)).filter(Boolean);
    return {
        condicion: cuits.length === comercios.length && new Set(cuits).size === cuits.length &&
            invalido === undefined && semilla.length === 2 && semilla.every(([esperado, obtenido]) => esperado === obtenido),
        detalle: `${cuits.length} CUIT, ${new Set(cuits).size} distintos, primer invalido: ${invalido}`
    };
});

console.log('\nDatos de la demo (reglas de validar-datos.js)');

let validacion = { reglas: [] };
try {
    validacion = require('./validar-datos').validarDatos();
} catch (error) {
    validacion = { reglas: [{ nombre: 'cargar validar-datos.js', errores: [error.message] }] };
}

intentar('validar-datos.js trae reglas', () => ({ condicion: validacion.reglas.length >= 15, detalle: `${validacion.reglas.length} reglas` }));

for (const regla of validacion.reglas) {
    verificar(regla.nombre, regla.errores.length === 0, regla.errores.slice(0, 6).join('\n          '));
}

// ---------------------------------------------------------------------------
// El plan de la carga: productos, pedidos y calificaciones, sin tocar la base
// ---------------------------------------------------------------------------

console.log('\nPlan de la carga (plan.js)');

const MARIA = 'maria.gomez@test.com';
const JUAN = 'juan.perez@test.com';
const AHORA = lib.fecha ? lib.fecha(2026, 11, 30, 19, 0, 0) : null;

// Lo que el cargador lee de la base antes de armar el plan: donde viven Maria y Juan y que repartidoras
// de la semilla existen
const EXISTENTES = {
    clientes: {
        [MARIA]: { direccion: 'Belgrano 567, Santo Tomé, Santa Fe', lat: -31.676, lon: -60.7735 },
        [JUAN]: { direccion: 'San Martín 1234, Santo Tomé, Santa Fe', lat: -31.6715, lon: -60.769 }
    },
    repartidores: [
        { email: 'lucia.repartidor@test.com', vehiculo: 'bicicleta' },
        { email: 'carlos.repartidor@test.com', vehiculo: 'moto' }
    ]
};

let plan = null;
let planDeNuevo = null;
let errorDelPlan = null;
let datosDelPlan = null;

try {
    const { construirPlan } = require('./plan');
    const { cargarDatos } = require('./datos');
    datosDelPlan = cargarDatos();
    plan = construirPlan({ datos: datosDelPlan, ahora: AHORA, existentes: EXISTENTES });
    planDeNuevo = construirPlan({ datos: cargarDatos(), ahora: AHORA, existentes: EXISTENTES });
} catch (error) {
    errorDelPlan = error.message;
}

const conPlan = (descripcion, fn) => intentar(descripcion, () => {
    if (!plan) {
        throw new Error(`no hay plan: ${errorDelPlan}`);
    }

    return fn(plan);
});

const DETALLE_DE_ENTREGA = /^(en_preparacion|preparado) -> en_camino: lo tomó el repartidor #\{repartidor\}$/;

const detalles = (pedido) => pedido.auditoria.map((fila) => fila.detalle);

const entregados = () => plan.pedidos.filter((pedido) => pedido.estado === 'entregado');

const porId = (lista) => new Map(lista.map((elemento) => [elemento.id, elemento]));

conPlan('el mismo plan sale igual dos veces (todo es determinista)', (p) => ({
    condicion: JSON.stringify(p) === JSON.stringify(planDeNuevo)
}));

conPlan('hay unos 650 pedidos y todos terminaron: entregados o cancelados', (p) => {
    const estados = new Set(p.pedidos.map((pedido) => pedido.estado));
    return {
        condicion: p.pedidos.length >= 600 && p.pedidos.length <= 700 && [...estados].every((e) => ['entregado', 'cancelado'].includes(e)),
        detalle: `${p.pedidos.length} pedidos, estados ${[...estados].join(',')}`
    };
});

conPlan('los pedidos tienen ids 1..N en orden de fecha', (p) => {
    const ordenados = p.pedidos.every((pedido, i) => pedido.id === i + 1 && (i === 0 || p.pedidos[i - 1].creado <= pedido.creado));
    return { condicion: ordenados };
});

conPlan('cada pedido entregado cuenta su historia en orden y los tiempos no retroceden', (p) => {
    const dudosos = [];
    let conPreparado = 0;
    let sinPreparado = 0;

    for (const pedido of entregados()) {
        const lista = detalles(pedido);
        const pago = pedido.metodoPago === 'efectivo'
            ? 'pago_espera -> por_aceptar: se paga en efectivo al recibirlo'
            : 'pago_espera -> por_aceptar: pago aprobado';
        // Una repartidora puede tomarlo despues de que el comercio lo marque listo (8 pasos) o antes, mientras
        // todavia esta en preparacion (7 pasos: el comercio ya no puede marcarlo listo, porque va en camino)
        const comun = lista[0] === 'Pedido creado en pago_espera' && lista[1] === pago &&
            lista[2] === 'por_aceptar -> aceptado' && lista[3] === 'aceptado -> en_preparacion';
        const cola = lista.slice(-3);
        const colaBien = DETALLE_DE_ENTREGA.test(cola[0]) && cola[1] === 'retirado del comercio' && cola[2] === 'en_camino -> entregado';
        const tomaDespues = lista.length === 8 && lista[4] === 'en_preparacion -> preparado' && cola[0].startsWith('preparado -> en_camino');
        const tomaAntes = lista.length === 7 && cola[0].startsWith('en_preparacion -> en_camino');
        const bien = comun && colaBien && (tomaDespues || tomaAntes);
        tomaDespues ? conPreparado++ : sinPreparado++;

        const momentos = pedido.auditoria.map((fila) => fila.momento.getTime());
        const sinRetroceso = momentos.every((m, i) => i === 0 || m >= momentos[i - 1]);
        const retiro = pedido.auditoria[lista.length - 2].momento;

        if (!bien || !sinRetroceso || pedido.retiradoEn.getTime() !== retiro.getTime() ||
            pedido.actualizado.getTime() !== pedido.auditoria[lista.length - 1].momento.getTime() ||
            pedido.creado.getTime() !== pedido.auditoria[0].momento.getTime()) {
            dudosos.push(`#${pedido.id} ${JSON.stringify(lista)}`);
        }
    }

    return {
        condicion: dudosos.length === 0 && conPreparado > sinPreparado && sinPreparado > 0,
        detalle: `${dudosos.length} dudosos, primero: ${dudosos[0]}; ${conPreparado} con paso "preparado" y ${sinPreparado} sin él`
    };
});

conPlan('los pedidos se hacen con el comercio abierto', (p) => {
    const comercios = porId(p.comercios);
    const fuera = p.pedidos.filter((pedido) => {
        const comercio = comercios.get(pedido.comercioId);
        const dia = lib.diaSemana(pedido.creado);
        const segundos = lib.segundosDelDia(pedido.creado);
        return !comercio.franjasPedidos.some((franja) =>
            franja.dia === dia && lib.aSegundos(franja.abre) <= segundos && segundos < lib.aSegundos(franja.cierra));
    });
    return { condicion: fuera.length === 0, detalle: `${fuera.length} fuera de horario, primero #${fuera[0]?.id}` };
});

conPlan('los totales cierran: items, envío, propina y pago', (p) => {
    const malos = [];

    for (const pedido of p.pedidos) {
        const suma = pedido.items.reduce((total, item) => total + item.subtotal, 0);
        const itemsBien = pedido.items.length >= 1 && pedido.items.every((item) => item.subtotal === item.cantidad * item.precioUnit);
        const pagoBien = !pedido.pago || pedido.pago.monto === pedido.total + pedido.costoEnvio + pedido.propina;

        if (suma !== pedido.total || !itemsBien || !pagoBien || pedido.costoEnvio !== Math.round(pedido.comision)) {
            malos.push(`#${pedido.id}`);
        }
    }

    return { condicion: malos.length === 0, detalle: `${malos.length} malos, primero ${malos[0]}` };
});

conPlan('los precios de los items son los del producto, y el producto es del comercio del pedido', (p) => {
    const productos = new Map();
    for (const comercio of p.comercios) {
        for (const producto of comercio.productos) {
            productos.set(producto.id, { ...producto, comercioId: comercio.id });
        }
    }
    const malos = p.pedidos.filter((pedido) => pedido.items.some((item) => {
        const producto = productos.get(item.productoId);
        return !producto || producto.comercioId !== pedido.comercioId || producto.precio !== item.precioUnit;
    }));
    return { condicion: malos.length === 0, detalle: `${malos.length} pedidos con items raros, primero #${malos[0]?.id}` };
});

conPlan('una repartidora lleva un solo pedido a la vez y la bicicleta solo hace hasta 4 km', (p) => {
    const tramos = new Map();
    const problemas = [];
    const bicicletas = new Set(p.repartidoras.filter((repartidora) => repartidora.vehiculo === 'bicicleta').map((repartidora) => repartidora.email));

    for (const pedido of entregados()) {
        const lista = detalles(pedido);
        const tomado = pedido.auditoria[lista.length - 3].momento.getTime();
        const entregado = pedido.auditoria[lista.length - 1].momento.getTime();

        if (!tramos.has(pedido.repartidorEmail)) {
            tramos.set(pedido.repartidorEmail, []);
        }

        tramos.get(pedido.repartidorEmail).push([tomado, entregado, pedido.id]);

        if (bicicletas.has(pedido.repartidorEmail) && pedido.distanciaKm > 4) {
            problemas.push(`#${pedido.id} en bicicleta a ${pedido.distanciaKm} km`);
        }
    }

    for (const [email, lista] of tramos) {
        lista.sort((a, b) => a[0] - b[0]);
        for (let i = 1; i < lista.length; i++) {
            if (lista[i][0] < lista[i - 1][1]) {
                problemas.push(`${email}: #${lista[i][2]} se superpone con #${lista[i - 1][2]}`);
            }
        }
    }

    return { condicion: problemas.length === 0 && tramos.size >= 5, detalle: `${problemas.length} problemas: ${problemas[0]}; ${tramos.size} repartidoras` };
});

conPlan('las calificaciones son de pedidos entregados, ninguna para los recién llegados, y los comentarios entran en 300 caracteres', (p) => {
    const calificados = p.pedidos.filter((pedido) => pedido.calificacion);
    const nuevos = new Set(p.comercios.filter((comercio) => comercio.pop === 0).map((comercio) => comercio.id));
    const malos = calificados.filter((pedido) => {
        const c = pedido.calificacion;
        return pedido.estado !== 'entregado' || nuevos.has(pedido.comercioId) ||
            !Number.isInteger(c.puntajeComercio) || c.puntajeComercio < 1 || c.puntajeComercio > 5 ||
            (c.puntajeRepartidor !== null && (!Number.isInteger(c.puntajeRepartidor) || c.puntajeRepartidor < 1 || c.puntajeRepartidor > 5)) ||
            (c.comentario !== null && (c.comentario.length === 0 || c.comentario.length > 300)) ||
            c.creada < pedido.actualizado;
    });
    const proporcion = calificados.length / entregados().length;
    const conComentario = calificados.filter((pedido) => pedido.calificacion.comentario).length / calificados.length;
    return {
        condicion: malos.length === 0 && proporcion > 0.45 && proporcion < 0.75 && conComentario > 0.3,
        detalle: `${malos.length} malas, ${(proporcion * 100).toFixed(0)}% calificados, ${(conComentario * 100).toFixed(0)}% con comentario`
    };
});

conPlan('los comercios concurridos tienen pedidos y los recién llegados ninguno', (p) => {
    const cuenta = new Map(p.comercios.map((comercio) => [comercio.id, 0]));
    p.pedidos.forEach((pedido) => cuenta.set(pedido.comercioId, cuenta.get(pedido.comercioId) + 1));
    const problemas = p.comercios.filter((comercio) =>
        comercio.pop === 0 ? cuenta.get(comercio.id) !== 0 : cuenta.get(comercio.id) < 5);
    return { condicion: problemas.length === 0, detalle: problemas.map((c) => `${c.nombre}: ${cuenta.get(c.id)}`).join(', ') };
});

conPlan('María tiene 4 entregados (uno calificado), 1 cancelado, 3 favoritos y nada en curso', (p) => {
    const suyos = p.pedidos.filter((pedido) => pedido.clienteEmail === MARIA);
    const entregadosSuyos = suyos.filter((pedido) => pedido.estado === 'entregado');
    const calificados = entregadosSuyos.filter((pedido) => pedido.calificacion);
    const favoritos = p.favoritos.filter((favorito) => favorito.clienteEmail === MARIA);
    return {
        condicion: suyos.length === 5 && entregadosSuyos.length === 4 && calificados.length === 1 &&
            suyos.filter((pedido) => pedido.estado === 'cancelado').length === 1 && favoritos.length === 3 &&
            entregadosSuyos.some((pedido) => p.comercios.find((c) => c.id === pedido.comercioId).nombre === 'Librería del Sur'),
        detalle: `${suyos.length} pedidos, ${entregadosSuyos.length} entregados, ${calificados.length} calificados, ${favoritos.length} favoritos`
    };
});

conPlan('cada comercio muestra entre 9 y 16 productos, con ids seguidos desde 1 y precios positivos', (p) => {
    const ids = p.comercios.flatMap((comercio) => comercio.productos.map((producto) => producto.id));
    const cantidades = p.comercios.map((comercio) => comercio.productos.length);
    const bien = ids.every((id, i) => id === i + 1) && Math.min(...cantidades) >= 9 && Math.max(...cantidades) <= 16 &&
        p.comercios.every((comercio) => comercio.productos.every((producto) => producto.precio > 0 && Number.isInteger(producto.stock) && producto.stock >= 0));
    return { condicion: bien, detalle: `${ids.length} productos, de ${Math.min(...cantidades)} a ${Math.max(...cantidades)} por comercio` };
});

conPlan('la Librería del Sur y la Ferretería Central conservan los productos y precios de la semilla', (p) => {
    const precios = (nombre) => Object.fromEntries(p.comercios.find((comercio) => comercio.nombre === nombre).productos.map((producto) => [producto.nombre, producto.precio]));
    const libreria = precios('Librería del Sur');
    const ferreteria = precios('Ferretería Central');
    return {
        condicion: libreria['Cuaderno A4 tapa dura'] === 2100 && libreria['Cartuchera triple'] === 5300 &&
            ferreteria['Martillo carpintero'] === 4500 && ferreteria['Taladro percutor 650W'] === 32000 && ferreteria['Caja de tornillos (100u)'] === 1200,
        detalle: JSON.stringify({ libreria, ferreteria })
    };
});

conPlan('la mezcla de medios de pago y de cancelaciones se parece a la vida real', (p) => {
    const total = p.pedidos.length;
    const cuenta = (campo, valor) => p.pedidos.filter((pedido) => pedido[campo] === valor).length / total;
    const cancelados = p.pedidos.filter((pedido) => pedido.estado === 'cancelado');
    const tipos = new Set(cancelados.map((pedido) =>
        pedido.pago?.estado === 'rechazado' ? 'rechazado'
            : pedido.motivoCancelacion === 'Cancelado por el cliente antes de pagar' ? 'antes'
                : 'minutos'));
    const proporciones = ['mercadopago', 'tarjeta_credito', 'efectivo'].map((metodo) => cuenta('metodoPago', metodo));
    return {
        condicion: proporciones.every((x) => x > 0.15 && x < 0.55) && cancelados.length / total > 0.03 && cancelados.length / total < 0.09 && tipos.size === 3,
        detalle: `pagos ${proporciones.map((x) => (x * 100).toFixed(0)).join('/')}%, cancelados ${(cancelados.length / total * 100).toFixed(1)}%, tipos ${[...tipos]}`
    };
});

conPlan('ningún pedido es de hace más de 60 días ni de la última hora', (p) => {
    const desde = lib.sumarMinutos(AHORA, -60 * 24 * 60);
    const hasta = lib.sumarMinutos(AHORA, -60);
    const fuera = p.pedidos.filter((pedido) => pedido.creado < desde || pedido.actualizado > hasta);
    return { condicion: fuera.length === 0, detalle: `${fuera.length} fuera de la ventana, primero #${fuera[0]?.id}` };
});

conPlan('los recorridos son de hasta 12 km y la mayoría de los pedidos son dentro de la misma ciudad', (p) => {
    const comercios = porId(p.comercios);
    const ciudades = new Map([...datosDelPlan.clientes.map((c) => [c.email, c.ciudad]), [MARIA, 'ST'], [JUAN, 'ST']]);
    const largos = p.pedidos.filter((pedido) => pedido.distanciaKm > 12);
    const mismaCiudad = p.pedidos.filter((pedido) => ciudades.get(pedido.clienteEmail) === comercios.get(pedido.comercioId).ciudad).length / p.pedidos.length;
    return { condicion: largos.length === 0 && mismaCiudad > 0.7, detalle: `${largos.length} largos, ${(mismaCiudad * 100).toFixed(0)}% en la misma ciudad` };
});

conPlan('las calificaciones de cada comercio promedian cerca de su objetivo (con 6 o más)', (p) => {
    const lejos = [];
    for (const comercio of p.comercios.filter((c) => c.pop > 0)) {
        const puntajes = p.pedidos.filter((pedido) => pedido.comercioId === comercio.id && pedido.calificacion).map((pedido) => pedido.calificacion.puntajeComercio);
        if (puntajes.length >= 6) {
            const promedio = puntajes.reduce((a, b) => a + b, 0) / puntajes.length;
            if (Math.abs(promedio - comercio.rating) > 0.9) {
                lejos.push(`${comercio.nombre}: ${promedio.toFixed(2)} contra ${comercio.rating} (${puntajes.length})`);
            }
        }
    }
    return { condicion: lejos.length === 0, detalle: lejos.slice(0, 3).join('; ') };
});

conPlan('las repartidoras de la semilla llevan pedidos y las cuatro nuevas también', (p) => {
    const cuenta = new Map();
    entregados().forEach((pedido) => cuenta.set(pedido.repartidorEmail, (cuenta.get(pedido.repartidorEmail) ?? 0) + 1));
    const esperadas = [...EXISTENTES.repartidores.map((r) => r.email), ...datosDelPlan.repartidores.map((r) => r.email)];
    return {
        condicion: esperadas.every((email) => (cuenta.get(email) ?? 0) >= 20) && [...cuenta.keys()].every((email) => esperadas.includes(email)),
        detalle: JSON.stringify([...cuenta])
    };
});

conPlan('sin las repartidoras de la semilla el plan sale igual y solo usa las nuevas', () => {
    const { construirPlan } = require('./plan');
    const sinSemilla = construirPlan({ datos: datosDelPlan, ahora: AHORA, existentes: { clientes: {}, repartidores: [] } });
    const repartidoras = new Set(sinSemilla.pedidos.filter((pedido) => pedido.estado === 'entregado').map((pedido) => pedido.repartidorEmail));
    return {
        condicion: sinSemilla.pedidos.length > 500 && [...repartidoras].every((email) => email.endsWith('@demo.test')) &&
            !sinSemilla.pedidos.some((pedido) => [MARIA, JUAN].includes(pedido.clienteEmail)),
        detalle: `${sinSemilla.pedidos.length} pedidos, repartidoras ${[...repartidoras]}`
    };
});

// ---------------------------------------------------------------------------
// Copiar las imagenes a uploads (con un guardarImagen de mentira: no toca uploads)
// ---------------------------------------------------------------------------

const asincronas = [];
const intentarAsync = (descripcion, fn) => asincronas.push([descripcion, fn]);

console.log('\nCopiar imagenes (lib.copiarImagenes)');

// Una carpeta de origen con 4 archivos y un plan de un comercio con tres productos
const conCarpetaDePrueba = async (fn) => {
    const fs = require('fs');
    const os = require('os');
    const path = require('path');
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'copiar-imagenes-'));

    try {
        for (const ruta of ['logo.webp', 'p1.webp', 'p2.webp', 'p3.webp']) {
            fs.writeFileSync(path.join(carpeta, ruta), 'x');
        }

        const plan = {
            comercios: [{ id: 7, rutaLogo: 'logo.webp', productos: [
                { id: 1, rutaImagen: 'p1.webp' }, { id: 2, rutaImagen: 'p2.webp' }, { id: 3, rutaImagen: 'p3.webp' }
            ] }]
        };

        return await fn({ carpeta, plan });
    } finally {
        fs.rmSync(carpeta, { recursive: true, force: true });
    }
};

intentarAsync('copiarImagenes da el nombre de cada logo y de cada producto', () => conCarpetaDePrueba(async ({ carpeta, plan }) => {
    let llamadas = 0;
    const guardarImagen = async (archivo, prefijo) => `${prefijo}-${++llamadas}.webp`;
    const escritas = [];
    const nombres = await lib.copiarImagenes(plan, { carpetaOrigen: carpeta, guardarImagen, escritas });
    return igual(
        [[...nombres], escritas],
        [[['logo.webp', 'comercio-1.webp'], ['7:1', 'producto-2.webp'], ['7:2', 'producto-3.webp'], ['7:3', 'producto-4.webp']],
            ['comercio-1.webp', 'producto-2.webp', 'producto-3.webp', 'producto-4.webp']]
    );
}));

intentarAsync('si falla a mitad de camino, lo que ya se escribió queda anotado para borrarlo', () => conCarpetaDePrueba(async ({ carpeta, plan }) => {
    let llamadas = 0;
    const guardarImagen = async (archivo, prefijo) => {
        if (++llamadas === 3) {
            throw new Error('disco lleno');
        }

        return `${prefijo}-${llamadas}.webp`;
    };
    const escritas = [];
    let error = null;

    try {
        await lib.copiarImagenes(plan, { carpetaOrigen: carpeta, guardarImagen, escritas });
    } catch (falla) {
        error = falla;
    }

    return {
        condicion: error?.message === 'disco lleno' && JSON.stringify(escritas) === JSON.stringify(['comercio-1.webp', 'producto-2.webp']),
        detalle: `error ${error?.message}, anotadas ${JSON.stringify(escritas)}`
    };
}));

(async () => {
    for (const [descripcion, fn] of asincronas) {
        try {
            const { condicion, detalle } = await fn();
            verificar(descripcion, condicion, detalle);
        } catch (error) {
            verificar(descripcion, false, `se cortó: ${error.message}`);
        }
    }

    console.log(`\n${pasos - fallos}/${pasos} pruebas pasaron`);

    if (fallos > 0) {
        process.exit(1);
    }
})();
