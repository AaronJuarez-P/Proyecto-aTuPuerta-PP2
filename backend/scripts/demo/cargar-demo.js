// Carga la base de la demo: borra los comercios que hay y deja 50 comercios de 15 rubros en Santa Fe y
// Santo Tomé, con sus productos, imagenes, horarios y un historial de dos meses de pedidos entregados y
// calificados (para que el catalogo, las ventas y las estadisticas no arranquen vacios).
//
// QUE BORRA (todo en una sola transaccion: si algo falla, la base queda como estaba):
//   * Todos los comercios, y con ellos sus productos, horarios, favoritos y los items de los carritos.
//   * TODOS los pedidos, con sus items, pagos, auditoria, ubicaciones y calificaciones. No hay otra forma:
//     un pedido siempre es de un comercio (pedidos.comercio_id es RESTRICT) y se va con el.
//   * Los reclamos de esos pedidos, y TODAS las notificaciones (hablan de pedidos que ya no existen).
//   * Las cuentas que eran solo de comercio. Las que tambien son clientes o repartidores quedan.
//   QUEDAN los clientes, los repartidores, los administradores y los carritos (vacios).
//
// QUE DEJA: ver cuentas-demo.md (se escribe al terminar) y el README, seccion "Datos para la presentacion".
//
// Uso (desde backend/):
//   node scripts/demo/cargar-demo.js             muestra la base y lo que haria, sin tocar nada
//   node scripts/demo/cargar-demo.js --validar   solo revisa los datos y las imagenes (no se conecta a la base)
//   node scripts/demo/cargar-demo.js --confirmar borra y carga
//
// Opciones: --ahora=AAAA-MM-DDTHH:MM  fija la "hora actual" del historial (las pruebas la usan para repetir
//           corridas identicas). Sin ella se usa la hora de la compu, en ZONA_HORARIA.
//
// El historial llega hasta una hora antes de "ahora": si se carga antes del 1/12, el mes en curso de las
// estadisticas del administrador arranca en cero el dia 1. Se puede volver a correr cuando se quiera.

// El calculo de distancias y envios del historial es el del modo mock, sin red, aunque el .env diga "real".
// Va antes de requerir la base: dotenv no pisa las variables que ya existen.
process.env.MAPS_MODO = 'mock';

// El .env se lee ahora, antes que cualquier servicio: asi todos ven las mismas variables (la zona horaria, la
// tarifa del envio) sin importar el orden en que se requieran. Hay que correr el script desde backend/.
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const lib = require('./lib');

const args = process.argv.slice(2);
const CONFIRMAR = args.includes('--confirmar');
const SOLO_VALIDAR = args.includes('--validar');
const PARAMETRO_AHORA = args.find((arg) => arg.startsWith('--ahora='))?.slice('--ahora='.length);
// Seguro contra correrlo en la base equivocada: con --base=<nombre> aborta si la base conectada se llama distinto
const BASE_ESPERADA = args.find((arg) => arg.startsWith('--base='))?.slice('--base='.length);

const CONTRASENA = 'Test1234!';

// Para decirle a quien corra el script que migracion le falta
const MIGRACION_DE = {
    'comercios.logo': '20261124_logo_e_imagenes.sql',
    'productos.imagen': '20261124_logo_e_imagenes.sql',
    'pedidos.retirado_en': '20261001_pedidos_retirado_en.sql',
    'pedidos.costo_envio': '20261129_medios_de_pago_y_envio.sql',
    'pedidos.metodo_pago': '20261129_medios_de_pago_y_envio.sql',
    'pedidos.propina': '20261129_propina.sql',
    'pedidos.cancelable_hasta': '20261129_cancelacion.sql',
    'favoritos': '20261129_favoritos.sql',
    'calificaciones': '20261129_calificaciones.sql',
    'horarios_comercio': '20261129_horarios.sql'
};

const COLUMNAS_NECESARIAS = {
    pedidos: ['retirado_en', 'costo_envio', 'metodo_pago', 'propina', 'cancelable_hasta', 'motivo_cancelacion', 'destino_latitud', 'destino_longitud'],
    comercios: ['logo', 'latitud', 'longitud'],
    productos: ['imagen'],
    clientes: ['latitud', 'longitud'],
    auditoria_pedidos: ['usuario_id', 'detalle'],
    auditoria_productos: ['usuario_id'],
    favoritos: ['cliente_id', 'comercio_id'],
    calificaciones: ['pedido_id', 'puntaje_comercio', 'puntaje_repartidor', 'comentario'],
    horarios_comercio: ['dia_semana', 'abre', 'cierra']
};

