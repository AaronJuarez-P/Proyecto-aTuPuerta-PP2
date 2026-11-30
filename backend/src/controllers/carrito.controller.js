const database = require("../database/database");
const { calcularRuta, geocodificarDireccion, estimarMinutos } = require("../services/maps.service");
const { asegurarCoordenadasComercio, asegurarCoordenadasCliente } = require("../services/ubicacion.service");
const {
    METODOS_PAGO,
    PROPINA_MAXIMA,
    calcularComision,
    calcularCostoEnvio,
    cambiarEstadoPedido,
    crearCobroEfectivo,
    validarPropina
} = require("../services/pedido.service");
const { registrarAuditoriaPedido } = require("../services/auditoria.service");
const {
    momentoLocal,
    estadoHorario,
    cargarHorarios,
    buscarComerciosCerrados
} = require("../services/horario.service");
const { enviarNotificaciones, enviarNotificacionRepartidores } = require("./notificaciones.controller");
const { obtenerIdValido } = require("../utils/validacion");

// Tope de pedidos.distancia_km, que es DECIMAL(6,2). Una direccion mal geocodificada
// del otro lado del mundo daria miles de km y MySQL en modo estricto cortaria el
// INSERT con "Out of range value", rompiendo la confirmacion con un 500.
const DISTANCIA_MAXIMA_KM = 9999.99;

const distanciaFallbackKm = () => {
    const valor = Number(process.env.MAPS_DISTANCIA_FALLBACK_KM);
    return Number.isFinite(valor) ? valor : 3;
};

const responderError = (res, codigo, mensaje, extra = {}) => {
    return res.status(codigo).json({
        codigo,
        estado: "error",
        datos: { mensaje, ...extra }
    });
};

// "Abre mañana a las 09:00" -> "abre mañana a las 09:00", para meterlo en medio de una frase
const enMinuscula = (texto) => texto.charAt(0).toLowerCase() + texto.slice(1);

