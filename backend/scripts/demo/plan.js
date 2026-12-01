// El plan de la carga: decide TODO lo que se va a cargar (productos, pedidos con su historia paso a paso,
// calificaciones y favoritos) sin tocar la base ni la red. cargar-demo.js recibe este plan y lo inserta.
//
// Es una funcion pura y determinista: con los mismos datos, la misma "hora actual" y los mismos clientes
// existentes da siempre lo mismo (todo el azar sale de lib.crearAzar con semillas fijas). Eso permite
// probarla (prueba-demo.js) y correr el cargador dos veces sin que la base cambie.
//
// Los pedidos no se inventan "a ojo": cada uno sigue el recorrido real de la app (ver TRANSICIONES_PEDIDO
// en services/pedido.service.js) y su auditoria dice lo mismo que escribe la app; el envio y la comision
// salen de las mismas funciones del checkout (calcularComision, calcularCostoEnvio) y la distancia, del
// calculo del modo mock de maps.service.js.

const {
    crearAzar, seleccionarProductos, redondearPrecio, rutaImagenProducto, sumarMinutos, diaSemana,
    segundosDelDia, aSegundos, parsearHorario
} = require('./lib');
const { distanciaHaversineKm, estimarMinutos } = require('../../src/services/maps.service');
const { calcularComision, calcularCostoEnvio } = require('../../src/services/pedido.service');
const { origenDelCatalogo, origenDeExtras } = require('./datos');

const TOTAL_PEDIDOS = 650;
const VENTANA_DIAS = 60;
// Mas lejos que esto no se empareja a un cliente con un comercio (ver validar-datos.js)
const RECORRIDO_MAXIMO_KM = 12;
// Una repartidora en bicicleta no hace viajes largos
const BICICLETA_MAXIMO_KM = 4;
// El ultimo pedido tiene que haber terminado una hora antes de "ahora", y un pedido dura menos de 2 horas
// de punta a punta (con las esperas de las repartidoras): por eso el ultimo arranca 3 horas antes
const MARGEN_FINAL_MINUTOS = 60;
const DURACION_MAXIMA_MINUTOS = 120;
const MINUTOS_PARA_CANCELAR = 5;

const MARIA = 'maria.gomez@test.com';
const JUAN = 'juan.perez@test.com';

// Un comercio sin horario cargado (los dos de la semilla) se arma con su "horarioPedidos". Un pedido se hace
// de dia: la hora pesa mucho mas en el almuerzo y la cena que de madrugada (indice = la hora, de 0 a 23).
const PESO_POR_HORA = [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.4, 1, 1, 1, 1.3, 2.2, 2.2, 2.2, 1.2, 1.2, 1.4, 1.4, 1.4, 2.2, 2.2, 2.2, 0.8, 0.3];

const MOTIVOS_DE_RECHAZO = ['Fondos insuficientes', 'Tarjeta rechazada por el emisor', 'Datos de la tarjeta incorrectos'];

const MOTIVO_ANTES_DE_PAGAR = 'Cancelado por el cliente antes de pagar';
const MOTIVO_PRIMEROS_MINUTOS = `Cancelado por el cliente en los primeros ${MINUTOS_PARA_CANCELAR} minutos`;
const MOTIVO_EFECTIVO_NO_COBRADO = 'El pedido se canceló antes de la entrega: no se cobró';

// Los pedidos de Maria, que son el recorrido de la presentacion: cuatro entregados (uno calificado, para que
// se vea una opinion, y tres sin calificar, para calificar en vivo), uno cancelado en los primeros minutos y
// ninguno en curso. haceDias es aproximado: si el comercio no abria ese dia se corre al anterior.
const PEDIDOS_DE_MARIA = [
    { comercio: 'Librería del Sur', haceDias: 4, metodoPago: 'mercadopago',
        calificacion: { puntajeComercio: 5, puntajeRepartidor: 5, comentario: 'Conseguí todo lo de la lista de útiles. Llegó rápido y bien embalado.' } },
    { comercio: 'Panadería El Trigal', haceDias: 6, metodoPago: 'tarjeta_credito' },
    { comercio: 'Farmacia del Pueblo', haceDias: 9, metodoPago: 'efectivo' },
    { comercio: 'Ferretería Central', haceDias: 15, metodoPago: 'mercadopago' },
    { comercio: 'Kiosco La Parada', haceDias: 21, metodoPago: 'mercadopago', cancelado: 'minutos' }
];
const FAVORITOS_DE_MARIA = ['Librería del Sur', 'Panadería El Trigal', 'Farmacia del Pueblo'];

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const redondear2 = (numero) => Math.round(numero * 100) / 100;