// Donde viven Maria y Juan en la semilla, por si en la base todavia no se geocodificaron
const COORDENADAS_DE_LA_SEMILLA = {
    'maria.gomez@test.com': { lat: -31.676, lon: -60.7735 },
    'juan.perez@test.com': { lat: -31.6715, lon: -60.769 }
};

const EMAILS_DE_LA_SEMILLA_CLIENTES = Object.keys(COORDENADAS_DE_LA_SEMILLA);
const EMAILS_DE_LA_SEMILLA_REPARTIDORES = ['lucia.repartidor@test.com', 'carlos.repartidor@test.com'];

const pesos = (numero) => `$${Number(numero).toLocaleString('es-AR')}`;

const lineas = (titulo) => console.log(`\n${titulo}\n${'-'.repeat(titulo.length)}`);

// ---------------------------------------------------------------------------
// Lo que hay en la base
// ---------------------------------------------------------------------------

const CUENTAS = [
    ['usuarios', 'usuarios'], ['clientes', 'clientes'], ['repartidores', 'repartidores'], ['comercios', 'comercios'],
    ['productos', 'productos'], ['pedidos', 'pedidos'], ['calificaciones', 'calificaciones'], ['favoritos', 'favoritos'],
    ['reclamos', 'reclamos'], ['notificaciones', 'notificaciones']
];

// Las tablas salen de la lista de arriba, nunca del request
const contarTodo = async (conexion) => {
    const cuentas = {};

    for (const [clave, tabla] of CUENTAS) {
        const [filas] = await conexion.query(`SELECT COUNT(*) AS n FROM ${tabla}`);
        cuentas[clave] = Number(filas[0].n);
    }

    return cuentas;
};

const revisarEsquema = async (conexion) => {
    const [columnas] = await conexion.query(
        `SELECT TABLE_NAME AS tabla, COLUMN_NAME AS columna FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()`
    );
    const hay = new Set(columnas.map(({ tabla, columna }) => `${tabla}.${columna}`));
    const tablas = new Set(columnas.map(({ tabla }) => tabla));
    const faltan = [];

    for (const [tabla, lista] of Object.entries(COLUMNAS_NECESARIAS)) {
        if (!tablas.has(tabla)) {
            faltan.push({ que: tabla, migracion: MIGRACION_DE[tabla] });
            continue;
        }

        for (const columna of lista) {
            if (!hay.has(`${tabla}.${columna}`)) {
                faltan.push({ que: `${tabla}.${columna}`, migracion: MIGRACION_DE[`${tabla}.${columna}`] });
            }
        }
    }

    return faltan;
};

// Lo que hay en la base de Maria, Juan, Lucia y Carlos (de la semilla), que el plan necesita para armar sus pedidos
const leerExistentes = async (conexion) => {
    const [clientes] = await conexion.query(
        `SELECT u.email, c.direccion_entrega, c.latitud, c.longitud
         FROM clientes c INNER JOIN usuarios u ON u.id = c.usuario_id
         WHERE u.email IN (?) AND u.activo = TRUE`,
        [EMAILS_DE_LA_SEMILLA_CLIENTES]
    );

    const [repartidores] = await conexion.query(
        `SELECT u.email, r.tipo_vehiculo
         FROM repartidores r INNER JOIN usuarios u ON u.id = r.usuario_id
         WHERE u.email IN (?) AND u.activo = TRUE`,
        [EMAILS_DE_LA_SEMILLA_REPARTIDORES]
    );

    const existentes = { clientes: {}, repartidores: [] };

    for (const cliente of clientes) {
        const semilla = COORDENADAS_DE_LA_SEMILLA[cliente.email.toLowerCase()];
        existentes.clientes[cliente.email.toLowerCase()] = {
            direccion: cliente.direccion_entrega,
            lat: cliente.latitud === null ? semilla.lat : Number(cliente.latitud),
            lon: cliente.longitud === null ? semilla.lon : Number(cliente.longitud)
        };
    }

    // En el mismo orden de siempre, no en el que devuelva la base
    for (const email of EMAILS_DE_LA_SEMILLA_REPARTIDORES) {
        const fila = repartidores.find((repartidor) => repartidor.email.toLowerCase() === email);

        if (fila) {
            existentes.repartidores.push({ email, vehiculo: fila.tipo_vehiculo });
        }
    }

    return existentes;
};

// ---------------------------------------------------------------------------
// Fecha y hora de "ahora"
// ---------------------------------------------------------------------------