// "A", "A y B", "A, B y C"
const unirNombres = (nombres) =>
    nombres.length <= 1 ? nombres.join("") : `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;

// Distancia, tiempo, comision y costo del envio de un comercio al domicilio del cliente.
//
// NUNCA tira y NUNCA deja de devolver un valor. distancia_km, tiempo_estimado y
// comision son NOT NULL, asi que hay que poner algo si o si, y un pedido que no se
// puede crear porque Mapbox no contesto es una caida de produccion regalada. Los tres
// valores son informativos mas una comision que el negocio puede absorber.
//
// comision es lo que gana el repartidor y costo_envio lo que paga el cliente (hoy es lo
// mismo, ver calcularCostoEnvio).
//
// origen_datos dice de donde salio cada numero ('mapbox', 'mock', 'estimado' o
// 'fallback'), para que la degradacion no sea silenciosa.
const calcularEnvio = async (origen, destino) => {
    if (!origen || !destino) {
        const distanciaKm = distanciaFallbackKm();

        return {
            distancia_km: distanciaKm,
            tiempo_estimado: estimarMinutos(distanciaKm),
            comision: calcularComision(distanciaKm),
            costo_envio: calcularCostoEnvio(distanciaKm),
            origen_datos: 'fallback'
        };
    }

    const ruta = await calcularRuta({ origen, destino });
    const distanciaKm = Math.min(ruta.distanciaKm, DISTANCIA_MAXIMA_KM);

    return {
        distancia_km: distanciaKm,
        tiempo_estimado: ruta.duracionMinutos,
        comision: calcularComision(distanciaKm),
        costo_envio: calcularCostoEnvio(distanciaKm),
        origen_datos: ruta.origenDatos
    };
};

// La FASE 1 de confirmarCarrito (ver abajo), sacada a una funcion para que cotizarEnvio
// haga EXACTAMENTE la misma cuenta: lo que el cliente ve en el carrito y en el checkout es
// lo que despues se cobra. No abre ninguna transaccion ni lockea nada, porque habla con
// Mapbox y esa llamada nunca va adentro de una transaccion.
//
// Devuelve { error: { codigo, mensaje } } o
// { cliente, carritoId, direccionEntrega, destino, comercios, envioPorComercio }.
// envioPorComercio es un Map con el id del comercio como string: mas abajo se busca con
// Object.keys(), que devuelve strings.
const calcularEnviosDelCarrito = async ({ idUsuario, direccionBody }) => {
    const [clientes] = await database.query(
        `SELECT id, direccion_entrega, latitud, longitud FROM clientes WHERE usuario_id = ?`,
        [idUsuario]
    );

    if (clientes.length === 0) {
        return { error: { codigo: 404, mensaje: "No existe un perfil de cliente para este usuario" } };
    }
    const cliente = clientes[0];

    const [carritos] = await database.query(
        `SELECT id FROM carritos WHERE cliente_id = ?`,
        [cliente.id]
    );

    if (carritos.length === 0) {
        return { error: { codigo: 404, mensaje: "No tenés un carrito activo" } };
    }
    const carritoId = carritos[0].id;

    // La direccion se resuelve aca arriba porque es lo que define el destino de
    // todas las rutas. Antes se validaba adentro de la transaccion, donde no
    // necesitaba estar.
    let direccionEntrega = cliente.direccion_entrega;
    let usaDireccionDelPerfil = true;

    if (direccionBody !== undefined) {
        const direccionLimpia = String(direccionBody).trim();

        if (direccionLimpia.length === 0 || direccionLimpia.length > 200) {
            return { error: { codigo: 400, mensaje: "direccion_entrega inválida (debe tener entre 1 y 200 caracteres)" } };
        }

        direccionEntrega = direccionLimpia;
        usaDireccionDelPerfil = false;
    }

    // Si usa la direccion de su perfil y el cliente ya tiene coordenadas, se
    // reusan sin gastar una llamada. Una direccion puntual del body se geocodifica
    // pero NO se guarda en clientes: es una entrega suelta, no un cambio de perfil.
    const destino = usaDireccionDelPerfil
        ? await asegurarCoordenadasCliente(database, cliente)
        : await geocodificarDireccion(direccionEntrega);

    // Los comercios del carrito, sin lockear nada: solo para saber cuantas rutas
    // hay que calcular y desde donde.
    const [comercios] = await database.query(
        `SELECT DISTINCT c.id, c.direccion, c.latitud, c.longitud
         FROM items_carrito ic
         INNER JOIN productos p ON p.id = ic.producto_id
         INNER JOIN comercios c ON c.id = p.comercio_id
         WHERE ic.carrito_id = ?`,
        [carritoId]
    );

    if (comercios.length === 0) {
        return { error: { codigo: 400, mensaje: "El carrito está vacío" } };
    }

    // En paralelo: las rutas de comercios distintos son independientes entre si.
    // Con N comercios la espera del peor caso es un timeout, no N timeouts.
    const envios = await Promise.all(
        comercios.map(async (comercio) => {
            const origen = await asegurarCoordenadasComercio(database, comercio);
            return [String(comercio.id), await calcularEnvio(origen, destino)];
        })
    );

    return { cliente, carritoId, direccionEntrega, destino, comercios, envioPorComercio: new Map(envios) };
};

// POST /api/carrito/envio
// Body opcional: { direccion_entrega } (la misma regla que confirmar)
//
// Cuanto va a costar el envio de cada pedido del carrito, ANTES de confirmar. Hay un envio
// por comercio porque confirmar crea un pedido por comercio y cada uno lo lleva un
// repartidor. Usa la misma cuenta que confirmar (calcularEnviosDelCarrito), asi que lo
// que se cotiza es lo que se cobra.
//
// No va dentro de GET /carrito/listar a proposito: el contador del header lo pide todo el
// tiempo, y con Mapbox real cada vez serian llamadas de mas. Lo piden solo el carrito y el
// checkout.
const cotizarEnvio = async (req, res) => {
    try {
        const fase1 = await calcularEnviosDelCarrito({
            idUsuario: req.usuario.id,
            direccionBody: req.body?.direccion_entrega
        });

        if (fase1.error) {
            return responderError(res, fase1.error.codigo, fase1.error.mensaje);
        }

        const envios = fase1.comercios.map((comercio) => {
            const envio = fase1.envioPorComercio.get(String(comercio.id));

            return {
                comercio_id: comercio.id,
                distancia_km: envio.distancia_km,
                tiempo_estimado: envio.tiempo_estimado,
                costo_envio: envio.costo_envio,
                origen_datos: envio.origen_datos
            };
        });

        const totalEnvio = Number(envios.reduce((suma, envio) => suma + envio.costo_envio, 0).toFixed(2));

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: { envios, total_envio: totalEnvio }
        });

    } catch (error) {
        console.error(error);
        return responderError(res, 500, "Error interno del servidor");
    }
};

const agregarAlCarrito = async (req, res) => {
    let connection;
    try {
        const idUsuario = req.usuario.id;
        const { id_producto, cantidad } = req.body;

        if (!Number.isInteger(id_producto) || !Number.isInteger(cantidad) || cantidad <= 0) {
            return res.status(400).json({
                codigo: 400,
                estado: "error",
                datos: { mensaje: "id_producto y cantidad deben ser números válidos" }
            });
        }

        connection = await database.getConnection();
        await connection.beginTransaction();

        const [clientes] = await connection.query(
            `SELECT id FROM clientes WHERE usuario_id = ?`,
            [idUsuario]
        );

        if (clientes.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                codigo: 404,
                estado: "error",
                datos: { mensaje: "No existe un perfil de cliente para este usuario" }
            });
        }
        const cliente = clientes[0];

        const [productos] = await connection.query(
            `SELECT id, precio, stock, activo FROM productos WHERE id = ? FOR UPDATE`,
            [id_producto]
        );

        if (productos.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                codigo: 404,
                estado: "error",
                datos: { mensaje: "Producto no encontrado" }
            });
        }
        const producto = productos[0];

        if (!producto.activo) {
            await connection.rollback();
            return res.status(400).json({
                codigo: 400,
                estado: "error",
                datos: { mensaje: "El producto no está disponible" }
            });
        }

        const [carritos] = await connection.query(
            `SELECT id FROM carritos WHERE cliente_id = ?`,
            [cliente.id]
        );

        let carritoId;
        if (carritos.length > 0) {
            carritoId = carritos[0].id;
        } else {
            try {
                const [nuevoCarrito] = await connection.query(
                    `INSERT INTO carritos (cliente_id) VALUES (?)`,
                    [cliente.id]
                );
                carritoId = nuevoCarrito.insertId;
            } catch (err) {
                if (err.code === "ER_DUP_ENTRY") {
                    const [carritoExistente] = await connection.query(
                        `SELECT id FROM carritos WHERE cliente_id = ?`,
                        [cliente.id]
                    );
                    carritoId = carritoExistente[0].id;
                } else {
                    throw err;
                }
            }
        }

        const [itemsExistentes] = await connection.query(
            `SELECT cantidad FROM items_carrito WHERE carrito_id = ? AND producto_id = ? FOR UPDATE`,
            [carritoId, id_producto]
        );

        const cantidadPrevia = itemsExistentes.length > 0 ? itemsExistentes[0].cantidad : 0;
        const cantidadTotal = cantidadPrevia + cantidad;

        if (producto.stock < cantidadTotal) {
            await connection.rollback();
            return res.status(400).json({
                codigo: 400,
                estado: "error",
                datos: {
                    mensaje: `Stock insuficiente (disponible: ${producto.stock}, ya tenés ${cantidadPrevia} en el carrito)`
                }
            });
        }

        await connection.query(
            `INSERT INTO items_carrito (carrito_id, producto_id, cantidad)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE cantidad = cantidad + VALUES(cantidad)`,
            [carritoId, id_producto, cantidad]
        );

        await connection.commit();

        return res.status(201).json({
            codigo: 201,
            estado: "exito",
            datos: { carritoId, mensaje: "Producto agregado al carrito" }
        });

    } catch (error) {
        console.error(error);
        if (connection) await connection.rollback();
        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    } finally {
        if (connection) connection.release();
    }
};

const listarProductosCarrito = async (req, res) => {
    let connection;
    try {
        const idUsuario = req.usuario?.id;

        if (!idUsuario) {
            return res.status(401).json({
                codigo: 401,
                estado: "error",
                datos: { mensaje: "No autenticado" }
            });
        }

        connection = await database.getConnection();

        const [clientes] = await connection.query(
            `SELECT id, direccion_entrega FROM clientes WHERE usuario_id = ?`,
            [idUsuario]
        );

        if (clientes.length === 0) {
            return res.status(404).json({
                codigo: 404,
                estado: "error",
                datos: { mensaje: "No existe un perfil de cliente para este usuario" }
            });
        }
        const cliente = clientes[0];

        const [carritos] = await connection.query(
            `SELECT id FROM carritos WHERE cliente_id = ?`,
            [cliente.id]
        );

        if (carritos.length === 0) {
            return res.status(200).json({
                codigo: 200,
                estado: "exito",
                datos: {
                    vacio: true,
                    comercios: [],
                    total_general: 0
                }
            });
        }
        const carritoId = carritos[0].id;

        const [items] = await connection.query(
            `SELECT
                ic.id AS item_carrito_id,
                ic.cantidad,
                p.id AS producto_id,
                p.nombre AS producto_nombre,
                p.descripcion,
                p.categoria,
                p.imagen,
                p.precio,
                p.stock,
                p.activo AS producto_activo,
                c.id AS comercio_id,
                c.nombre AS comercio_nombre,
                c.activo AS comercio_activo
             FROM items_carrito ic
             INNER JOIN productos p ON p.id = ic.producto_id
             INNER JOIN comercios c ON c.id = p.comercio_id
             WHERE ic.carrito_id = ?
             ORDER BY c.nombre, p.nombre`,
            [carritoId]
        );

        if (items.length === 0) {
            return res.status(200).json({
                codigo: 200,
                estado: "exito",
                datos: {
                    vacio: true,
                    comercios: [],
                    total_general: 0
                }
            });
        }

        const comerciosMap = {};
        let totalGeneral = 0;

        for (const item of items) {
            const precioUnitario = Number(item.precio);
            const subtotal = Number((precioUnitario * item.cantidad).toFixed(2));

            const disponible =
                Boolean(item.producto_activo) &&
                Boolean(item.comercio_activo) &&
                item.stock >= item.cantidad;

            if (!comerciosMap[item.comercio_id]) {
                comerciosMap[item.comercio_id] = {
                    comercio_id: item.comercio_id,
                    comercio_nombre: item.comercio_nombre,
                    comercio_activo: Boolean(item.comercio_activo),
                    items: [],
                    subtotal_comercio: 0
                };
            }

            comerciosMap[item.comercio_id].items.push({
                item_carrito_id: item.item_carrito_id,
                producto_id: item.producto_id,
                nombre: item.producto_nombre,
                descripcion: item.descripcion,
                categoria: item.categoria,
                imagen: item.imagen,
                precio_unitario: precioUnitario,
                cantidad: item.cantidad,
                subtotal,
                stock_disponible: item.stock,
                producto_activo: Boolean(item.producto_activo),
                disponible
            });

            if (disponible) {
                comerciosMap[item.comercio_id].subtotal_comercio = Number(
                    (comerciosMap[item.comercio_id].subtotal_comercio + subtotal).toFixed(2)
                );
                totalGeneral = Number((totalGeneral + subtotal).toFixed(2));
            }
        }

        // Si cada comercio esta abierto ahora (29/11): true, false, o null si no cargo horario (un
        // comercio sin horario esta "siempre abierto"). Es lo que usa el front para avisar y para no
        // dejar seguir, y lo mismo que mira confirmar. El horario no cambia el total ni la
        // disponibilidad de los productos: un carrito con un comercio cerrado se puede armar.
        const momento = momentoLocal();
        const horarios = await cargarHorarios(connection, Object.keys(comerciosMap).map(Number));

        for (const grupo of Object.values(comerciosMap)) {
            const horario = estadoHorario(horarios.get(grupo.comercio_id) ?? [], momento);
            grupo.abierto_ahora = horario.abierto;
            grupo.estado_horario = horario.texto;
        }

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                vacio: false,
                direccion_entrega_default: cliente.direccion_entrega,
                comercios: Object.values(comerciosMap),
                total_general: totalGeneral
            }
        });

    } catch (error) {
        console.error(error);
        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    } finally {
        if (connection) connection.release();
    }
};

const eliminarProductoCarrito = async (req, res) => {
    let connection;
    try {
        const idUsuario = req.usuario.id;
        const id_producto = obtenerIdValido(req.params.id_producto);

        // obtenerIdValido y no isNaN(Number()): "1.5", "-3" o "1e2" pasaban como ids
        if (id_producto === null) {
            return res.status(400).json({
                codigo: 400,
                estado: "error",
                datos: { mensaje: "id_producto inválido" }
            });
        }

        connection = await database.getConnection();
        await connection.beginTransaction();

        const [clientes] = await connection.query(
            `SELECT id FROM clientes WHERE usuario_id = ?`,
            [idUsuario]
        );

        if (clientes.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                codigo: 404,
                estado: "error",
                datos: { mensaje: "No existe un perfil de cliente para este usuario" }
            });
        }
        const cliente = clientes[0];

        const [carritos] = await connection.query(
            `SELECT id FROM carritos WHERE cliente_id = ?`,
            [cliente.id]
        );

        if (carritos.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                codigo: 404,
                estado: "error",
                datos: { mensaje: "No tenés un carrito activo" }
            });
        }
        const carritoId = carritos[0].id;

        const [item] = await connection.query(
            `SELECT id FROM items_carrito WHERE carrito_id = ? AND producto_id = ?`,
            [carritoId, id_producto]
        );

        if (item.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                codigo: 404,
                estado: "error",
                datos: { mensaje: "Ese producto no está en tu carrito" }
            });
        }

        await connection.query(
            `DELETE FROM items_carrito WHERE id = ?`,
            [item[0].id]
        );

        await connection.commit();

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: { mensaje: "Producto eliminado del carrito" }
        });

    } catch (error) {
        console.error(error);
        if (connection) await connection.rollback();
        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    } finally {
        if (connection) connection.release();
    }
};

// PATCH /api/carrito/:id_producto
// Body: { cantidad } con la cantidad NUEVA del producto en el carrito, no un delta.
//
// Es lo que usan los botones "+" y "-" del carrito del front: agregarAlCarrito suma, y sin
// esto la unica forma de bajar una cantidad era sacar el producto entero. Cantidad 0 no
// vale a proposito: sacar un producto es DELETE /api/carrito/:id_producto, siempre una
// accion explicita.
//
// Mismo orden de locks que agregarAlCarrito (primero el producto, despues el item), para
// validar contra el stock vigente sin cruzarse con un alta del mismo producto.
const actualizarCantidadCarrito = async (req, res) => {
    let connection;
    try {
        const id_producto = obtenerIdValido(req.params.id_producto);
        const { cantidad } = req.body ?? {};

        if (id_producto === null) {
            return res.status(400).json({
                codigo: 400,
                estado: "error",
                datos: { mensaje: "id_producto inválido" }
            });
        }

        if (!Number.isInteger(cantidad) || cantidad <= 0) {
            return res.status(400).json({
                codigo: 400,
                estado: "error",
                datos: { mensaje: "cantidad tiene que ser un número entero mayor a 0. Para sacar el producto usá DELETE /api/carrito/:id_producto" }
            });
        }

        connection = await database.getConnection();
        await connection.beginTransaction();

        // req.clienteId lo deja resolverCliente (ver carrito.routes.js)
        const [carritos] = await connection.query(
            `SELECT id FROM carritos WHERE cliente_id = ?`,
            [req.clienteId]
        );

        if (carritos.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                codigo: 404,
                estado: "error",
                datos: { mensaje: "No tenés un carrito activo" }
            });
        }
        const carritoId = carritos[0].id;

        const [productos] = await connection.query(
            `SELECT stock, activo FROM productos WHERE id = ? FOR UPDATE`,
            [id_producto]
        );

        const [items] = await connection.query(
            `SELECT id FROM items_carrito WHERE carrito_id = ? AND producto_id = ? FOR UPDATE`,
            [carritoId, id_producto]
        );

        if (items.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                codigo: 404,
                estado: "error",
                datos: { mensaje: "Ese producto no está en tu carrito" }
            });
        }

        if (productos.length === 0 || !productos[0].activo) {
            await connection.rollback();
            return res.status(400).json({
                codigo: 400,
                estado: "error",
                datos: { mensaje: "El producto no está disponible" }
            });
        }

        if (productos[0].stock < cantidad) {
            await connection.rollback();
            return res.status(400).json({
                codigo: 400,
                estado: "error",
                datos: { mensaje: `Stock insuficiente (disponible: ${productos[0].stock})` }
            });
        }

        await connection.query(
            `UPDATE items_carrito SET cantidad = ? WHERE id = ?`,
            [cantidad, items[0].id]
        );

        await connection.commit();

        return res.status(200).json({
            codigo: 200,
            estado: "exito",
            datos: {
                mensaje: "Cantidad actualizada",
                item: { producto_id: id_producto, cantidad }
            }
        });

    } catch (error) {
        console.error(error);
        if (connection) await connection.rollback();
        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    } finally {
        if (connection) connection.release();
    }
};

// POST /api/carrito/confirmar
//
// Va en DOS FASES a proposito (semana 9).
//
// La fase 1 lee el carrito y calcula las rutas SIN transaccion abierta. La fase 2
// abre la transaccion, lockea los productos y crea los pedidos. Tienen que estar
// separadas porque la fase 1 habla con Mapbox: si la llamada quedara adentro de la
// transaccion, habria filas de productos lockeadas mientras se espera la red, y con
// varios comercios y el timeout de 5 s eso son varios segundos de lock sobre
// productos que otros clientes estan intentando comprar.
//
// La regla que sale de ahi: adentro de la transaccion NUNCA hay una llamada de red.
const confirmarCarrito = async (req, res) => {
    let connection;
    try {
        const idUsuario = req.usuario.id;

        // Como eligio pagar en el checkout. Sin decirlo queda en mercadopago, que es lo
        // unico que habia antes: asi las guias y las pruebas viejas siguen andando igual.
        // Se valida antes de la fase 1 para no gastar una llamada a Mapbox en un pedido que
        // se va a rechazar.
        const metodoPago = req.body?.metodo_pago === undefined ? 'mercadopago' : req.body.metodo_pago;

        if (!METODOS_PAGO.includes(metodoPago)) {
            return responderError(res, 400, `metodo_pago tiene que ser uno de: ${METODOS_PAGO.join(', ')}`);
        }

        const enEfectivo = metodoPago === 'efectivo';

        // La propina que el cliente le deja al repartidor (29/11). Se le suma a CADA pedido de
        // la compra, porque cada uno lo lleva un repartidor distinto. Sin decirla vale 0. Se
        // valida en el mismo lugar y por el mismo motivo que el medio de pago: antes de la fase
        // 1, para no gastar una llamada a Mapbox en un pedido que se va a rechazar, y sin crear
        // nada (el carrito queda como estaba).
        const propina = validarPropina(req.body?.propina);

        if (propina === null) {
            return responderError(res, 400, `propina tiene que ser un número entero de pesos, entre 0 y ${PROPINA_MAXIMA}`);
        }

        // ---------------------------------------------------------------
        // FASE 1 - lectura y calculo de rutas, contra el pool
        // ---------------------------------------------------------------

        // Los pasos de esta fase viven en calcularEnviosDelCarrito, que usa tambien
        // cotizarEnvio: lo que se cotiza en el carrito es lo que se cobra aca.
        const fase1 = await calcularEnviosDelCarrito({
            idUsuario,
            direccionBody: req.body?.direccion_entrega
        });

        if (fase1.error) {
            return responderError(res, fase1.error.codigo, fase1.error.mensaje);
        }

        const { cliente, carritoId, direccionEntrega, destino, envioPorComercio } = fase1;

        // Un comercio con horario cargado que esta cerrado ahora no recibe pedidos (29/11). Se
        // pueden mirar sus productos y dejarlos en el carrito, y hasta cotizar el envio, pero no
        // confirmar: se corta ANTES de la transaccion, sin tocar stock ni crear nada. Un comercio
        // sin horario nunca esta cerrado. Un pedido que ya existe sigue su curso aunque el comercio
        // cierre: esto mira solo los comercios de este carrito, al confirmar.
        const cerrados = await buscarComerciosCerrados(database, [...envioPorComercio.keys()]);

        if (cerrados.length > 0) {
            const mensaje = cerrados.length === 1
                ? `${cerrados[0].comercio_nombre} está cerrado ahora (${enMinuscula(cerrados[0].estado_horario)}). ` +
                  "Podés dejar sus productos en el carrito y confirmar cuando abra, o sacarlos."
                : `${unirNombres(cerrados.map((comercio) => comercio.comercio_nombre))} están cerrados ahora. ` +
                  "Podés dejar sus productos en el carrito y confirmar cuando abran, o sacarlos.";

            return responderError(res, 409, mensaje, { comercios_cerrados: cerrados });
        }

        // ---------------------------------------------------------------
        // FASE 2 - transaccion: lock de productos, stock y alta de pedidos
        // ---------------------------------------------------------------

        connection = await database.getConnection();
        await connection.beginTransaction();

        const [items] = await connection.query(
            `SELECT
                ic.id AS item_carrito_id,
                ic.producto_id,
                ic.cantidad,
                p.nombre AS producto_nombre,
                p.precio,
                p.stock,
                p.activo AS producto_activo,
                p.comercio_id,
                c.nombre AS comercio_nombre,
                c.activo AS comercio_activo,
                c.usuario_id AS comercio_usuario_id
             FROM items_carrito ic
             INNER JOIN productos p ON p.id = ic.producto_id
             INNER JOIN comercios c ON c.id = p.comercio_id
             WHERE ic.carrito_id = ?
             FOR UPDATE`,
            [carritoId]
        );

        if (items.length === 0) {
            await connection.rollback();
            return res.status(400).json({
                codigo: 400,
                estado: "error",
                datos: { mensaje: "El carrito está vacío" }
            });
        }

        const errores = [];

        for (const item of items) {
            if (!item.producto_activo) {
                errores.push({
                    producto_id: item.producto_id,
                    mensaje: `El producto "${item.producto_nombre}" ya no está disponible`
                });
            } else if (!item.comercio_activo) {
                errores.push({
                    producto_id: item.producto_id,
                    mensaje: `El comercio del producto "${item.producto_nombre}" no está disponible`
                });
            } else if (item.stock < item.cantidad) {
                errores.push({
                    producto_id: item.producto_id,
                    mensaje: `Stock insuficiente para "${item.producto_nombre}" (disponible: ${item.stock})`
                });
            }
        }

        if (errores.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                codigo: 409,
                estado: "error",
                datos: {
                    mensaje: "Hay productos en tu carrito que no se pueden confirmar. Eliminalos para continuar.",
                    errores
                }
            });
        }

        const itemsPorComercio = {};
        for (const item of items) {
            if (!itemsPorComercio[item.comercio_id]) {
                itemsPorComercio[item.comercio_id] = [];
            }
            itemsPorComercio[item.comercio_id].push(item);
        }

        const pedidosCreados = [];
        // Lo que hace falta para avisar, despues del commit, de los pedidos en efectivo
        const avisosEfectivo = [];

        // Un pedido por cada comercio presente en el carrito.
        for (const comercioId of Object.keys(itemsPorComercio)) {
            const itemsDelComercio = itemsPorComercio[comercioId];

            const totalComercio = Number(
                itemsDelComercio
                    .reduce((acumulado, item) => acumulado + Number(item.precio) * item.cantidad, 0)
                    .toFixed(2)
            );

            // El envio ya viene calculado de la fase 1. Si este comercio no esta en el
            // Map es porque el carrito cambio entre las dos fases (un doble submit):
            // se usa el fallback, que es calculo local. Nunca una llamada de red aca
            // adentro.
            const envio = envioPorComercio.get(String(comercioId)) ?? await calcularEnvio(null, null);

            // Nace en 'pago_espera': el pago lo mueve a en_preparacion o a cancelado
            // (ver TRANSICIONES_PEDIDO en pedido.service.js). Hasta la semana 13 aca
            // decia 'pendiente_pago', un valor que ya no estaba en el ENUM: MySQL en
            // modo estricto cortaba el INSERT y XAMPP, que no lo usa, guardaba el
            // estado vacio y el pedido despues no se podia pagar.
            const [resultadoPedido] = await connection.query(
                `INSERT INTO pedidos
                    (cliente_id, comercio_id, estado, direccion_entrega,
                     destino_latitud, destino_longitud, total,
                     distancia_km, tiempo_estimado, comision, costo_envio, propina, metodo_pago)
                 VALUES (?, ?, 'pago_espera', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    cliente.id, comercioId, direccionEntrega,
                    destino?.latitud ?? null, destino?.longitud ?? null,
                    totalComercio,
                    envio.distancia_km, envio.tiempo_estimado, envio.comision, envio.costo_envio,
                    propina, metodoPago
                ]);

            const pedidoId = resultadoPedido.insertId;

            // Semana 7: el alta tambien queda en la auditoria, no solo los cambios
            await registrarAuditoriaPedido(connection, {
                pedidoId,
                usuarioId: idUsuario,
                accion: 'INSERT',
                detalle: 'Pedido creado en pago_espera'
            });

            for (const item of itemsDelComercio) {
                const subtotal = Number((Number(item.precio) * item.cantidad).toFixed(2));

                await connection.query(
                    `INSERT INTO items_pedido (pedido_id, producto_id, cantidad, precio_unit, subtotal)
                     VALUES (?, ?, ?, ?, ?)`,
                    [pedidoId, item.producto_id, item.cantidad, item.precio, subtotal]
                );

                await connection.query(
                    `UPDATE productos SET stock = stock - ? WHERE id = ?`,
                    [item.cantidad, item.producto_id]
                );
            }

            // Lo que paga el cliente: los productos, el envio y la propina. Es la misma suma
            // que hace totalAPagarSql en las consultas (pedido.service.js), asi que el monto
            // del cobro en efectivo y el que despues muestra la API coinciden al centavo.
            const totalAPagar = Number((totalComercio + envio.costo_envio + propina).toFixed(2));

            // En efectivo no hay nada que esperar: el pedido sale directo a preparacion, con
            // su pago 'pendiente' que dice cuanto cobrar al entregar (ver el encabezado de
            // "Pago en efectivo" en pedido.service.js). Va despues de los items y el stock,
            // y en la misma transaccion: o queda todo, o no queda nada.
            if (enEfectivo) {
                await crearCobroEfectivo(connection, { pedidoId, monto: totalAPagar });
                await cambiarEstadoPedido(connection, {
                    pedidoId,
                    nuevoEstado: 'en_preparacion',
                    usuarioId: idUsuario,
                    detalle: 'se paga en efectivo al recibirlo'
                });

                avisosEfectivo.push({
                    pedidoId,
                    comercio: itemsDelComercio[0].comercio_nombre,
                    comercioUsuarioId: itemsDelComercio[0].comercio_usuario_id,
                    totalAPagar
                });
            }

            pedidosCreados.push({
                pedidoId,
                comercioId,
                comercio: itemsDelComercio[0].comercio_nombre,
                metodo_pago: metodoPago,
                estado: enEfectivo ? 'en_preparacion' : 'pago_espera',
                total: totalComercio,
                costo_envio: envio.costo_envio,
                propina,
                total_a_pagar: totalAPagar,
                distancia_km: envio.distancia_km,
                tiempo_estimado: envio.tiempo_estimado,
                comision: envio.comision,
                origen_datos: envio.origen_datos
            });

            // Sin notificación al comercio acá si espera un pago online: todavía no hay pago
            // confirmado. En efectivo se avisa despues del commit (ver mas abajo).
        }

        await connection.query(`DELETE FROM items_carrito WHERE carrito_id = ?`, [carritoId]);
        await connection.query(`DELETE FROM carritos WHERE id = ?`, [carritoId]);

        await connection.commit();

        // Semana 11 (CU27): "pedido confirmado". Al cliente si, al comercio todavia no:
        // el comercio se entera cuando se aprueba el pago (ver pago.controller.js).
        if (!enEfectivo) {
            for (const pedido of pedidosCreados) {
                await enviarNotificaciones(idUsuario, {
                    tipo: "pedido_creado",
                    titulo: "Pedido creado",
                    mensaje: `Creaste el pedido #${pedido.pedidoId} en ${pedido.comercio}. Pagalo para que el comercio lo empiece a preparar.`,
                    url: `/cliente/pedidos/${pedido.pedidoId}`
                });
            }
        }

        // En efectivo el pedido ya esta en preparacion, asi que se avisa a los tres a la vez,
        // igual que cuando se aprueba un pago online (ver aplicarResultadoPago).
        for (const aviso of avisosEfectivo) {
            await enviarNotificaciones(idUsuario, {
                tipo: "pedido_creado",
                titulo: "Pedido confirmado",
                mensaje: `Creaste el pedido #${aviso.pedidoId} en ${aviso.comercio}. Ya lo están preparando: pagás $${aviso.totalAPagar} en efectivo cuando te lo entreguen.`,
                url: `/cliente/pedidos/${aviso.pedidoId}`
            });

            await enviarNotificaciones(aviso.comercioUsuarioId, {
                tipo: "pedido_creado",
                titulo: "Nuevo pedido",
                mensaje: `Tenés un nuevo pedido #${aviso.pedidoId} para preparar. Se paga en efectivo al recibirlo.`,
                url: `/comercio/pedidos/${aviso.pedidoId}`
            });

            await enviarNotificacionRepartidores({
                titulo: "Nuevo pedido disponible",
                mensaje: `Se creó el pedido #${aviso.pedidoId} y está disponible para repartir. Se cobra en efectivo.`,
                url: "/repartidor/pedidos"
            });
        }

        return res.status(201).json({
            codigo: 201,
            estado: "exito",
            datos: {
                mensaje: enEfectivo
                    ? "Pedido confirmado: se paga en efectivo al recibirlo"
                    : "Pedido confirmado correctamente, listo para pagar",
                pedidos: pedidosCreados
            }
        });

    } catch (error) {
        console.error(error);
        if (connection) await connection.rollback();
        return res.status(500).json({
            codigo: 500,
            estado: "error",
            datos: { mensaje: "Error interno del servidor" }
        });
    } finally {
        if (connection) connection.release();
    }
};

module.exports = {
    agregarAlCarrito,
    actualizarCantidadCarrito,
    eliminarProductoCarrito,
    cotizarEnvio,
    confirmarCarrito,
    listarProductosCarrito
};