// Lo mismo que hace el modo mock de maps.service.js (rutaLocal) para dos puntos: la linea recta por el factor
// de callejero. Se vuelve a leer MAPS_FACTOR_RUTA en cada llamada, como el servicio.
const distanciaEnKm = (a, b) => {
    const factor = Number.isFinite(Number(process.env.MAPS_FACTOR_RUTA)) && process.env.MAPS_FACTOR_RUTA ? Number(process.env.MAPS_FACTOR_RUTA) : 1.3;
    return redondear2(distanciaHaversineKm({ latitud: a.lat, longitud: a.lon }, { latitud: b.lat, longitud: b.lon }) * factor);
};

const ciudadPorCoordenadas = ({ lat, lon }) => {
    const cuadrado = (a, b) => (lat - a) ** 2 + (lon - b) ** 2;
    return cuadrado(-31.663, -60.7618) <= cuadrado(-31.6466, -60.71) ? 'ST' : 'SF';
};

const inicioDelDia = (momento) => new Date(Date.UTC(momento.getUTCFullYear(), momento.getUTCMonth(), momento.getUTCDate()));

// Numero real de minutos entre a y b
const entre = (azar, a, b) => a + azar.siguiente() * (b - a);

// Pesos de 1 a 5 estrellas con la media pedida. Cada peso es exp(lambda x estrellas) y lambda se busca por
// biseccion: da la forma natural de una calificacion (muchos 5 y 4, pocos 1 y 2) con el promedio que se quiere.
const pesosDeEstrellas = (media) => {
    const pesosCon = (lambda) => [1, 2, 3, 4, 5].map((estrellas) => Math.exp(lambda * estrellas));
    const mediaCon = (lambda) => {
        const pesos = pesosCon(lambda);
        return pesos.reduce((suma, peso, i) => suma + peso * (i + 1), 0) / pesos.reduce((suma, peso) => suma + peso, 0);
    };

    let bajo = -6;
    let alto = 6;

    for (let i = 0; i < 50; i++) {
        const medio = (bajo + alto) / 2;

        if (mediaCon(medio) < media) {
            bajo = medio;
        } else {
            alto = medio;
        }
    }

    return pesosCon((bajo + alto) / 2);
};

const estrellas = (azar, media) => {
    const pesos = pesosDeEstrellas(media);
    return azar.pesado([1, 2, 3, 4, 5], (puntaje) => pesos[puntaje - 1]);
};

// ---------------------------------------------------------------------------
// Comercios y productos
// ---------------------------------------------------------------------------

const armarProductos = (comercio, datos, ahora, idInicial) => {
    const azar = crearAzar(`productos:${comercio.slug}`);
    const base = comercio.propios ? datos.PROPIOS[comercio.propios] : datos.CATALOGOS[comercio.rubro];
    const obligatorios = (comercio.incluir ?? []).map((nombre) => {
        const producto = base.find((candidato) => candidato.nombre === nombre);

        if (!producto) {
            throw new Error(`${comercio.nombre}: el producto "${nombre}" no está en su catálogo`);
        }

        return producto;
    });

    const cantidad = azar.entero(9, 13);
    const resto = base.filter((producto) => !obligatorios.includes(producto));
    const elegidos = [...obligatorios, ...seleccionarProductos(azar, resto, cantidad - obligatorios.length, 3)]
        .sort((a, b) => base.indexOf(a) - base.indexOf(b));

    const extras = comercio.extras ? datos.EXTRAS[comercio.extras] : [];
    const lista = [
        ...elegidos.map((producto) => ({ producto, origen: origenDelCatalogo(comercio) })),
        ...extras.map((producto) => ({ producto, origen: origenDeExtras(comercio) }))
    ];

    // Los comercios de la semilla venden a los precios y con el stock de la semilla; los demas, un poco mas
    // caros o mas baratos que el catalogo, cada uno a su manera
    const factor = comercio.semilla ? 1 : azar.entero(95, 108) / 100;

    return lista.map(({ producto, origen }, indice) => {
        let precio = producto.precio;
        let stock = producto.stock;

        if (!comercio.semilla) {
            precio = redondearPrecio(producto.precio * factor * (1 + azar.entero(-3, 3) / 100));
            stock = Math.max(1, Math.round(producto.stock * (0.5 + azar.siguiente() * 1.2)));

            // Unos pocos con poco stock ("¡Quedan 3 unidades!") y alguno agotado, para que se vean esos estados
            const suerte = azar.siguiente();

            if (suerte < 0.03) {
                stock = 0;
            } else if (suerte < 0.08) {
                stock = azar.entero(1, 4);
            }
        }

        return {
            id: idInicial + indice,
            nombre: producto.nombre,
            descripcion: producto.descripcion,
            categoria: producto.categoria,
            precio,
            stock,
            emoji: producto.emoji,
            rutaImagen: rutaImagenProducto(origen, producto),
            creado: sumarMinutos(ahora, -62 * 24 * 60 + azar.entero(0, 3000))
        };
    });
};