const calcularAhora = () => {
    if (PARAMETRO_AHORA) {
        const m = PARAMETRO_AHORA.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);

        if (!m) {
            throw new Error('--ahora tiene que ser AAAA-MM-DDTHH:MM, por ejemplo --ahora=2026-11-30T19:00');
        }

        return lib.fecha(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]));
    }

    const { ZONA_HORARIA } = require('../../src/services/horario.service');
    const partes = new Intl.DateTimeFormat('en-CA', {
        timeZone: ZONA_HORARIA, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date());
    const valor = (tipo) => Number(partes.find((parte) => parte.type === tipo).value);

    return lib.fecha(valor('year'), valor('month'), valor('day'), valor('hour'), valor('minute'), valor('second'));
};

// ---------------------------------------------------------------------------
// Inserciones
// ---------------------------------------------------------------------------

// tabla y columnas salen de listas fijas de este archivo; los valores van con placeholders
const insertarEnLotes = async (conexion, tabla, columnas, filas, tamanoLote = 400) => {
    for (let desde = 0; desde < filas.length; desde += tamanoLote) {
        await conexion.query(`INSERT INTO ${tabla} (${columnas.join(', ')}) VALUES ?`, [filas.slice(desde, desde + tamanoLote)]);
    }
};

const aTiempo = (momento) => (momento ? lib.aSql(momento) : null);

// Borra lo viejo (ver el encabezado). Devuelve cuantos eran, para el resumen.
const borrarLoViejo = async (conexion, emailsDeLaDemo) => {
    // query() devuelve [resultado, campos]: lo que interesa es cuantas filas se borraron
    const soloLosDe = (respuesta) => respuesta[0].affectedRows;
    const borrado = {};

    // Una repartidora con un pedido en camino lo deja de tener: queda libre, como cuando se cancela un pedido
    const [liberadas] = await conexion.query(
        `UPDATE repartidores SET disponible = TRUE
         WHERE id IN (SELECT repartidor_id FROM pedidos WHERE estado = 'en_camino' AND repartidor_id IS NOT NULL)`
    );
    borrado.repartidorasLiberadas = liberadas.affectedRows;

    const [duenos] = await conexion.query(`SELECT usuario_id FROM comercios`);
    const usuariosDeComercios = duenos.map((fila) => fila.usuario_id);

    borrado.reclamos = soloLosDe(await conexion.query(`DELETE FROM reclamos WHERE pedido_id IS NOT NULL`));
    borrado.pedidos = soloLosDe(await conexion.query(`DELETE FROM pedidos`));
    borrado.notificaciones = soloLosDe(await conexion.query(`DELETE FROM notificaciones`));
    borrado.comercios = soloLosDe(await conexion.query(`DELETE FROM comercios`));
    borrado.cuentas = 0;

    if (usuariosDeComercios.length > 0) {
        // Las cuentas que eran solo de comercio se van, salvo las de la demo (se ponen al dia mas abajo). Las que
        // tambien son clientes, repartidores o administradores quedan como clientes: usuarios.rol es la sesion
        // abierta y ya no hay ningun comercio atras.
        borrado.cuentas = soloLosDe(await conexion.query(
            `DELETE FROM usuarios
             WHERE id IN (?) AND email NOT IN (?)
               AND NOT EXISTS (SELECT 1 FROM clientes WHERE clientes.usuario_id = usuarios.id)
               AND NOT EXISTS (SELECT 1 FROM repartidores WHERE repartidores.usuario_id = usuarios.id)
               AND NOT EXISTS (SELECT 1 FROM administradores WHERE administradores.usuario_id = usuarios.id)`,
            [usuariosDeComercios, emailsDeLaDemo]
        ));

        await conexion.query(
            `UPDATE usuarios SET rol = 'cliente' WHERE id IN (?) AND email NOT IN (?) AND rol = 'comercio'`,
            [usuariosDeComercios, emailsDeLaDemo]
        );
    }

    return borrado;
};