// Los ids de los comercios siguen los de la semilla (Ferreteria Central = 1, Libreria del Sur = 2) y el resto va
// despues, en el orden del archivo de datos
const ordenarParaIds = (comercios) => {
    const semilla = ['Ferretería Central', 'Librería del Sur'].map((nombre) => comercios.find((comercio) => comercio.nombre === nombre));
    return [...semilla, ...comercios.filter((comercio) => !semilla.includes(comercio))];
};

const prepararComercios = (datos, ahora) => {
    let proximoProducto = 1;

    return ordenarParaIds(datos.comercios).map((comercio, indice) => {
        const productos = armarProductos(comercio, datos, ahora, proximoProducto);
        proximoProducto += productos.length;

        return {
            id: indice + 1,
            slug: comercio.slug,
            nombre: comercio.nombre,
            rubro: comercio.rubro,
            ciudad: comercio.ciudad,
            direccion: comercio.direccionTexto,
            lat: comercio.lat,
            lon: comercio.lon,
            email: comercio.email,
            cuit: comercio.cuit,
            telefono: `3424${crearAzar(`telefono:${comercio.email}`).entero(100000, 999999)}`,
            horarioTexto: comercio.horarioTexto,
            franjas: comercio.franjas,
            franjasPedidos: comercio.franjas.length > 0 ? comercio.franjas : parsearHorario(comercio.horarioPedidos),
            color: comercio.color,
            semilla: Boolean(comercio.semilla),
            pop: comercio.pop,
            rating: comercio.rating,
            rutaLogo: `logos/${comercio.slug}.webp`,
            creado: sumarMinutos(ahora, -75 * 24 * 60),
            productos
        };
    });
};

// ---------------------------------------------------------------------------
// Cuando se hace un pedido
// ---------------------------------------------------------------------------

// Un momento de ese dia en que el comercio esta abierto y del que el pedido todavia puede haber terminado
// (ver MARGEN_FINAL_MINUTOS). null si no hay ninguno.
const momentoEnDia = (azar, franjas, dia, ahora) => {
    const limite = sumarMinutos(ahora, -(MARGEN_FINAL_MINUTOS + DURACION_MAXIMA_MINUTOS));
    const delDia = franjas.filter((franja) => franja.dia === diaSemana(dia));
    const momentos = [];

    // De a cuartos de hora, desde diez minutos despues de abrir hasta media hora antes de cerrar
    for (const franja of delDia) {
        for (let segundo = aSegundos(franja.abre) + 600; segundo + 1800 <= aSegundos(franja.cierra); segundo += 900) {
            if (sumarMinutos(dia, segundo / 60) <= limite) {
                momentos.push(segundo);
            }
        }
    }

    if (momentos.length === 0) {
        return null;
    }

    const elegido = azar.pesado(momentos, (segundo) => PESO_POR_HORA[Math.floor(segundo / 3600)]);
    return sumarMinutos(dia, (elegido + azar.entero(0, 899)) / 60);
};

const DIAS_DE_LA_VENTANA = Array.from({ length: VENTANA_DIAS }, (_, i) => i);

// Un dia al azar de los ultimos 60 (los mas cercanos pesan un poco mas: la app viene creciendo)
const elegirMomento = (azar, franjas, ahora) => {
    const hoy = inicioDelDia(ahora);

    for (let intento = 0; intento < 80; intento++) {
        const diasAtras = azar.pesado(DIAS_DE_LA_VENTANA, (dias) => 1 + 0.8 * (1 - dias / (VENTANA_DIAS - 1)));
        const momento = momentoEnDia(azar, franjas, sumarMinutos(hoy, -diasAtras * 24 * 60), ahora);

        if (momento) {
            return momento;
        }
    }

    return null;
};

// ---------------------------------------------------------------------------
// Que se pidio
// ---------------------------------------------------------------------------

const elegirItems = (azar, comercio) => {
    const cuantos = azar.pesado([1, 2, 3, 4], (n) => ({ 1: 35, 2: 35, 3: 20, 4: 10 })[n]);
    const candidatos = [...comercio.productos];
    const items = [];

    while (items.length < Math.min(cuantos, candidatos.length)) {
        // Lo barato se pide mas seguido
        const producto = azar.pesado(candidatos, (candidato) => 1 / Math.sqrt(candidato.precio));
        candidatos.splice(candidatos.indexOf(producto), 1);

        const cantidad = producto.precio < 3000
            ? azar.pesado([1, 2, 3, 4], (n) => [50, 30, 12, 8][n - 1])
            : producto.precio < 15000
                ? azar.pesado([1, 2], (n) => [75, 25][n - 1])
                : 1;

        items.push({ productoId: producto.id, cantidad, precioUnit: producto.precio, subtotal: cantidad * producto.precio });
    }

    return items;
};

// El borrador de un pedido: todo lo que se sabe cuando el cliente confirma el carrito
const armarBorrador = (azar, comercio, cliente, creado, metodoPago) => {
    const items = elegirItems(azar, comercio);
    const distanciaKm = distanciaEnKm(comercio, cliente);
    const hayPropina = azar.siguiente() < 0.25;

    return {
        comercio,
        cliente,
        creado,
        items,
        total: items.reduce((suma, item) => suma + item.subtotal, 0),
        distanciaKm,
        tiempoEstimado: estimarMinutos(distanciaKm),
        comision: calcularComision(distanciaKm),
        costoEnvio: calcularCostoEnvio(distanciaKm),
        propina: hayPropina ? azar.pesado([300, 500, 1000], (monto) => ({ 300: 3, 500: 3, 1000: 2 })[monto]) : 0,
        metodoPago: metodoPago ?? azar.pesado(['mercadopago', 'tarjeta_credito', 'efectivo'], (metodo) => ({ mercadopago: 45, tarjeta_credito: 25, efectivo: 30 })[metodo])
    };
};

// ---------------------------------------------------------------------------
// La historia de un pedido
//
// Cada paso es una fila de auditoria_pedidos con lo mismo que escribe la app (ver cambiarEstadoPedido,
// asignarPedidoARepartidor, registrarRetiroPedido y confirmarEntregaPedido). actor dice quien lo hizo, y
// "{repartidor}" se reemplaza por el id de la repartidora al cargar.
// ---------------------------------------------------------------------------

const fila = (actor, accion, detalle, momento) => ({ actor, accion, detalle, momento });

const totalAPagar = (b) => b.total + b.costoEnvio + b.propina;

const historiaEntregada = (b, azar) => {
    const online = b.metodoPago !== 'efectivo';
    const creado = b.creado;
    const porAceptar = online ? sumarMinutos(creado, entre(azar, 1, 4)) : creado;
    const aceptado = sumarMinutos(porAceptar, entre(azar, 1, 6));
    const preparando = sumarMinutos(aceptado, entre(azar, 1, 5));
    // En 8 de cada 10 la repartidora lo toma cuando ya esta listo; en los otros 2, mientras se prepara (y
    // entonces el comercio ya no puede marcarlo listo: el pedido va en camino)
    const tomaDespues = azar.siguiente() < 0.8;
    const listo = tomaDespues ? sumarMinutos(preparando, entre(azar, 8, 25)) : null;
    const tomado = tomaDespues ? sumarMinutos(listo, entre(azar, 1, 8)) : sumarMinutos(preparando, entre(azar, 3, 12));
    const retirado = sumarMinutos(tomado, tomaDespues ? entre(azar, 2, 8) : entre(azar, 5, 12));
    const entregado = sumarMinutos(retirado, Math.max(5, Math.round(b.tiempoEstimado * entre(azar, 0.8, 1.5))));

    const auditoria = [
        fila('cliente', 'INSERT', 'Pedido creado en pago_espera', creado),
        online
            ? fila(null, 'UPDATE', 'pago_espera -> por_aceptar: pago aprobado', porAceptar)
            : fila('cliente', 'UPDATE', 'pago_espera -> por_aceptar: se paga en efectivo al recibirlo', porAceptar),
        fila('comercio', 'UPDATE', 'por_aceptar -> aceptado', aceptado),
        fila('comercio', 'UPDATE', 'aceptado -> en_preparacion', preparando)
    ];

    if (tomaDespues) {
        auditoria.push(fila('comercio', 'UPDATE', 'en_preparacion -> preparado', listo));
    }

    auditoria.push(
        fila('repartidor', 'UPDATE', `${tomaDespues ? 'preparado' : 'en_preparacion'} -> en_camino: lo tomó el repartidor #{repartidor}`, tomado),
        fila('repartidor', 'UPDATE', 'retirado del comercio', retirado),
        fila('repartidor', 'UPDATE', 'en_camino -> entregado', entregado)
    );

    return {
        estado: 'entregado',
        motivoCancelacion: null,
        cancelableHasta: sumarMinutos(porAceptar, MINUTOS_PARA_CANCELAR),
        retiradoEn: retirado,
        actualizado: entregado,
        auditoria,
        pago: {
            metodo: b.metodoPago,
            estado: 'aprobado',
            monto: totalAPagar(b),
            conReferencia: online,
            motivoRechazo: null,
            fecha: online ? porAceptar : entregado
        }
    };
};