// Crea o pone al dia las cuentas de la demo, por correo: asi se puede volver a correr sin duplicar nada.
// Devuelve { usuarioId, clienteId, repartidorId } de cada correo, y tambien de los de la semilla que el plan usa.
const prepararPersonas = async (conexion, plan, hashContrasena) => {
    const ids = new Map();

    for (const persona of plan.personas) {
        const [existentes] = await conexion.query(`SELECT id FROM usuarios WHERE email = ?`, [persona.email]);
        let usuarioId;

        if (existentes.length > 0) {
            usuarioId = existentes[0].id;
            await conexion.query(
                `UPDATE usuarios SET nombre = ?, contrasena = ?, telefono = ?, rol = ?, activo = TRUE WHERE id = ?`,
                [persona.nombre, hashContrasena, persona.telefono, persona.rol, usuarioId]
            );
        } else {
            const [alta] = await conexion.query(
                `INSERT INTO usuarios (nombre, email, contrasena, telefono, rol, activo, created_at) VALUES (?, ?, ?, ?, ?, TRUE, ?)`,
                [persona.nombre, persona.email, hashContrasena, persona.telefono, persona.rol, aTiempo(persona.creado)]
            );
            usuarioId = alta.insertId;
        }

        const entrada = { usuarioId, clienteId: null, repartidorId: null };

        if (persona.cliente) {
            const [perfil] = await conexion.query(`SELECT id FROM clientes WHERE usuario_id = ?`, [usuarioId]);
            const datos = [persona.cliente.direccion, persona.cliente.lat, persona.cliente.lon];

            if (perfil.length > 0) {
                await conexion.query(`UPDATE clientes SET direccion_entrega = ?, latitud = ?, longitud = ? WHERE id = ?`, [...datos, perfil[0].id]);
                entrada.clienteId = perfil[0].id;
            } else {
                const [alta] = await conexion.query(
                    `INSERT INTO clientes (usuario_id, direccion_entrega, latitud, longitud) VALUES (?, ?, ?, ?)`,
                    [usuarioId, ...datos]
                );
                entrada.clienteId = alta.insertId;
            }
        }

        if (persona.repartidor) {
            const r = persona.repartidor;
            const [conLaPatente] = await conexion.query(`SELECT usuario_id FROM repartidores WHERE patente = ?`, [r.patente]);

            if (conLaPatente.length > 0 && conLaPatente[0].usuario_id !== usuarioId) {
                throw new Error(`La patente ${r.patente} de ${persona.nombre} ya la usa otra repartidora de la base`);
            }

            const [perfil] = await conexion.query(`SELECT id FROM repartidores WHERE usuario_id = ?`, [usuarioId]);
            const datos = [r.dni, r.vehiculo, r.patente, r.licencia, r.lat, r.lon];

            if (perfil.length > 0) {
                await conexion.query(
                    `UPDATE repartidores SET dni = ?, tipo_vehiculo = ?, patente = ?, numero_licencia = ?, disponible = FALSE,
                            latitud_actual = ?, longitud_actual = ? WHERE id = ?`,
                    [...datos, perfil[0].id]
                );
                entrada.repartidorId = perfil[0].id;
            } else {
                const [alta] = await conexion.query(
                    `INSERT INTO repartidores (usuario_id, dni, tipo_vehiculo, patente, numero_licencia, disponible, latitud_actual, longitud_actual)
                     VALUES (?, ?, ?, ?, ?, FALSE, ?, ?)`,
                    [usuarioId, ...datos]
                );
                entrada.repartidorId = alta.insertId;
            }
        }

        ids.set(persona.email, entrada);
    }

    // Los que ya estaban (Maria, Juan, Lucia y Carlos) y el plan usa en sus pedidos
    const citados = new Set([
        ...plan.pedidos.map((pedido) => pedido.clienteEmail),
        ...plan.pedidos.map((pedido) => pedido.repartidorEmail),
        ...plan.favoritos.map((favorito) => favorito.clienteEmail)
    ].filter((email) => email && !ids.has(email)));

    for (const email of citados) {
        const [filas] = await conexion.query(
            `SELECT u.id AS usuario_id, c.id AS cliente_id, r.id AS repartidor_id
             FROM usuarios u
             LEFT JOIN clientes c ON c.usuario_id = u.id
             LEFT JOIN repartidores r ON r.usuario_id = u.id
             WHERE u.email = ?`,
            [email]
        );

        if (filas.length === 0) {
            throw new Error(`El plan usa a ${email} y no está en la base`);
        }

        ids.set(email, { usuarioId: filas[0].usuario_id, clienteId: filas[0].cliente_id, repartidorId: filas[0].repartidor_id });
    }

    return ids;
};