const historiaCancelada = (b, tipo, azar) => {
    const online = b.metodoPago !== 'efectivo';
    const creado = b.creado;
    const alta = fila('cliente', 'INSERT', 'Pedido creado en pago_espera', creado);

    if (tipo === 'antes') {
        const cancelado = sumarMinutos(creado, entre(azar, 3, 20));

        return {
            estado: 'cancelado',
            motivoCancelacion: MOTIVO_ANTES_DE_PAGAR,
            cancelableHasta: null,
            retiradoEn: null,
            actualizado: cancelado,
            auditoria: [alta, fila('cliente', 'UPDATE', `pago_espera -> cancelado: ${MOTIVO_ANTES_DE_PAGAR}`, cancelado)],
            // Una parte llego a empezar a pagar (queda el intento 'pendiente') y otra ni eso
            pago: azar.siguiente() < 0.6
                ? { metodo: b.metodoPago, estado: 'pendiente', monto: totalAPagar(b), conReferencia: true, motivoRechazo: null, fecha: null }
                : null
        };
    }

    if (tipo === 'rechazado') {
        const cancelado = sumarMinutos(creado, entre(azar, 1, 3));

        return {
            estado: 'cancelado',
            motivoCancelacion: null,
            cancelableHasta: null,
            retiradoEn: null,
            actualizado: cancelado,
            auditoria: [alta, fila(null, 'UPDATE', 'pago_espera -> cancelado: pago rechazado', cancelado)],
            pago: { metodo: b.metodoPago, estado: 'rechazado', monto: totalAPagar(b), conReferencia: true, motivoRechazo: azar.elegir(MOTIVOS_DE_RECHAZO), fecha: null }
        };
    }

    // minutos: llego al comercio y el cliente lo cancelo dentro de los primeros minutos
    const porAceptar = online ? sumarMinutos(creado, entre(azar, 1, 4)) : creado;
    const cancelado = sumarMinutos(porAceptar, entre(azar, 0.5, MINUTOS_PARA_CANCELAR - 0.5));

    return {
        estado: 'cancelado',
        motivoCancelacion: MOTIVO_PRIMEROS_MINUTOS,
        cancelableHasta: sumarMinutos(porAceptar, MINUTOS_PARA_CANCELAR),
        retiradoEn: null,
        actualizado: cancelado,
        auditoria: [
            alta,
            online
                ? fila(null, 'UPDATE', 'pago_espera -> por_aceptar: pago aprobado', porAceptar)
                : fila('cliente', 'UPDATE', 'pago_espera -> por_aceptar: se paga en efectivo al recibirlo', porAceptar),
            fila('cliente', 'UPDATE', `por_aceptar -> cancelado: ${MOTIVO_PRIMEROS_MINUTOS}`, cancelado)
        ],
        // Pagado online: queda 'aprobado' y la devolucion es manual. En efectivo nadie cobro nada.
        pago: online
            ? { metodo: b.metodoPago, estado: 'aprobado', monto: totalAPagar(b), conReferencia: true, motivoRechazo: null, fecha: porAceptar }
            : { metodo: 'efectivo', estado: 'fallido', monto: totalAPagar(b), conReferencia: false, motivoRechazo: MOTIVO_EFECTIVO_NO_COBRADO, fecha: null }
    };
};

// ---------------------------------------------------------------------------
// Quien lo lleva
// ---------------------------------------------------------------------------