// Lo que tiene que cumplirse al terminar de cargar, antes del commit: si algo no cierra, se deshace todo
const verificarCarga = async (conexion, plan) => {
    const pruebas = [
        ['pedidos entregados sin un pago aprobado',
            `SELECT COUNT(*) AS n FROM pedidos p LEFT JOIN pagos g ON g.pedido_id = p.id
             WHERE p.estado = 'entregado' AND (g.id IS NULL OR g.estado <> 'aprobado')`, 0],
        ['pedidos entregados sin repartidora', `SELECT COUNT(*) AS n FROM pedidos WHERE estado = 'entregado' AND repartidor_id IS NULL`, 0],
        ['pedidos cuyo total no es la suma de sus items',
            `SELECT COUNT(*) AS n FROM pedidos p
             WHERE p.total <> (SELECT COALESCE(SUM(subtotal), 0) FROM items_pedido i WHERE i.pedido_id = p.id)`, 0],
        ['pagos cuyo monto no es total + envío + propina',
            `SELECT COUNT(*) AS n FROM pagos g INNER JOIN pedidos p ON p.id = g.pedido_id
             WHERE g.monto <> p.total + p.costo_envio + p.propina`, 0],
        ['calificaciones de pedidos que no se entregaron',
            `SELECT COUNT(*) AS n FROM calificaciones c INNER JOIN pedidos p ON p.id = c.pedido_id WHERE p.estado <> 'entregado'`, 0],
        ['pedidos en curso', `SELECT COUNT(*) AS n FROM pedidos WHERE estado NOT IN ('entregado', 'cancelado')`, 0],
        ['comercios', `SELECT COUNT(*) AS n FROM comercios`, plan.comercios.length],
        ['productos', `SELECT COUNT(*) AS n FROM productos`, plan.comercios.reduce((suma, comercio) => suma + comercio.productos.length, 0)],
        ['pedidos', `SELECT COUNT(*) AS n FROM pedidos`, plan.pedidos.length],
        ['calificaciones', `SELECT COUNT(*) AS n FROM calificaciones`, plan.pedidos.filter((pedido) => pedido.calificacion).length],
        ['favoritos', `SELECT COUNT(*) AS n FROM favoritos`, plan.favoritos.length]
    ];

    for (const [descripcion, sql, esperado] of pruebas) {
        const [filas] = await conexion.query(sql);
        const obtenido = Number(filas[0].n);

        if (obtenido !== esperado) {
            throw new Error(`Verificación fallida: ${descripcion}: hay ${obtenido} y tenían que ser ${esperado}`);
        }
    }
};

const cargar = async (conexion, plan, ids, imagenes) => {
    const usuarioDelComercio = new Map(plan.comercios.map((comercio) => [comercio.id, ids.get(comercio.email).usuarioId]));

    // ---- Comercios y sus horarios
    await insertarEnLotes(conexion, 'comercios',
        ['id', 'usuario_id', 'nombre', 'cuit_cuil', 'categoria', 'direccion', 'latitud', 'longitud', 'horario_atencion', 'logo', 'activo'],
        plan.comercios.map((c) => [c.id, ids.get(c.email).usuarioId, c.nombre, c.cuit, c.rubro, c.direccion, c.lat, c.lon, c.horarioTexto, imagenes.get(c.rutaLogo), true]));

    await insertarEnLotes(conexion, 'horarios_comercio', ['comercio_id', 'dia_semana', 'abre', 'cierra'],
        plan.comercios.flatMap((c) => c.franjas.map((franja) => [c.id, franja.dia, `${franja.abre}:00`, `${franja.cierra}:00`])));

    // ---- Productos y su auditoria (la app audita cada alta de un producto)
    const productos = plan.comercios.flatMap((c) => c.productos.map((p) => ({ ...p, comercioId: c.id })));

    await insertarEnLotes(conexion, 'productos',
        ['id', 'comercio_id', 'nombre', 'descripcion', 'imagen', 'categoria', 'precio', 'stock', 'activo', 'created_at', 'updated_at'],
        productos.map((p) => [p.id, p.comercioId, p.nombre, p.descripcion, imagenes.get(`${p.comercioId}:${p.id}`), p.categoria, p.precio, p.stock, true, aTiempo(p.creado), aTiempo(p.creado)]));

    await insertarEnLotes(conexion, 'auditoria_productos', ['producto_id', 'usuario_id', 'administrador_id', 'accion', 'fecha', 'hora'],
        productos.map((p) => [p.id, usuarioDelComercio.get(p.comercioId), null, 'INSERT', lib.soloFecha(p.creado), lib.soloHora(p.creado)]));

    // ---- Pedidos (con id explicito: asi la base sale igual cada vez) y todo lo que cuelga de ellos
    const idDe = (email, campo) => {
        const entrada = ids.get(email);

        if (!entrada || entrada[campo] === null) {
            throw new Error(`No hay ${campo} para ${email}`);
        }

        return entrada[campo];
    };

    await insertarEnLotes(conexion, 'pedidos',
        ['id', 'cliente_id', 'comercio_id', 'repartidor_id', 'retirado_en', 'estado', 'motivo_cancelacion', 'cancelable_hasta',
            'direccion_entrega', 'destino_latitud', 'destino_longitud', 'total', 'codigo', 'created_at', 'updated_at',
            'distancia_km', 'tiempo_estimado', 'comision', 'costo_envio', 'propina', 'metodo_pago'],
        plan.pedidos.map((p) => [
            p.id, idDe(p.clienteEmail, 'clienteId'), p.comercioId, p.repartidorEmail ? idDe(p.repartidorEmail, 'repartidorId') : null,
            aTiempo(p.retiradoEn), p.estado, p.motivoCancelacion, aTiempo(p.cancelableHasta),
            p.direccion, p.lat, p.lon, p.total, null, aTiempo(p.creado), aTiempo(p.actualizado),
            p.distanciaKm, p.tiempoEstimado, p.comision, p.costoEnvio, p.propina, p.metodoPago
        ]));

    await insertarEnLotes(conexion, 'items_pedido', ['pedido_id', 'producto_id', 'cantidad', 'precio_unit', 'subtotal'],
        plan.pedidos.flatMap((p) => p.items.map((i) => [p.id, i.productoId, i.cantidad, i.precioUnit, i.subtotal])));

    await insertarEnLotes(conexion, 'pagos', ['pedido_id', 'metodo', 'estado', 'monto', 'referencia_externa', 'motivo_rechazo', 'fecha_pago'],
        plan.pedidos.filter((p) => p.pago).map((p) => [p.id, p.pago.metodo, p.pago.estado, p.pago.monto, p.pago.referencia, p.pago.motivoRechazo, aTiempo(p.pago.fecha)]));

    // La auditoria, en el orden en que pasaron las cosas
    const usuarioDelActor = (pedido, actor) => {
        if (actor === null) {
            return null;
        }

        return actor === 'cliente' ? idDe(pedido.clienteEmail, 'usuarioId')
            : actor === 'comercio' ? usuarioDelComercio.get(pedido.comercioId)
                : idDe(pedido.repartidorEmail, 'usuarioId');
    };

    const auditoria = plan.pedidos.flatMap((p) => p.auditoria.map((paso) => ({
        momento: paso.momento,
        fila: [
            p.id, usuarioDelActor(p, paso.actor), null, paso.accion,
            paso.detalle.replace('{repartidor}', p.repartidorEmail ? String(idDe(p.repartidorEmail, 'repartidorId')) : ''),
            lib.soloFecha(paso.momento), lib.soloHora(paso.momento)
        ]
    }))).sort((a, b) => a.momento - b.momento).map((paso) => paso.fila);

    await insertarEnLotes(conexion, 'auditoria_pedidos', ['pedido_id', 'usuario_id', 'administrador_id', 'accion', 'detalle', 'fecha', 'hora'], auditoria);

    await insertarEnLotes(conexion, 'calificaciones',
        ['pedido_id', 'cliente_id', 'comercio_id', 'repartidor_id', 'puntaje_comercio', 'puntaje_repartidor', 'comentario', 'created_at'],
        plan.pedidos.filter((p) => p.calificacion).map((p) => [
            p.id, idDe(p.clienteEmail, 'clienteId'), p.comercioId, idDe(p.repartidorEmail, 'repartidorId'),
            p.calificacion.puntajeComercio, p.calificacion.puntajeRepartidor, p.calificacion.comentario, aTiempo(p.calificacion.creada)
        ]));

    // ---- Favoritos
    await insertarEnLotes(conexion, 'favoritos', ['cliente_id', 'comercio_id', 'created_at'],
        plan.favoritos.map((f) => [idDe(f.clienteEmail, 'clienteId'), f.comercioId, aTiempo(lib.sumarMinutos(plan.ahora, -30 * 24 * 60))]));
};

// ---------------------------------------------------------------------------
// Resumen
// ---------------------------------------------------------------------------

const escribirCuentas = (plan, datos) => {
    const filas = [
        '# Cuentas de la demo',
        '',
        `Contraseña de **todas**: \`${CONTRASENA}\`. Generado por \`cargar-demo.js\`. Los comercios entran con su correo **y su CUIL**.`,
        '',
        '## Comercios (se entra desde "Comercio" en el login)',
        '',
        '| Comercio | Rubro | Ciudad | Correo | CUIL |',
        '|---|---|---|---|---|',
        ...plan.comercios.map((c) => `| ${c.nombre} | ${c.rubro} | ${c.ciudad === 'SF' ? 'Santa Fe' : 'Santo Tomé'} | ${c.email} | ${c.cuit} |`),
        '',
        '## Clientes',
        '',
        '| Cliente | Correo | Dirección |',
        '|---|---|---|',
        '| María Gómez (la de la semilla, con su historial) | maria.gomez@test.com | la de la semilla |',
        '| Juan Pérez (de la semilla) | juan.perez@test.com | la de la semilla |',
        ...datos.clientes.map((c) => `| ${c.nombre} | ${c.email} | ${c.direccionTexto} |`),
        '',
        '## Repartidoras y repartidores',
        '',
        '| Nombre | Correo | Vehículo |',
        '|---|---|---|',
        '| Lucía Fernández (de la semilla) | lucia.repartidor@test.com | bicicleta |',
        '| Carlos Rodríguez (de la semilla) | carlos.repartidor@test.com | moto |',
        ...datos.repartidores.map((r) => `| ${r.nombre} | ${r.email} | ${r.vehiculo} |`),
        '',
        'Las repartidoras nuevas quedan **no disponibles**: en la demo trabaja la que se prende a mano.',
        ''
    ];

    fs.writeFileSync(path.join(__dirname, 'cuentas-demo.md'), filas.join('\n'));
};