// Reparte los pedidos entregados entre las repartidoras. Una lleva un solo pedido a la vez (desde que lo toma
// hasta que lo entrega): si todas estan ocupadas, el pedido espera a la primera que se libera y su historia
// se corre. La bicicleta no hace viajes largos.
const asignarRepartidoras = (borradores, repartidoras, azar) => {
    const libreDesde = new Map(repartidoras.map((repartidora) => [repartidora.email, 0]));
    const entregados = borradores.filter((borrador) => borrador.estado === 'entregado')
        .sort((a, b) => a.auditoria.at(-3).momento - b.auditoria.at(-3).momento);

    for (const borrador of entregados) {
        const tomado = borrador.auditoria.at(-3).momento.getTime();
        const aptas = repartidoras.filter((repartidora) => repartidora.vehiculo !== 'bicicleta' || borrador.distanciaKm <= BICICLETA_MAXIMO_KM);
        const libres = aptas.filter((repartidora) => libreDesde.get(repartidora.email) <= tomado);
        let elegida;

        if (libres.length > 0) {
            elegida = azar.pesado(libres, (repartidora) => repartidora.peso);
        } else {
            elegida = [...aptas].sort((a, b) => libreDesde.get(a.email) - libreDesde.get(b.email))[0];
            const demora = libreDesde.get(elegida.email) - tomado + 60000;

            for (const paso of borrador.auditoria.slice(-3)) {
                paso.momento = new Date(paso.momento.getTime() + demora);
            }

            borrador.retiradoEn = borrador.auditoria.at(-2).momento;
            borrador.actualizado = borrador.auditoria.at(-1).momento;

            if (borrador.pago.estado === 'aprobado' && borrador.pago.metodo === 'efectivo') {
                borrador.pago.fecha = borrador.actualizado;
            }
        }

        borrador.repartidorEmail = elegida.email;
        libreDesde.set(elegida.email, borrador.actualizado.getTime() + 60000);
    }
};

// ---------------------------------------------------------------------------
// Calificaciones
// ---------------------------------------------------------------------------

const elegirComentario = (azar, puntaje, rubro, datos) => {
    if (azar.siguiente() >= 0.55) {
        return null;
    }

    const delRubro = datos.comentariosPorRubro[rubro] ?? [];

    // Los de rubro solo se mezclan cuando el puntaje es bueno: "las facturas estaban frescas" no va con 2 estrellas
    if (puntaje >= 4 && delRubro.length > 0 && azar.siguiente() < 0.45) {
        return azar.elegir(delRubro);
    }

    return azar.elegir(datos.comentariosPorPuntaje[puntaje]);
};

const calificar = (pedido, comercio, azar, datos) => {
    if (comercio.pop === 0 || azar.siguiente() >= 0.6) {
        return null;
    }

    const puntajeComercio = estrellas(azar, comercio.rating);

    return {
        puntajeComercio,
        // A la repartidora no siempre se la califica
        puntajeRepartidor: azar.siguiente() < 0.7 ? estrellas(azar, 4.5) : null,
        comentario: elegirComentario(azar, puntajeComercio, comercio.rubro, datos),
        creada: sumarMinutos(pedido.actualizado, entre(azar, 30, 36 * 60))
    };
};

// ---------------------------------------------------------------------------
// El plan
// ---------------------------------------------------------------------------