const main = async () => {
    // ---- 1. Los datos, antes de tocar nada
    const { validarDatos } = require('./validar-datos');
    const { reglas, datos } = validarDatos();
    const conErrores = reglas.filter((regla) => regla.errores.length > 0);

    if (conErrores.length > 0) {
        lineas('Los datos de la demo tienen errores');

        for (const regla of conErrores) {
            console.log(`  [FALLO] ${regla.nombre}`);
            regla.errores.slice(0, 5).forEach((error) => console.log(`          ${error}`));
        }

        process.exitCode = 1;
        return;
    }

    console.log(`Datos de la demo: ${reglas.length} reglas cumplidas (${datos.comercios.length} comercios, ${datos.clientes.length} clientes, ${datos.repartidores.length} repartidores).`);

    if (SOLO_VALIDAR) {
        return;
    }

    // ---- 2. La base
    const database = require('../../src/database/database');
    const { guardarImagen, borrarImagenes, CARPETA_IMAGENES: CARPETA_UPLOADS } = require('../../src/services/imagen.service');
    const { CARPETA_IMAGENES: CARPETA_IMAGENES_DE_LA_DEMO } = require('./datos');
    const { estadosQueFaltanEnLaBase } = require('../../src/services/esquema.service');
    const { construirPlan } = require('./plan');
    const bcrypt = require('bcryptjs');

    let conexion = null;
    // Las imagenes que se escribieron en uploads y todavia no tienen una fila que las use
    const nuevas = [];
    let confirmada = false;

    try {
        conexion = await database.getConnection();
        const [[{ base }]] = await conexion.query(`SELECT DATABASE() AS base`);

        if (BASE_ESPERADA && base.toLowerCase() !== BASE_ESPERADA.toLowerCase()) {
            throw new Error(`Se esperaba la base "${BASE_ESPERADA}" (--base) y esto está conectado a "${base}". No se tocó nada.`);
        }

        const antes = await contarTodo(conexion);

        lineas(`Base de datos: ${base}`);
        console.log(CUENTAS.map(([clave]) => `${clave}: ${antes[clave]}`).join(' | '));

        const faltan = await revisarEsquema(conexion);

        if (faltan.length > 0) {
            lineas('A la base le falta esquema');
            faltan.forEach(({ que, migracion }) => console.log(`  falta ${que}${migracion ? ` -> correr backend/scripts/migraciones/${migracion}` : ''}`));
            process.exitCode = 1;
            return;
        }

        const sinEstados = await estadosQueFaltanEnLaBase(conexion);

        if (sinEstados.length > 0) {
            console.log(`\nOJO: a pedidos.estado le faltan los valores ${sinEstados.join(', ')}. La carga anda igual, pero el backend NO va a arrancar hasta correr la migración backend/scripts/migraciones/20261130_aceptar_pedido.sql.`);
        }

        // ---- 3. El plan
        const ahora = calcularAhora();
        const existentes = await leerExistentes(conexion);
        const plan = construirPlan({ datos, ahora, existentes });
        const entregados = plan.pedidos.filter((pedido) => pedido.estado === 'entregado').length;
        const productos = plan.comercios.reduce((suma, comercio) => suma + comercio.productos.length, 0);

        lineas('Lo que se va a cargar');
        console.log(`  ${plan.comercios.length} comercios, ${productos} productos, ${plan.pedidos.length} pedidos (${entregados} entregados y ${plan.pedidos.length - entregados} cancelados),`);
        console.log(`  ${plan.pedidos.filter((p) => p.calificacion).length} calificaciones, ${plan.favoritos.length} favoritos. El historial llega hasta ${lib.aSql(plan.ahora)} (menos una hora).`);
        console.log(`  Maria Gómez ${existentes.clientes['maria.gomez@test.com'] ? 'está' : 'NO está'} en la base${existentes.clientes['maria.gomez@test.com'] ? ' (con su historial)' : ' (sin su historial)'}; repartidoras de la semilla: ${existentes.repartidores.map((r) => r.email.split('.')[0]).join(', ') || 'ninguna'}.`);

        lineas('Lo que se va a borrar');
        console.log(`  ${antes.comercios} comercios, ${antes.productos} productos, ${antes.pedidos} pedidos, ${antes.calificaciones} calificaciones, ${antes.favoritos} favoritos, ${antes.reclamos} reclamos y ${antes.notificaciones} notificaciones.`);
        console.log('  Quedan: clientes, repartidores, administradores y carritos (vacíos).');

        if (!CONFIRMAR) {
            console.log('\nNo se tocó nada. Antes de confirmar, hacé un respaldo de la base y de la carpeta de imágenes:');
            console.log(`  mysqldump -u<usuario> ${base} > respaldo-${base}.sql   (y copiá backend/uploads)`);
            console.log('Para borrar y cargar: node scripts/demo/cargar-demo.js --confirmar');
            return;
        }

        // ---- 4. Las imagenes (antes de la transaccion) y la carga
        const hashContrasena = bcrypt.hashSync(CONTRASENA, 10);
        const imagenesViejas = [
            ...(await conexion.query(`SELECT logo AS nombre FROM comercios WHERE logo IS NOT NULL`))[0],
            ...(await conexion.query(`SELECT imagen AS nombre FROM productos WHERE imagen IS NOT NULL`))[0]
        ].map((fila) => fila.nombre);

        // De scripts/demo/imagenes a la carpeta de uploads del backend (ver lib.copiarImagenes)
        const imagenes = await lib.copiarImagenes(plan, { carpetaOrigen: CARPETA_IMAGENES_DE_LA_DEMO, guardarImagen, escritas: nuevas });

        await conexion.beginTransaction();

        const emailsDeLaDemo = plan.personas.map((persona) => persona.email);
        const borrado = await borrarLoViejo(conexion, emailsDeLaDemo);
        const ids = await prepararPersonas(conexion, plan, hashContrasena);

        await cargar(conexion, plan, ids, imagenes);
        await verificarCarga(conexion, plan);
        await conexion.commit();
        confirmada = true;
        nuevas.length = 0;

        // ---- 5. Despues del commit: los archivos viejos
        const referenciadas = new Set([...imagenes.values()]);
        const enCarpeta = fs.readdirSync(CARPETA_UPLOADS);
        const sueltas = enCarpeta.filter((nombre) => !referenciadas.has(nombre));
        await borrarImagenes([...imagenesViejas, ...sueltas]);

        escribirCuentas(plan, datos);

        const despues = await contarTodo(conexion);
        lineas('Listo');
        console.log(`  Borrado: ${borrado.comercios} comercios, ${borrado.pedidos} pedidos, ${borrado.reclamos} reclamos, ${borrado.notificaciones} notificaciones, ${borrado.cuentas} cuentas de comercio${borrado.repartidorasLiberadas ? `, ${borrado.repartidorasLiberadas} repartidoras liberadas` : ''}.`);
        console.log(`  Archivos de imágenes viejos borrados: ${new Set([...imagenesViejas, ...sueltas]).size}. En uploads quedan ${fs.readdirSync(CARPETA_UPLOADS).length}.`);
        console.log(`  Ahora: ${CUENTAS.map(([clave]) => `${clave}: ${despues[clave]}`).join(' | ')}`);
        console.log(`  Las cuentas (contraseña ${CONTRASENA}) están en backend/scripts/demo/cuentas-demo.md.`);
        console.log(`  Para probar: Librería del Sur (libreria.sur@test.com, CUIL 20405060708) y María (maria.gomez@test.com).`);
        console.log(`  Ticket medio ${pesos(Math.round(plan.pedidos.reduce((suma, pedido) => suma + pedido.total, 0) / plan.pedidos.length))}.`);
    } catch (error) {
        process.exitCode = 1;

        if (confirmada) {
            // El commit ya se hizo: la base tiene los datos nuevos y fallo algo de lo que viene despues
            // (los archivos viejos, el resumen). No se deshace nada.
            console.error(`\nLa carga SE HIZO (ya está confirmada en la base), pero falló un paso posterior: ${error.message}`);
            console.error('Revisá backend/uploads y, si hace falta, volvé a correr cargar-demo.js --confirmar: se puede repetir.');
            return;
        }

        try {
            await conexion?.rollback();
        } catch (errorDeRollback) {
            // La conexion puede no tener transaccion abierta (el error fue antes): no importa
        }

        // Las imagenes que se alcanzaron a escribir no quedan referenciadas por ninguna fila
        await borrarImagenes(nuevas);
        console.error(`\nNo se cargó nada: ${error.message}`);
    } finally {
        conexion?.release();
        await database.end();
    }
};

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