// datos: cargarDatos() de datos/index.js.
// ahora: la hora actual como reloj de pared (un Date en UTC, ver lib.js). La historia llega hasta una hora antes.
// existentes: lo que el cargador leyo de la base: { clientes: { [email]: { direccion, lat, lon } }, repartidores:
//             [{ email, vehiculo }] }. Maria y Juan (de la semilla) y las repartidoras de la semilla, si estan.
const construirPlan = ({ datos, ahora, existentes }) => {
    const comercios = prepararComercios(datos, ahora);
    const comercioPorNombre = new Map(comercios.map((comercio) => [comercio.nombre, comercio]));

    // Los clientes con los que se arman pedidos. Maria no esta: tiene sus pedidos contados aparte.
    const clientes = datos.clientes.map((cliente) => ({
        email: cliente.email, ciudad: cliente.ciudad, direccion: cliente.direccionTexto, lat: cliente.lat, lon: cliente.lon,
        actividad: crearAzar(`actividad:${cliente.email}`).entero(5, 20) / 10
    }));

    const existente = (email) => {
        const dato = existentes.clientes[email];
        return dato ? { email, ciudad: ciudadPorCoordenadas(dato), direccion: dato.direccion, lat: dato.lat, lon: dato.lon, actividad: 1 } : null;
    };

    const juan = existente(JUAN);
    const maria = existente(MARIA);

    if (juan) {
        clientes.push(juan);
    }

    const repartidoras = [
        ...existentes.repartidores.map(({ email, vehiculo }) => ({ email, vehiculo, peso: 3 })),
        ...datos.repartidores.map((repartidora) => ({
            email: repartidora.email, vehiculo: repartidora.vehiculo, peso: repartidora.vehiculo === 'bicicleta' ? 1 : 2
        }))
    ];

    // ---- Los pedidos de cada comercio
    const azarGlobal = crearAzar('plan-demo');
    const sumaPopularidad = comercios.reduce((suma, comercio) => suma + comercio.pop, 0);
    const borradores = [];

    for (const comercio of comercios.filter((c) => c.pop > 0)) {
        const azar = crearAzar(`pedidos:${comercio.slug}`);
        const cantidad = Math.round(TOTAL_PEDIDOS * comercio.pop / sumaPopularidad);
        const alAlcance = clientes.filter((cliente) => distanciaEnKm(comercio, cliente) <= RECORRIDO_MAXIMO_KM);

        for (let i = 0; i < cantidad; i++) {
            const creado = elegirMomento(azar, comercio.franjasPedidos, ahora);
            const cliente = azar.pesado(alAlcance, (candidato) => (candidato.ciudad === comercio.ciudad ? 6 : 1) * candidato.actividad);

            if (creado) {
                borradores.push(armarBorrador(azar, comercio, cliente, creado));
            }
        }
    }

    // ---- Cuales se cancelaron (alrededor de 1 de cada 20), y como
    for (const borrador of borradores) {
        if (azarGlobal.siguiente() < 0.05) {
            const online = borrador.metodoPago !== 'efectivo';
            borrador.cancelado = online
                ? azarGlobal.pesado(['antes', 'rechazado', 'minutos'], (tipo) => ({ antes: 35, rechazado: 25, minutos: 40 })[tipo])
                : 'minutos';
        }
    }

    // ---- Los pedidos de Maria
    if (maria) {
        const azar = crearAzar('pedidos:maria');
        const hoy = inicioDelDia(ahora);

        for (const pedido of PEDIDOS_DE_MARIA) {
            const comercio = comercioPorNombre.get(pedido.comercio);
            let creado = null;

            // Si el comercio no abria ese dia, se corre al anterior
            for (let atras = pedido.haceDias; !creado && atras < pedido.haceDias + 7; atras++) {
                creado = momentoEnDia(azar, comercio.franjasPedidos, sumarMinutos(hoy, -atras * 24 * 60), ahora);
            }

            const borrador = armarBorrador(azar, comercio, maria, creado, pedido.metodoPago);
            borrador.cancelado = pedido.cancelado ?? null;
            borrador.calificacionFija = pedido.calificacion ?? null;
            borrador.deMaria = true;
            borradores.push(borrador);
        }
    }

    // ---- La historia de cada uno
    for (const borrador of borradores) {
        const azar = crearAzar(`historia:${borrador.comercio.slug}:${borrador.cliente.email}:${borrador.creado.getTime()}`);
        Object.assign(borrador, borrador.cancelado ? historiaCancelada(borrador, borrador.cancelado, azar) : historiaEntregada(borrador, azar));
    }

    asignarRepartidoras(borradores, repartidoras, crearAzar('repartidoras'));

    // ---- Ids por fecha, y lo que depende del id
    const limite = sumarMinutos(ahora, -MARGEN_FINAL_MINUTOS);
    const pedidos = borradores
        .filter((borrador) => borrador.actualizado <= limite)
        // El desempate es una comparacion simple y no localeCompare: no tiene que depender del idioma de la maquina
        .sort((a, b) => a.creado - b.creado || a.comercio.id - b.comercio.id || (a.cliente.email < b.cliente.email ? -1 : a.cliente.email > b.cliente.email ? 1 : 0))
        .map((borrador, indice) => {
            const id = indice + 1;
            const pago = borrador.pago && {
                metodo: borrador.pago.metodo,
                estado: borrador.pago.estado,
                monto: borrador.pago.monto,
                referencia: borrador.pago.conReferencia ? `MP-REF-${String(id).padStart(6, '0')}` : null,
                motivoRechazo: borrador.pago.motivoRechazo,
                fecha: borrador.pago.fecha
            };

            return {
                id,
                clienteEmail: borrador.cliente.email,
                comercioId: borrador.comercio.id,
                repartidorEmail: borrador.repartidorEmail ?? null,
                estado: borrador.estado,
                motivoCancelacion: borrador.motivoCancelacion,
                cancelableHasta: borrador.cancelableHasta,
                retiradoEn: borrador.retiradoEn,
                direccion: borrador.cliente.direccion,
                lat: borrador.cliente.lat,
                lon: borrador.cliente.lon,
                total: borrador.total,
                distanciaKm: borrador.distanciaKm,
                tiempoEstimado: borrador.tiempoEstimado,
                comision: borrador.comision,
                costoEnvio: borrador.costoEnvio,
                propina: borrador.propina,
                metodoPago: borrador.metodoPago,
                creado: borrador.creado,
                actualizado: borrador.actualizado,
                items: borrador.items,
                pago,
                auditoria: borrador.auditoria,
                calificacion: null,
                _borrador: borrador
            };
        });

    // ---- Calificaciones (despues de los ids y de los ajustes de horario)
    for (const pedido of pedidos) {
        const comercio = comercios[pedido.comercioId - 1];
        const azar = crearAzar(`calificacion:${pedido.id}`);

        if (pedido.estado === 'entregado') {
            pedido.calificacion = pedido._borrador.deMaria
                ? (pedido._borrador.calificacionFija && { ...pedido._borrador.calificacionFija, creada: sumarMinutos(pedido.actualizado, entre(azar, 60, 8 * 60)) })
                : calificar(pedido, comercio, azar, datos);
        }

        delete pedido._borrador;
    }

    // ---- Favoritos
    const favoritos = [];

    if (maria) {
        for (const nombre of FAVORITOS_DE_MARIA) {
            favoritos.push({ clienteEmail: MARIA, comercioId: comercioPorNombre.get(nombre).id });
        }
    }

    for (const cliente of clientes) {
        const azar = crearAzar(`favoritos:${cliente.email}`);
        const cuantos = azar.pesado([0, 1, 2, 3], (n) => [30, 35, 25, 10][n]);
        const candidatos = comercios.filter((comercio) => comercio.pop > 0 && comercio.ciudad === cliente.ciudad);

        for (let i = 0; i < cuantos && candidatos.length > 0; i++) {
            const comercio = azar.pesado(candidatos, (candidato) => candidato.pop);
            candidatos.splice(candidatos.indexOf(comercio), 1);
            favoritos.push({ clienteEmail: cliente.email, comercioId: comercio.id });
        }
    }

    // ---- Las cuentas que hay que crear o poner al dia
    const personas = [
        ...comercios.map((comercio) => ({
            email: comercio.email, nombre: comercio.nombre, telefono: comercio.telefono, rol: 'comercio', creado: comercio.creado
        })),
        ...datos.clientes.map((cliente) => ({
            email: cliente.email,
            nombre: cliente.nombre,
            telefono: `3424${crearAzar(`telefono:${cliente.email}`).entero(100000, 999999)}`,
            rol: 'cliente',
            creado: sumarMinutos(ahora, -crearAzar(`alta:${cliente.email}`).entero(62, 90) * 24 * 60),
            cliente: { direccion: cliente.direccionTexto, lat: cliente.lat, lon: cliente.lon }
        })),
        ...datos.repartidores.map((repartidora) => ({
            email: repartidora.email,
            nombre: repartidora.nombre,
            telefono: `3424${crearAzar(`telefono:${repartidora.email}`).entero(100000, 999999)}`,
            rol: 'repartidor',
            creado: sumarMinutos(ahora, -crearAzar(`alta:${repartidora.email}`).entero(62, 90) * 24 * 60),
            repartidor: {
                dni: repartidora.dni,
                vehiculo: repartidora.vehiculo,
                patente: repartidora.patente,
                licencia: repartidora.vehiculo === 'bicicleta' ? 'No aplica' : repartidora.dni,
                lat: -31.655 - crearAzar(`posicion:${repartidora.email}`).entero(0, 250) / 10000,
                lon: -60.74 - crearAzar(`posicion:${repartidora.email}x`).entero(0, 400) / 10000
            }
        }))
    ];

    return { ahora, comercios, repartidoras, personas, pedidos, favoritos };
};

module.exports = { construirPlan, TOTAL_PEDIDOS, VENTANA_DIAS, RECORRIDO_MAXIMO_KM };
