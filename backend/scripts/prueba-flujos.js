// Prueba de humo de punta a punta (semana 14).
//
// Recorre los flujos completos de la API contra un servidor levantado y verifica los
// codigos y los datos clave de cada respuesta. Sirve como prueba de regresion antes de
// entregar o de mergear: si algo que andaba se rompe, lo dice.
//
// Uso:
//   1. Importar scripts/aTuPuerta.sql RECIEN (los ids esperados son los de la semilla).
//   2. .env con MP_MODO=mock y MAPS_MODO=mock. EMAIL_MODO en mock (el valor por defecto)
//      o en off: con smtp el codigo de verificacion sale por correo y esta prueba no
//      tiene como leerlo. CANCELACION_MINUTOS sin definir (vale 5): la seccion de
//      cancelacion cuenta con esa ventana.
//   3. npm run dev (en otra terminal).
//   4. node scripts/prueba-flujos.js
//
// Con otra URL: BASE_URL=http://localhost:4100/api node scripts/prueba-flujos.js
//
// OJO: el ultimo bloque agota el limite de intentos de login fallidos a proposito, asi
// que por unos minutos (RATE_LIMIT_VENTANA_MINUTOS) los logins desde esta maquina van a
// dar 429. Reiniciar el servidor lo resetea: los contadores viven en memoria.
//
// No usa dependencias: fetch viene con Node 18+. El bloque del socket usa
// socket.io-client (devDependency); si no esta instalado, se saltea.

const BASE = process.env.BASE_URL || "http://localhost:4000/api";
const RAIZ = BASE.replace(/\/api\/?$/, "");

let pasos = 0;
let fallos = 0;

const seccion = (titulo) => console.log(`\n== ${titulo} ==`);

const verificar = (descripcion, condicion, detalle) => {
    pasos++;

    if (condicion) {
        console.log(`  [OK]    ${descripcion}`);
    } else {
        fallos++;
        console.log(`  [FALLO] ${descripcion}`);
        if (detalle) {
            console.log(`          ${detalle}`);
        }
    }
};

// Hace el request y devuelve { status, json, headers }. token va crudo en Authorization,
// que es la convencion del proyecto; crudo manda el body tal cual, sin JSON.stringify, y
// formulario manda un FormData como multipart/form-data (lo que usan las imagenes).
const llamar = async (metodo, ruta, { token, body, crudo, formulario } = {}) => {
    const opciones = { method: metodo, headers: {} };

    if (token) {
        opciones.headers.Authorization = token;
    }

    // Sin Content-Type a mano: fetch lo arma con el boundary que separa las partes
    if (formulario !== undefined) {
        opciones.body = formulario;
    } else if (crudo !== undefined || body !== undefined) {
        opciones.headers["Content-Type"] = "application/json";
        opciones.body = crudo !== undefined ? crudo : JSON.stringify(body);
    }

    const respuesta = await fetch(ruta.startsWith("http") ? ruta : BASE + ruta, opciones);
    let json = null;

    try {
        json = await respuesta.json();
    } catch (error) {
        json = null;
    }

    return { status: respuesta.status, json, headers: respuesta.headers };
};

// Un multipart/form-data como el que manda el front: los campos como texto y el archivo
// en el campo "imagen". imagen: { datos: Buffer, tipo, nombre }
const formularioCon = (campos = {}, imagen) => {
    const formulario = new FormData();

    for (const [clave, valor] of Object.entries(campos)) {
        formulario.append(clave, String(valor));
    }

    if (imagen) {
        formulario.append("imagen", new Blob([imagen.datos], { type: imagen.tipo }), imagen.nombre);
    }

    return formulario;
};

// true si el servidor ya no sirve ese archivo. Un nombre vacio da false: sin el, pedir
// /imagenes/undefined daria 404 y la verificacion pasaria sin probar nada.
const yaNoSeSirve = async (nombre) => Boolean(nombre) && (await fetch(`${RAIZ}/imagenes/${nombre}`)).status === 404;

// Llama y verifica el codigo HTTP y, opcionalmente, una condicion sobre el JSON
const esperar = async (descripcion, metodo, ruta, opciones, codigoEsperado, condicion) => {
    const respuesta = await llamar(metodo, ruta, opciones);
    let ok = respuesta.status === codigoEsperado;

    if (ok && condicion) {
        try {
            ok = Boolean(condicion(respuesta.json?.datos, respuesta.json));
        } catch (error) {
            ok = false;
        }
    }

    verificar(
        `${metodo} ${ruta} -> ${codigoEsperado} ${descripcion}`,
        ok,
        `obtuvo ${respuesta.status}: ${JSON.stringify(respuesta.json)?.slice(0, 400)}`
    );

    return respuesta;
};

const login = async (ruta, body) => {
    const respuesta = await llamar("POST", ruta, { body });
    verificar(`login ${body.email}`, respuesta.status === 200 && respuesta.json?.datos?.token,
        `obtuvo ${respuesta.status}: ${JSON.stringify(respuesta.json)}`);
    return respuesta.json?.datos?.token;
};

// Lo que hace el comercio con un pedido recien pagado (o confirmado en efectivo) para que una
// repartidora lo pueda tomar (30/11): aceptarlo y empezar a prepararlo. Antes el pedido entraba
// solo a preparacion apenas se pagaba.
const aceptarYPreparar = async (nombre, pedidoId, tokenComercio) => {
    await esperar(`el comercio acepta el pedido (${nombre})`, "PATCH", `/comercios/pedidos/${pedidoId}/aceptar`,
        { token: tokenComercio }, 200);
    await esperar(`y empieza a prepararlo (${nombre})`, "PATCH", `/comercios/pedidos/${pedidoId}/preparar`,
        { token: tokenComercio }, 200);
};

// Registra un cliente por el camino que tenga prendido el backend. Devuelve el codigo de
// verificacion que hay que mandar a /registro/verificar, o null si no hace falta porque
// la cuenta ya quedo creada (EMAIL_MODO=off).
//
// Con EMAIL_MODO=mock el codigo viaja en la respuesta (codigo_mock). Con smtp sale por
// correo y con consola por la terminal del backend: no hay forma de leerlo desde aca,
// asi que la prueba se corta y dice por que.
const registrar = async (descripcion, body) => {
    const respuesta = await llamar("POST", "/registro", { body });
    const datos = respuesta.json?.datos ?? {};

    if (respuesta.status === 202 && datos.verificacion_pendiente && !datos.codigo_mock) {
        throw new Error("el backend está en EMAIL_MODO=smtp o consola (el código no viaja en la respuesta) y esta prueba necesita EMAIL_MODO=mock u off");
    }

    const esperaCodigo = respuesta.status === 202 && /^\d{6}$/.test(datos.codigo_mock);

    verificar(`POST /registro -> ${respuesta.status} ${descripcion}`, respuesta.status === 201 || esperaCodigo,
        `obtuvo ${respuesta.status}: ${JSON.stringify(respuesta.json)?.slice(0, 400)}`);

    return esperaCodigo ? datos.codigo_mock : null;
};

const CONTRASENA = "Test1234!";

const main = async () => {
    console.log(`Probando ${BASE}`);

    // -----------------------------------------------------------------------
    seccion("Semana 1 y 14 - Salud, errores y cabeceras");
    // -----------------------------------------------------------------------
    const salud = await esperar("servidor y base arriba", "GET", `${RAIZ}/health`, {}, 200,
        (datos) => datos.base_de_datos === "ok");

    verificar("helmet: X-Content-Type-Options nosniff", salud.headers.get("x-content-type-options") === "nosniff");
    verificar("helmet: sin X-Powered-By", !salud.headers.get("x-powered-by"));

    await esperar("ruta desconocida", "GET", "/no-existe", {}, 404);
    await esperar("sin token", "GET", "/perfil", {}, 401,
        (datos) => datos.mensaje === "Token no proporcionado");
    await esperar("JSON mal escrito", "POST", "/inicioSesion", { crudo: '{"email":' }, 400,
        (datos) => datos.mensaje.includes("JSON"));
    await esperar("body demasiado grande", "POST", "/inicioSesion",
        { crudo: JSON.stringify({ email: "x".repeat(200 * 1024) }) }, 413);
    await esperar("query con array", "GET", "/productos?buscar[]=martillo", {}, 400);

    // -----------------------------------------------------------------------
    seccion("Logins de la semilla");
    // -----------------------------------------------------------------------
    const juan = await login("/inicioSesion", { email: "juan.perez@test.com", contrasena: CONTRASENA });
    const maria = await login("/inicioSesion", { email: "maria.gomez@test.com", contrasena: CONTRASENA });
    const ferreteria = await login("/inicioSesionComercio", { email: "ferreteria.central@test.com", contrasena: CONTRASENA, cuil: "20304050607" });
    const libreria = await login("/inicioSesionComercio", { email: "libreria.sur@test.com", contrasena: CONTRASENA, cuil: "20405060708" });
    const carlos = await login("/inicioSesionRepartidor", { email: "carlos.repartidor@test.com", contrasena: CONTRASENA });
    const lucia = await login("/inicioSesionRepartidor", { email: "lucia.repartidor@test.com", contrasena: CONTRASENA });
    const admin = await login("/inicioSesionAdministrador", { email: "admin@test.com", contrasena: CONTRASENA });

    await esperar("con prefijo Bearer", "GET", "/perfil", { token: `Bearer ${juan}` }, 200);

    // -----------------------------------------------------------------------
    seccion("Semana 3 - Perfiles");
    // -----------------------------------------------------------------------
    await esperar("perfil de Juan", "GET", "/perfil", { token: juan }, 200,
        (datos) => datos.usuario.perfiles.cliente !== null && datos.usuario.sesion === "cliente");
    await esperar("editar telefono", "PATCH", "/perfil", { token: juan, body: { telefono: "3421111111" } }, 200,
        (datos) => datos.usuario.telefono === "3421111111");
    await esperar("el email no se edita desde el perfil", "PATCH", "/perfil", { token: juan, body: { email: "otro@test.com" } }, 400);
    await esperar("nombre de 101 caracteres", "PATCH", "/perfil", { token: juan, body: { nombre: "x".repeat(101) } }, 400);
    await esperar("cambiar contraseña con la actual mal", "PATCH", "/perfil/contrasena",
        { token: juan, body: { contrasena_actual: "Incorrecta1", contrasena_nueva: "Nueva12345" } }, 401);
    await esperar("cambiar contraseña", "PATCH", "/perfil/contrasena",
        { token: juan, body: { contrasena_actual: CONTRASENA, contrasena_nueva: "Nueva12345" } }, 200);
    await esperar("login con la nueva", "POST", "/inicioSesion",
        { body: { email: "juan.perez@test.com", contrasena: "Nueva12345" } }, 200);
    await esperar("volver a la de la semilla", "PATCH", "/perfil/contrasena",
        { token: juan, body: { contrasena_actual: "Nueva12345", contrasena_nueva: CONTRASENA } }, 200);

    await esperar("perfil del comercio", "GET", "/comercio/perfil", { token: ferreteria }, 200,
        (datos) => datos.comercio.cuit_cuil === "20304050607");
    await esperar("editar horario del comercio", "PATCH", "/comercio/perfil",
        { token: ferreteria, body: { horario_atencion: "Lun a Dom 08:00-22:00" } }, 200,
        (datos) => datos.comercio.horario_atencion === "Lun a Dom 08:00-22:00");
    await esperar("el horario actualizado persiste en la base", "GET", "/comercio/perfil", { token: ferreteria }, 200,
        (datos) => datos.comercio.horario_atencion === "Lun a Dom 08:00-22:00");
    await esperar("perfil del comercio con token de cliente", "GET", "/comercio/perfil", { token: juan }, 403);

    await esperar("perfil de Carlos con pedido en curso", "GET", "/repartidor/perfil", { token: carlos }, 200,
        (datos) => datos.pedido_en_curso === 1);
    await esperar("no cambia el vehiculo con un pedido en camino", "PATCH", "/repartidor/perfil",
        { token: carlos, body: { tipo_vehiculo: "auto" } }, 409);
    await esperar("patente repetida", "PATCH", "/repartidor/perfil",
        { token: lucia, body: { patente: "A123BCD" } }, 409);
    await esperar("editar licencia", "PATCH", "/repartidor/perfil",
        { token: lucia, body: { numero_licencia: "LIC-999" } }, 200,
        (datos) => datos.repartidor.numero_licencia === "LIC-999");

    // -----------------------------------------------------------------------
    seccion("Semana 11 - Notificaciones");
    // -----------------------------------------------------------------------
    await esperar("Juan tiene 1 sin leer", "GET", "/notificaciones", { token: juan }, 200,
        (datos) => datos.no_leidas === 1);
    await esperar("marcar la 1 como leida", "PATCH", "/notificaciones/1/leida", { token: juan }, 200);
    await esperar("ya no le quedan sin leer", "GET", "/notificaciones?no_leidas=true", { token: juan }, 200,
        (datos) => datos.no_leidas === 0 && datos.notificaciones.length === 0);
    await esperar("la de otro usuario da 404", "PATCH", "/notificaciones/3/leida", { token: juan }, 404);
    await esperar("clave publica sin VAPID", "GET", "/notificaciones/clave-publica", {}, 200,
        (datos) => typeof datos.push_habilitado === "boolean");
    await esperar("suscripcion invalida", "POST", "/notificaciones/suscribir",
        { token: juan, body: { endpoint: "http://no-es-https" } }, 400);

    // -----------------------------------------------------------------------
    seccion("Semanas 5 a 10 - Flujo completo del pedido (regresion + semana 7)");
    // -----------------------------------------------------------------------
    await esperar("carrito con token de comercio", "GET", "/carrito/listar", { token: ferreteria }, 403);
    await esperar("agregar cuadernos", "POST", "/carrito/agregar", { token: maria, body: { id_producto: 4, cantidad: 2 } }, 201);
    await esperar("agregar martillo", "POST", "/carrito/agregar", { token: maria, body: { id_producto: 1, cantidad: 1 } }, 201);
    await esperar("subir la cantidad de cuadernos", "PATCH", "/carrito/4", { token: maria, body: { cantidad: 3 } }, 200,
        (datos) => datos.item.cantidad === 3);
    await esperar("cantidad por encima del stock", "PATCH", "/carrito/4", { token: maria, body: { cantidad: 999 } }, 400);
    await esperar("cantidad 0 no vale: sacar es DELETE", "PATCH", "/carrito/4", { token: maria, body: { cantidad: 0 } }, 400);
    await esperar("un producto que no está en el carrito", "PATCH", "/carrito/5", { token: maria, body: { cantidad: 1 } }, 404);
    await esperar("volver a 2 cuadernos", "PATCH", "/carrito/4", { token: maria, body: { cantidad: 2 } }, 200,
        (datos) => datos.item.cantidad === 2);
    await esperar("confirmar: un pedido por comercio", "POST", "/carrito/confirmar", { token: maria }, 201,
        (datos) => datos.pedidos.length === 2 && datos.pedidos[0].pedidoId === 4 && datos.pedidos[1].pedidoId === 5);
    await esperar("nace en pago_espera", "GET", "/pedidos/5", { token: maria }, 200,
        (datos) => datos.pedido.estado === "pago_espera" && datos.pedido.items.length === 1);
    await esperar("stock descontado", "GET", "/productos/4", {}, 200, (datos) => datos.producto.stock === 38);
    await esperar("aviso de pedido creado", "GET", "/notificaciones", { token: maria }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pedido_creado" && n.mensaje.includes("#5")));

    await esperar("el cliente cancela antes de pagar", "PATCH", "/pedidos/4/cancelar", { token: maria }, 200);
    await esperar("el stock vuelve", "GET", "/productos/1", {}, 200, (datos) => datos.producto.stock === 25);
    await esperar("no se cancela dos veces", "PATCH", "/pedidos/4/cancelar", { token: maria }, 409);
    await esperar("un cancelado no se paga", "POST", "/pedidos/4/pagar", { token: maria }, 409);

    await esperar("pagar", "POST", "/pedidos/5/pagar", { token: maria }, 201);
    await esperar("simular aprobado", "POST", "/pagos/simular", { token: maria, body: { pedido_id: 5, resultado: "approved" } }, 200,
        (datos) => datos.resultado === "aprobado");
    await esperar("pago consultado: el pedido espera que el comercio lo acepte", "GET", "/pedidos/5/pago", { token: maria }, 200,
        (datos) => datos.pago.estado === "aprobado" && datos.pedido.estado === "por_aceptar");
    await esperar("aviso de pago aprobado al cliente", "GET", "/notificaciones", { token: maria }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pago_aprobado"));

    // El comercio atiende el pedido en tres pasos (30/11): lo acepta, empieza a prepararlo y lo marca
    // listo. Recien al empezar a prepararlo lo puede ver una repartidora.
    await esperar("la libreria ve lo que tiene que aceptar", "GET", "/comercio/ventas?estado=por_aceptar", { token: libreria }, 200,
        (datos) => datos.ventas.map((v) => v.id).join(",") === "5");
    await esperar("y lo que ya esta preparando: solo el de la semilla", "GET", "/comercio/ventas?estado=en_preparacion", { token: libreria }, 200,
        (datos) => datos.ventas.map((v) => v.id).join(",") === "3");
    await esperar("Lucia entra en servicio", "PATCH", "/repartidor/disponibilidad", { token: lucia, body: { disponible: true } }, 200);
    await esperar("Lucia todavia no ve el pedido 5: el comercio no lo aceptó", "GET", "/pedido/listar", { token: lucia }, 200,
        (datos) => !datos.pedidos.some((p) => p.id === 5) && datos.pedidos.some((p) => p.id === 3));
    await esperar("otro comercio no lo puede aceptar", "PATCH", "/comercios/pedidos/5/aceptar", { token: ferreteria }, 403);
    await esperar("la libreria lo acepta", "PATCH", "/comercios/pedidos/5/aceptar", { token: libreria }, 200,
        (datos) => datos.pedidoId === 5 && datos.estado === "aceptado");
    await esperar("y empieza a prepararlo", "PATCH", "/comercios/pedidos/5/preparar", { token: libreria }, 200,
        (datos) => datos.pedidoId === 5 && datos.estado === "en_preparacion");
    await esperar("la libreria ve lo que tiene que preparar", "GET", "/comercio/ventas?estado=en_preparacion", { token: libreria }, 200,
        (datos) => datos.ventas.map((v) => v.id).sort().join(",") === "3,5");
    await esperar("otro comercio no lo puede subir", "PATCH", "/comercios/pedidos/5/subir", { token: ferreteria }, 403);
    await esperar("la libreria lo marca preparado", "PATCH", "/comercios/pedidos/5/subir", { token: libreria }, 200);
    await esperar("no se marca dos veces", "PATCH", "/comercios/pedidos/5/subir", { token: libreria }, 409);

    await esperar("ve el preparado y el en_preparacion", "GET", "/pedido/listar", { token: lucia }, 200,
        (datos) => datos.pedidos.some((p) => p.id === 5 && p.estado === "preparado") &&
                   datos.pedidos.some((p) => p.id === 3 && p.estado === "en_preparacion"));
    await esperar("toma el pedido preparado", "PATCH", "/pedido/asignar/5", { token: lucia }, 200);
    await esperar("Carlos no disponible no toma", "PATCH", "/pedido/asignar/3", { token: carlos }, 409);

    const detalle = await esperar("el cliente ve el codigo en camino", "GET", "/pedidos/5", { token: maria }, 200,
        (datos) => datos.pedido.estado === "en_camino" && /^\d{8}$/.test(datos.pedido.codigo_entrega));
    const codigo = detalle.json?.datos?.pedido?.codigo_entrega;

    await esperar("aviso con el codigo", "GET", "/notificaciones", { token: maria }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pedido_en_camino" && n.mensaje.includes(codigo)));
    await esperar("ubicacion del repartidor", "POST", "/repartidor/ubicacion",
        { token: lucia, body: { latitud: -31.672, longitud: -60.77 } }, 201);
    const sinRetirar = await esperar("seguimiento del cliente: sin retirar, la ruta pasa por el comercio", "GET", "/pedidos/5/seguimiento", { token: maria }, 200,
        (datos) => datos.pedido.estado === "en_camino" && datos.retirado === false);
    const rutaSinRetirar = sinRetirar.json?.datos?.ruta?.distancia_km;
    await esperar("la del repartidor es la misma, con la parada", "GET", "/pedido/ruta/5", { token: lucia }, 200,
        (datos) => datos.retirado === false && datos.ruta.tramos.length === 2 && datos.ruta.distancia_km === rutaSinRetirar);
    await esperar("retiro sin decir si retiró", "PATCH", "/pedido/retiro/5", { token: lucia, body: {} }, 400);
    await esperar("otro repartidor no marca el retiro", "PATCH", "/pedido/retiro/5", { token: carlos, body: { retirado: true } }, 403);
    await esperar("Lucía retira el pedido del comercio", "PATCH", "/pedido/retiro/5", { token: lucia, body: { retirado: true } }, 200,
        (datos) => datos.pedido.retirado === true && Boolean(datos.pedido.retirado_en));
    await esperar("marcarlo de nuevo no cambia nada", "PATCH", "/pedido/retiro/5", { token: lucia, body: { retirado: true } }, 200);
    await esperar("la ruta del repartidor ya no pasa por el comercio", "GET", "/pedido/ruta/5", { token: lucia }, 200,
        (datos) => datos.retirado === true && datos.ruta.tramos.length === 1 && !datos.ruta.puntos.comercio);
    await esperar("la del cliente tampoco, y es más corta", "GET", "/pedidos/5/seguimiento", { token: maria }, 200,
        (datos) => datos.retirado === true && datos.ruta.distancia_km < rutaSinRetirar);
    await esperar("codigo incorrecto", "PATCH", "/pedido/entrega/5", { token: lucia, body: { codigoPedido: "00000000" } }, 400);
    await esperar("entrega", "PATCH", "/pedido/entrega/5", { token: lucia, body: { codigoPedido: codigo } }, 200);
    await esperar("entregado, el retiro ya no se toca", "PATCH", "/pedido/retiro/5", { token: lucia, body: { retirado: false } }, 409);
    await esperar("las entregas de Lucía: sin pedido en curso y con la 5 entregada", "GET", "/repartidor/entregas", { token: lucia }, 200,
        (datos) => datos.en_curso === null && datos.entregas.some((e) => e.id === 5 && e.estado === "entregado") &&
                   datos.resumen.entregados === 1 && datos.resumen.comisiones > 0);
    await esperar("el pedido en curso de Carlos trae las direcciones y los ítems", "GET", "/repartidor/entregas", { token: carlos }, 200,
        (datos) => datos.en_curso?.id === 1 && datos.en_curso.direccion_entrega.includes("San Martín") &&
                   datos.en_curso.items.length === 2 && typeof datos.en_curso.comision === "number" &&
                   datos.en_curso.retirado_en === null);
    await esperar("estado de entrega inventado", "GET", "/repartidor/entregas?estado=perdido", { token: lucia }, 400);

    // -----------------------------------------------------------------------
    seccion("Semana 12 - Historial y repeticion");
    // -----------------------------------------------------------------------
    await esperar("historial de Maria", "GET", "/pedidos", { token: maria }, 200,
        (datos) => datos.paginacion.total === 4 && datos.pedidos[0].id === 5);
    await esperar("filtro por estado", "GET", "/pedidos?estado=entregado", { token: maria }, 200,
        (datos) => datos.pedidos.length === 1 && datos.pedidos[0].id === 5);
    await esperar("fecha inexistente", "GET", "/pedidos?desde=2026-02-31", { token: maria }, 400);
    await esperar("estado inventado", "GET", "/pedidos?estado=perdido", { token: maria }, 400);
    await esperar("pedido ajeno", "GET", "/pedidos/1", { token: maria }, 403);
    await esperar("Juan ve el codigo de su pedido en camino", "GET", "/pedidos/1", { token: juan }, 200,
        (datos) => datos.pedido.codigo_entrega === "12345678");

    await esperar("repetir el pedido entregado", "POST", "/pedidos/5/repetir", { token: maria }, 201,
        (datos) => datos.agregados.length === 1 && datos.agregados[0].cantidad === 2 && datos.omitidos.length === 0);
    await esperar("repetir el cancelado", "POST", "/pedidos/4/repetir", { token: maria }, 201,
        (datos) => datos.agregados[0].producto_id === 1);
    await esperar("el carrito quedo con los dos comercios", "GET", "/carrito/listar", { token: maria }, 200,
        (datos) => datos.comercios.length === 2);
    await esperar("repetir un pedido ajeno", "POST", "/pedidos/1/repetir", { token: maria }, 403);

    await esperar("historial de ventas de la libreria", "GET", "/comercio/ventas", { token: libreria }, 200,
        (datos) => datos.resumen.pedidos === 2 && datos.resumen.entregados === 1 &&
                   datos.resumen.total_vendido === 4200 && datos.resumen.en_curso === 1);
    await esperar("detalle de una venta", "GET", "/comercio/ventas/5", { token: libreria }, 200,
        (datos) => datos.venta.items.length === 1 && datos.venta.cliente === "María Gómez");
    await esperar("un pedido sin pagar no es una venta", "GET", "/comercio/ventas/2", { token: libreria }, 404);
    await esperar("venta de otro comercio", "GET", "/comercio/ventas/5", { token: ferreteria }, 403);

    // -----------------------------------------------------------------------
    seccion("Semana 13 - Usuarios (CU23)");
    // -----------------------------------------------------------------------
    await esperar("un cliente no entra al panel", "GET", "/admin/usuarios", { token: juan }, 403);
    await esperar("listado de usuarios", "GET", "/admin/usuarios", { token: admin }, 200,
        (datos) => datos.paginacion.total === 7);
    await esperar("filtro por rol", "GET", "/admin/usuarios?rol=repartidor", { token: admin }, 200,
        (datos) => datos.paginacion.total === 2);
    await esperar("busqueda", "GET", "/admin/usuarios?buscar=maria", { token: admin }, 200,
        (datos) => datos.paginacion.total === 1);
    await esperar("filtro activo invalido", "GET", "/admin/usuarios?activo=quizas", { token: admin }, 400);
    await esperar("detalle con conteos", "GET", "/admin/usuarios/2", { token: admin }, 200,
        (datos) => datos.pedidos.como_cliente === 4);

    await esperar("alta de administrador", "POST", "/admin/usuarios",
        { token: admin, body: { nombre: "Otra Admin", email: "otra.admin@test.com", contrasena: "Clave12345", telefono: "3421000008", rol: "administrador" } }, 201,
        (datos) => datos.usuario.perfiles.administrador !== null);
    await esperar("email repetido", "POST", "/admin/usuarios",
        { token: admin, body: { nombre: "X", email: "otra.admin@test.com", contrasena: "Clave12345", telefono: "3421000008", rol: "administrador" } }, 409);
    await esperar("no se dan de alta comercios", "POST", "/admin/usuarios",
        { token: admin, body: { nombre: "X", email: "x@test.com", contrasena: "Clave12345", telefono: "3421000008", rol: "comercio" } }, 400);
    await esperar("contraseña corta", "POST", "/admin/usuarios",
        { token: admin, body: { nombre: "X", email: "x@test.com", contrasena: "corta", telefono: "3421000008", rol: "cliente", direccion_entrega: "Calle 1" } }, 400);
    const otraAdmin = await login("/inicioSesionAdministrador", { email: "otra.admin@test.com", contrasena: "Clave12345" });

    await esperar("editar usuario", "PATCH", "/admin/usuarios/1", { token: admin, body: { nombre: "Juan Pérez" } }, 200);
    await esperar("email de otro usuario", "PATCH", "/admin/usuarios/1", { token: admin, body: { email: "maria.gomez@test.com" } }, 409);

    const datosPedro = { nombre: "Pedro Prueba", email: "pedro@test.com", contrasena: "Clave12345", telefono: "3421000009", direccion_entrega: "Rivadavia 100, Santo Tomé" };
    const credencialesPedro = { email: datosPedro.email, contrasena: datosPedro.contrasena };

    // Verificacion del correo. Con EMAIL_MODO=mock el registro no crea la cuenta: manda un
    // codigo y la crea /registro/verificar. Con EMAIL_MODO=off la crea directo y este
    // bloque se saltea. Por los dos caminos Pedro termina siendo el usuario 9.
    const codigoPedro = await registrar("registro de Pedro", datosPedro);

    if (codigoPedro === null) {
        console.log("  [--]    EMAIL_MODO=off: el registro creó la cuenta directo, se saltea la verificación del correo");
    } else {
        const codigoIncorrecto = String((Number(codigoPedro) + 1) % 1000000).padStart(6, "0");

        await esperar("sin verificar el correo todavia no entra", "POST", "/inicioSesion", { body: credencialesPedro }, 403,
            (datos) => datos.verificacion_pendiente === true);
        await esperar("codigo incorrecto", "POST", "/registro/verificar",
            { body: { ...credencialesPedro, codigo: codigoIncorrecto } }, 400,
            (datos) => datos.intentos_restantes === 4);
        await esperar("pedir otro codigo antes de tiempo", "POST", "/registro/reenviar", { body: credencialesPedro }, 429,
            (datos) => datos.segundos_restantes > 0);
        await esperar("el codigo correcto crea la cuenta", "POST", "/registro/verificar",
            { body: { ...credencialesPedro, codigo: codigoPedro } }, 201);
        await esperar("el mismo codigo no sirve dos veces", "POST", "/registro/verificar",
            { body: { ...credencialesPedro, codigo: codigoPedro } }, 401);
    }

    let pedro = await login("/inicioSesion", credencialesPedro);
    await esperar("Pedro arma un pedido", "POST", "/carrito/agregar", { token: pedro, body: { id_producto: 3, cantidad: 2 } }, 201);
    await esperar("y lo confirma sin pagar", "POST", "/carrito/confirmar", { token: pedro }, 201,
        (datos) => datos.pedidos[0].pedidoId === 6);

    await esperar("suspender a Pedro", "PATCH", "/admin/usuarios/9/estado", { token: admin, body: { activo: false } }, 200);
    await esperar("su token deja de servir al instante", "GET", "/perfil", { token: pedro }, 403,
        (datos) => datos.mensaje.includes("suspendida"));
    await esperar("y no puede entrar", "POST", "/inicioSesion", { body: { email: "pedro@test.com", contrasena: "Clave12345" } }, 403);
    await esperar("reactivar a Pedro", "PATCH", "/admin/usuarios/9/estado", { token: admin, body: { activo: true } }, 200);
    pedro = await login("/inicioSesion", { email: "pedro@test.com", contrasena: "Clave12345" });

    await esperar("eliminación definitiva de Pedro", "DELETE", "/admin/usuarios/9", { token: admin }, 200,
        (datos) => datos.pedidos_cancelados.length === 1 && datos.pedidos_cancelados[0] === 6 &&
                   datos.pedidos_eliminados === 1);
    await esperar("y el stock vuelve", "GET", "/productos/3", {}, 200, (datos) => datos.producto.stock === 60);
    await esperar("el token de la cuenta eliminada deja de servir", "GET", "/perfil", { token: pedro }, 401);
    const codigoPedroDeNuevo = await registrar("Pedro puede registrarse otra vez con los mismos datos", datosPedro);

    if (codigoPedroDeNuevo !== null) {
        await esperar("y verificar su correo de nuevo", "POST", "/registro/verificar",
            { body: { ...credencialesPedro, codigo: codigoPedroDeNuevo } }, 201);
    }

    await login("/inicioSesion", credencialesPedro);
    await esperar("Carlos tiene un pedido en camino", "PATCH", "/admin/usuarios/5/estado", { token: admin, body: { activo: false } }, 409);
    await esperar("un admin no se suspende a si mismo", "PATCH", "/admin/usuarios/7/estado", { token: admin, body: { activo: false } }, 409);
    await esperar("activo como string", "PATCH", "/admin/usuarios/5/estado", { token: admin, body: { activo: "false" } }, 400);

    // -----------------------------------------------------------------------
    seccion("Semana 13 - Supervision de pedidos (CU24)");
    // -----------------------------------------------------------------------
    await esperar("pedidos activos", "GET", "/admin/pedidos?activos=true", { token: admin }, 200,
        (datos) => datos.pedidos.map((p) => p.id).sort().join(",") === "1,2,3" &&
                   datos.resumen_por_estado.total === 5 && datos.resumen_por_estado.cancelado === 1);
    await esperar("detalle con la auditoria completa", "GET", "/admin/pedidos/5", { token: admin }, 200,
        (datos) => datos.pedido.auditoria.length === 8 && datos.pedido.pago.estado === "aprobado" &&
                   datos.pedido.auditoria.some((a) => a.detalle === "por_aceptar -> aceptado") &&
                   datos.pedido.auditoria.some((a) => a.detalle === "aceptado -> en_preparacion") &&
                   datos.pedido.auditoria.some((a) => a.detalle === "en_preparacion -> preparado") &&
                   datos.pedido.auditoria.some((a) => a.detalle === "retirado del comercio"));
    await esperar("cancelar un pedido en camino", "PATCH", "/admin/pedidos/1/cancelar",
        { token: admin, body: { motivo: "Prueba de cancelación" } }, 200,
        (datos) => datos.repartidor_liberado === true && datos.reembolso_manual === true);
    await esperar("Carlos queda disponible", "GET", "/repartidor/disponibilidad", { token: carlos }, 200,
        (datos) => datos.disponible === true);
    await esperar("Juan se entera", "GET", "/notificaciones", { token: juan }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pedido_cancelado"));
    await esperar("un cancelado no se cancela", "PATCH", "/admin/pedidos/1/cancelar",
        { token: admin, body: { motivo: "otra vez" } }, 409);
    await esperar("sin motivo", "PATCH", "/admin/pedidos/2/cancelar", { token: admin, body: {} }, 400);

    await esperar("suspender la ferreteria", "PATCH", "/admin/comercios/1/estado", { token: admin, body: { activo: false } }, 200);
    await esperar("sale del catalogo", "GET", "/comercios", {}, 200, (datos) => datos.paginacion.total === 1);
    await esperar("y no puede gestionar", "GET", "/comercio/perfil", { token: ferreteria }, 403);
    await esperar("reactivarla", "PATCH", "/admin/comercios/1/estado", { token: admin, body: { activo: true } }, 200);
    await esperar("la libreria tiene un pedido por preparar", "PATCH", "/admin/comercios/2/estado", { token: admin, body: { activo: false } }, 409);

    // -----------------------------------------------------------------------
    seccion("Semana 13 - Reclamos (CU25)");
    // -----------------------------------------------------------------------
    const reclamo = await esperar("Maria reclama", "POST", "/reclamos",
        { token: maria, body: { pedido_id: 5, descripcion: "El cuaderno llegó con la tapa doblada." } }, 201);
    const reclamoId = reclamo.json?.datos?.reclamo?.id;

    await esperar("no dos abiertos por el mismo pedido", "POST", "/reclamos",
        { token: maria, body: { pedido_id: 5, descripcion: "Otra vez lo mismo, la tapa doblada." } }, 409);
    await esperar("sobre un pedido ajeno", "POST", "/reclamos",
        { token: maria, body: { pedido_id: 1, descripcion: "Un pedido que no es mío." } }, 403);
    await esperar("descripcion corta", "POST", "/reclamos", { token: juan, body: { descripcion: "corto" } }, 400);
    await esperar("los admin no reclaman", "POST", "/reclamos", { token: admin, body: { descripcion: "Un reclamo de admin." } }, 403);

    await esperar("cola de reclamos", "GET", "/admin/reclamos", { token: admin }, 200,
        (datos) => datos.paginacion.total === 2 && datos.resumen_por_estado.pendiente === 2);
    await esperar("sin asignar no se resuelve", "PATCH", `/admin/reclamos/${reclamoId}/resolver`,
        { token: admin, body: { estado: "resuelto", resolucion: "Listo, reenviado." } }, 409);
    await esperar("asignarselo", "PATCH", `/admin/reclamos/${reclamoId}/asignar`, { token: admin }, 200);
    await esperar("otro admin no lo resuelve", "PATCH", `/admin/reclamos/${reclamoId}/resolver`,
        { token: otraAdmin, body: { estado: "resuelto", resolucion: "Intento ajeno." } }, 403);
    await esperar("resolverlo", "PATCH", `/admin/reclamos/${reclamoId}/resolver`,
        { token: admin, body: { estado: "resuelto", resolucion: "Te reenviamos un cuaderno nuevo." } }, 200);
    await esperar("Maria ve la resolucion", "GET", `/reclamos/${reclamoId}`, { token: maria }, 200,
        (datos) => datos.reclamo.estado === "resuelto" && datos.reclamo.resolucion.includes("cuaderno"));
    await esperar("Juan no ve el reclamo de Maria", "GET", `/reclamos/${reclamoId}`, { token: juan }, 404);
    await esperar("uno cerrado no se reasigna", "PATCH", `/admin/reclamos/${reclamoId}/asignar`, { token: admin }, 409);
    await esperar("asignar el de la semilla a la otra admin", "PATCH", "/admin/reclamos/1/asignar",
        { token: admin, body: { administrador_id: 2 } }, 200);

    // -----------------------------------------------------------------------
    seccion("Semana 13 - Trazabilidad");
    // -----------------------------------------------------------------------
    await esperar("cambio de precio", "PATCH", "/productos/1/precio", { token: ferreteria, body: { precio: 4600 } }, 200);
    await esperar("catálogo de gestión del comercio, con sus categorías", "GET", "/comercio/productos", { token: ferreteria }, 200,
        (datos) => datos.productos.length === 3 && datos.productos.every((p) => p.comercio_id === 1) &&
                   datos.categorias.includes("Herramientas") && typeof datos.productos[0].precio === "number");
    await esperar("filtro activo inválido", "GET", "/comercio/productos?activo=quizas", { token: ferreteria }, 400);
    await esperar("un cliente no ve el catálogo de gestión", "GET", "/comercio/productos", { token: juan }, 403);
    await esperar("auditoria de productos del comercio", "GET", "/admin/auditoria/productos?comercioId=1", { token: admin }, 200,
        (datos) => datos.auditoria.length >= 1 && datos.auditoria[0].accion === "UPDATE" && datos.auditoria[0].usuario === "Ferretería Central");
    await esperar("auditoria del pedido 5", "GET", "/admin/auditoria/pedidos?pedidoId=5", { token: admin }, 200,
        (datos) => datos.paginacion.total === 8);
    await esperar("accion invalida", "GET", "/admin/auditoria/pedidos?accion=BORRAR", { token: admin }, 400);

    // -----------------------------------------------------------------------
    seccion("Semana 11 - Notificaciones generales por rol");
    // -----------------------------------------------------------------------
    await esperar("Lucia ve las generales de repartidores", "GET", "/notificaciones", { token: lucia }, 200,
        (datos) => datos.notificaciones.filter((n) => n.general).length >= 2 && datos.no_leidas >= 2);
    await esperar("marcar todas", "PATCH", "/notificaciones/leidas", { token: lucia }, 200,
        (datos) => datos.marcadas >= 2);
    await esperar("sin pendientes", "GET", "/notificaciones", { token: lucia }, 200, (datos) => datos.no_leidas === 0);
    await esperar("los admin reciben los reclamos nuevos", "GET", "/notificaciones", { token: admin }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "reclamo_nuevo" && n.general));

    // -----------------------------------------------------------------------
    seccion("Semana 14 - Sesiones");
    // -----------------------------------------------------------------------
    await esperar("Lucia cierra sesion", "POST", "/cerrarSesionRepartidor", { token: lucia }, 200);
    await esperar("su token viejo ya no sirve", "GET", "/pedido/listar", { token: lucia }, 401,
        (datos) => datos.mensaje.includes("sesión"));

    // -----------------------------------------------------------------------
    seccion("Semana 10 y 14 - Socket.IO");
    // -----------------------------------------------------------------------
    let io = null;
    try {
        io = require("socket.io-client").io;
    } catch (error) {
        console.log("  (socket.io-client no está instalado: se saltea)");
    }

    if (io) {
        const conectar = (token) => new Promise((resolver) => {
            const socket = io(RAIZ, { auth: { token }, transports: ["websocket"], reconnection: false, timeout: 5000 });
            socket.on("connect", () => resolver({ socket }));
            socket.on("connect_error", (error) => { socket.close(); resolver({ error }); });
        });

        const conMaria = await conectar(maria);
        verificar("socket: Maria conecta", Boolean(conMaria.socket), conMaria.error?.message);

        if (conMaria.socket) {
            const ack = await new Promise((resolver) => conMaria.socket.emit("seguir_pedido", { pedidoId: 5 }, resolver));
            verificar("socket: sigue su pedido", ack?.codigo === 200 && ack?.datos?.estado === "entregado", JSON.stringify(ack));
            conMaria.socket.close();
        }

        const conPedro = await conectar(pedro);
        verificar("socket: una cuenta eliminada no conecta", conPedro.error?.data?.codigo === 401,
            conPedro.error?.message || "conectó");

        const conBasura = await conectar("no-es-un-token");
        verificar("socket: token invalido", conBasura.error?.data?.codigo === 401, conBasura.error?.message || "conectó");
    }

    // -----------------------------------------------------------------------
    seccion("Semanas 6, 7 y 13 - Caminos del pago");
    // -----------------------------------------------------------------------
    // Va al final para no correr los ids ni los conteos de las secciones de arriba. El
    // carrito de Maria todavia tiene lo que cargo "repetir pedido".
    await esperar("Maria confirma lo que repitio", "POST", "/carrito/confirmar", { token: maria }, 201,
        (datos) => datos.pedidos.length === 2 && datos.pedidos[0].pedidoId === 7 && datos.pedidos[1].pedidoId === 8);

    await esperar("empieza a pagar el 7", "POST", "/pedidos/7/pagar", { token: maria }, 201);
    await esperar("y lo cancela antes de que se acredite", "PATCH", "/pedidos/7/cancelar", { token: maria }, 200);
    await esperar("el pago llega aprobado igual", "POST", "/pagos/simular", { token: maria, body: { pedido_id: 7, resultado: "approved" } }, 200,
        (datos) => datos.resultado === "pedido_no_pagable");
    await esperar("el pedido sigue cancelado y el pago queda registrado", "GET", "/pedidos/7", { token: maria }, 200,
        (datos) => datos.pedido.estado === "cancelado" && datos.pedido.pago.estado === "aprobado" &&
                   datos.pedido.pago.motivo_rechazo.includes("devolución"));
    await esperar("los admin se enteran de la devolucion", "GET", "/notificaciones", { token: admin }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pago_a_devolver"));

    await esperar("paga el 8", "POST", "/pedidos/8/pagar", { token: maria }, 201);
    await esperar("rechazado", "POST", "/pagos/simular", { token: maria, body: { pedido_id: 8, resultado: "rejected" } }, 200,
        (datos) => datos.resultado === "rechazado");
    await esperar("cancelado por el rechazo", "GET", "/pedidos/8", { token: maria }, 200,
        (datos) => datos.pedido.estado === "cancelado");
    await esperar("el stock vuelve", "GET", "/productos/4", {}, 200, (datos) => datos.producto.stock === 38);
    await esperar("aviso de pago rechazado", "GET", "/notificaciones", { token: maria }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pago_rechazado"));

    // Vuelta del navegador desde MercadoPago: con FRONT_URL redirige al pedido en el front,
    // sin FRONT_URL contesta el JSON de siempre. Se acepta cualquiera de los dos.
    const retorno = await fetch(`${BASE}/pagos/retorno?external_reference=8&status=rejected`, { redirect: "manual" });
    const destinoRetorno = retorno.headers.get("location") || "";
    verificar("vuelta de MercadoPago: JSON, o redirección al pedido en el front",
        retorno.status === 200 || (retorno.status === 302 && destinoRetorno.endsWith("/pedidos/8?pago=rejected")),
        `obtuvo ${retorno.status} ${destinoRetorno}`);

    // -----------------------------------------------------------------------
    seccion("Imágenes: logo y fotos");
    // -----------------------------------------------------------------------
    // Va antes del limite de intentos: registrar dos veces el mismo comercio es un
    // intento fallido para limitadorAutenticacion. Sofia es una cuenta nueva, asi que no
    // cambia nada de lo de arriba, y al final se elimina con sus archivos.
    //
    // El backend reconoce el tipo por los primeros bytes, no por el nombre ni por el
    // Content-Type: por eso alcanza con la firma del JPEG, y el texto con extension .png
    // se rechaza.
    const PNG = {
        datos: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64"),
        tipo: "image/png",
        nombre: "logo.png"
    };
    const JPEG = { datos: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60)]), tipo: "image/jpeg", nombre: "foto.jpg" };
    const TEXTO = { datos: Buffer.from("no soy una imagen: soy un texto con otra extension"), tipo: "image/png", nombre: "trucho.png" };
    const GRANDE = { datos: Buffer.concat([PNG.datos.subarray(0, 8), Buffer.alloc(3 * 1024 * 1024)]), tipo: "image/png", nombre: "grande.png" };

    const datosSofia = { nombre: "Sofía Imágenes", email: "sofia.imagenes@test.com", contrasena: "Clave12345", telefono: "3421000011", direccion_entrega: "Mitre 200, Santo Tomé" };
    const credencialesSofia = { email: datosSofia.email, contrasena: datosSofia.contrasena };
    const codigoSofia = await registrar("registro de Sofía", datosSofia);

    if (codigoSofia !== null) {
        await esperar("Sofía verifica su correo", "POST", "/registro/verificar",
            { body: { ...credencialesSofia, codigo: codigoSofia } }, 201);
    }

    const vivero = {
        ...credencialesSofia,
        nombre: "Vivero Las Flores",
        telefono: "3421000011",
        cuit_cuil: "20123456786",
        categoria: "Vivero",
        direccion: "San Martín 1500, Santo Tomé",
        horario_atencion: "Lun a Sáb 09:00-19:00"
    };
    await esperar("registrar el comercio con su logo (multipart)", "POST", "/registroComercio",
        { formulario: formularioCon(vivero, PNG) }, 201);
    await esperar("registrarlo otra vez no deja el logo suelto", "POST", "/registroComercio",
        { formulario: formularioCon(vivero, PNG) }, 400,
        (datos) => datos.mensaje === "El comercio ya está registrado");

    const sofia = await login("/inicioSesionComercio", { ...credencialesSofia, cuil: vivero.cuit_cuil });
    const perfilVivero = await esperar("el perfil trae el logo", "GET", "/comercio/perfil", { token: sofia }, 200,
        (datos) => /^comercio-[0-9a-f-]{36}\.png$/.test(datos.comercio.logo));
    const viveroId = perfilVivero.json?.datos?.comercio?.id;
    const sofiaUsuarioId = perfilVivero.json?.datos?.comercio?.usuario_id;
    let logo = perfilVivero.json?.datos?.comercio?.logo;

    const imagenLogo = await fetch(`${RAIZ}/imagenes/${logo}`);
    verificar("GET /imagenes/<logo> -> 200 image/png",
        Boolean(logo) && imagenLogo.status === 200 && imagenLogo.headers.get("content-type") === "image/png",
        `obtuvo ${imagenLogo.status} ${imagenLogo.headers.get("content-type")}`);
    verificar("se puede mostrar desde el front, que es otro origen (CORP cross-origin)",
        imagenLogo.headers.get("cross-origin-resource-policy") === "cross-origin",
        `cross-origin-resource-policy: ${imagenLogo.headers.get("cross-origin-resource-policy")}`);
    verificar("el navegador la guarda sin vencimiento (immutable)",
        (imagenLogo.headers.get("cache-control") || "").includes("immutable"),
        `cache-control: ${imagenLogo.headers.get("cache-control")}`);

    await esperar("el detalle público trae el logo", "GET", `/comercios/${viveroId}`, {}, 200,
        (datos) => Boolean(logo) && datos.comercio.logo === logo);
    await esperar("el listado trae el logo", "GET", "/comercios", {}, 200,
        (datos) => Boolean(logo) && datos.comercios.find((comercio) => comercio.id === viveroId)?.logo === logo);

    await esperar("subir el logo sin archivo", "PUT", "/comercio/logo", { token: sofia, body: {} }, 400,
        (datos) => datos.mensaje.includes("campo imagen"));
    await esperar("un texto con extensión .png no pasa por imagen", "PUT", "/comercio/logo",
        { token: sofia, formulario: formularioCon({}, TEXTO) }, 400,
        (datos) => datos.mensaje.includes("JPG, PNG o WebP"));
    await esperar("una imagen de más de 2 MB", "PUT", "/comercio/logo",
        { token: sofia, formulario: formularioCon({}, GRANDE) }, 413,
        (datos) => datos.mensaje.includes("2 MB"));
    await esperar("un cliente no sube logos", "PUT", "/comercio/logo",
        { token: juan, formulario: formularioCon({}, PNG) }, 403);

    const conLogoNuevo = await esperar("cambiar el logo por un JPEG", "PUT", "/comercio/logo",
        { token: sofia, formulario: formularioCon({}, JPEG) }, 200,
        (datos) => /^comercio-[0-9a-f-]{36}\.jpg$/.test(datos.comercio.logo) && datos.comercio.logo !== logo);
    verificar("el logo viejo ya no se sirve", await yaNoSeSirve(logo));
    logo = conLogoNuevo.json?.datos?.comercio?.logo;

    await esperar("quitar el logo", "DELETE", "/comercio/logo", { token: sofia }, 200,
        (datos) => datos.comercio.logo === null);
    verificar("y su archivo se borra", await yaNoSeSirve(logo));

    // El 404 de una imagen que no esta tambien tiene que permitir otro origen: con el
    // same-origin de helmet el navegador la bloquea (ERR_BLOCKED_BY_RESPONSE) en vez de
    // avisar un 404, y en la consola parece un problema de configuracion
    const imagenQueNoEsta = await fetch(`${RAIZ}/imagenes/${logo}`);
    verificar("una imagen que no está da 404, también con CORP cross-origin",
        Boolean(logo) && imagenQueNoEsta.status === 404 &&
        imagenQueNoEsta.headers.get("cross-origin-resource-policy") === "cross-origin",
        `obtuvo ${imagenQueNoEsta.status}, cross-origin-resource-policy: ${imagenQueNoEsta.headers.get("cross-origin-resource-policy")}`);
    await esperar("quitar un logo que no hay", "DELETE", "/comercio/logo", { token: sofia }, 400);

    const maceta = await esperar("producto con foto (multipart: precio y stock llegan como texto)", "POST", "/productos",
        {
            token: sofia,
            formulario: formularioCon({ nombre: "Maceta de barro", descripcion: "Maceta N° 14", categoria: "Macetas", precio: "1500", stock: "7" }, PNG)
        }, 201,
        (datos) => /^producto-[0-9a-f-]{36}\.png$/.test(datos.producto.imagen) &&
                   Number(datos.producto.precio) === 1500 && datos.producto.stock === 7);
    const macetaId = maceta.json?.datos?.producto?.id;
    let foto = maceta.json?.datos?.producto?.imagen;

    await esperar("producto sin foto, por JSON como siempre", "POST", "/productos",
        { token: sofia, body: { nombre: "Tierra fértil 5 kg", categoria: "Tierra", precio: 2300, stock: 12 } }, 201,
        (datos) => datos.producto.imagen === null);
    await esperar("los productos del comercio traen la foto", "GET", `/comercios/${viveroId}/productos`, {}, 200,
        (datos) => Boolean(foto) && datos.productos.find((producto) => producto.id === macetaId)?.imagen === foto);
    await esperar("la búsqueda trae la foto", "GET", "/productos?buscar=Maceta", {}, 200,
        (datos) => Boolean(foto) && datos.productos.find((producto) => producto.id === macetaId)?.imagen === foto);

    await esperar("la foto de un producto ajeno", "PUT", `/productos/${macetaId}/imagen`,
        { token: ferreteria, formulario: formularioCon({}, JPEG) }, 403);
    await esperar("un cliente no cambia fotos", "PUT", `/productos/${macetaId}/imagen`,
        { token: maria, formulario: formularioCon({}, JPEG) }, 403);
    await esperar("la foto de un producto que no existe", "PUT", "/productos/999999/imagen",
        { token: sofia, formulario: formularioCon({}, JPEG) }, 404,
        (datos) => datos.mensaje === "Producto no encontrado");

    const conFotoNueva = await esperar("cambiar la foto", "PUT", `/productos/${macetaId}/imagen`,
        { token: sofia, formulario: formularioCon({}, JPEG) }, 200,
        (datos) => /^producto-[0-9a-f-]{36}\.jpg$/.test(datos.producto.imagen));
    verificar("la foto vieja ya no se sirve", await yaNoSeSirve(foto));
    foto = conFotoNueva.json?.datos?.producto?.imagen;
    await esperar("el cambio de foto queda auditado", "GET", `/productos/${macetaId}/auditoria`, { token: sofia }, 200,
        (datos) => datos.auditoria.map((registro) => registro.accion).join(",") === "UPDATE,INSERT");

    await esperar("María agrega la maceta", "POST", "/carrito/agregar", { token: maria, body: { id_producto: macetaId, cantidad: 1 } }, 201);
    await esperar("el carrito trae la foto", "GET", "/carrito/listar", { token: maria }, 200,
        (datos) => Boolean(foto) && datos.comercios.flatMap((grupo) => grupo.items).find((item) => item.producto_id === macetaId)?.imagen === foto);
    await esperar("y la saca", "DELETE", `/carrito/${macetaId}`, { token: maria }, 200);
    await esperar("el detalle del pedido trae la imagen de cada item", "GET", "/pedidos/5", { token: maria }, 200,
        (datos) => datos.pedido.items.length > 0 && datos.pedido.items.every((item) => "imagen" in item));

    await esperar("quitar la foto", "DELETE", `/productos/${macetaId}/imagen`, { token: sofia }, 200,
        (datos) => datos.producto.imagen === null);
    verificar("y su archivo se borra", await yaNoSeSirve(foto));
    await esperar("quitar una foto que no hay", "DELETE", `/productos/${macetaId}/imagen`, { token: sofia }, 400);

    // Eliminar la cuenta se lleva sus archivos: si no, el logo de un comercio que ya no
    // existe se seguiria sirviendo en /imagenes
    const ultimoLogo = await esperar("vuelve a subir el logo", "PUT", "/comercio/logo",
        { token: sofia, formulario: formularioCon({}, PNG) }, 200);
    const ultimaFoto = await esperar("y la foto", "PUT", `/productos/${macetaId}/imagen`,
        { token: sofia, formulario: formularioCon({}, PNG) }, 200);
    await esperar("el admin elimina la cuenta de Sofía", "DELETE", `/admin/usuarios/${sofiaUsuarioId}`, { token: admin }, 200);
    verificar("con la cuenta se borran su logo y sus fotos",
        await yaNoSeSirve(ultimoLogo.json?.datos?.comercio?.logo) && await yaNoSeSirve(ultimaFoto.json?.datos?.producto?.imagen));

    // -----------------------------------------------------------------------
    seccion("Recuperar la contraseña");
    // -----------------------------------------------------------------------
    // El codigo NUNCA viaja en la respuesta (sale por la terminal del backend o por correo),
    // asi que desde aca no se puede completar el cambio: se prueba todo lo que si se ve
    // desde afuera. El camino completo se prueba leyendo el codigo de la terminal (ver
    // "Recuperar la contraseña" en backend/readme.md). Usa su propio limitador, asi que
    // estos fallos no gastan intentos de login.
    //
    // Con EMAIL_MODO=off (codigoPedro === null) no hay forma de mandar el codigo y los dos
    // endpoints contestan 503.
    const emailMaria = "maria.gomez@test.com";

    if (codigoPedro === null) {
        await esperar("pedir el codigo sin verificacion de correo (EMAIL_MODO=off)", "POST", "/recuperarContrasena",
            { body: { email: emailMaria } }, 503);
        await esperar("y confirmar tampoco", "POST", "/recuperarContrasena/confirmar",
            { body: { email: emailMaria, codigo: "123456", contrasena_nueva: "Clave12345" } }, 503);
    } else {
        const conCuenta = await esperar("pedir el codigo de una cuenta que existe", "POST", "/recuperarContrasena",
            { body: { email: emailMaria } }, 202,
            (datos) => datos.modo_prueba === true && datos.minutos_vigencia > 0 && datos.segundos_reenvio > 0);
        const sinCuenta = await esperar("pedir el de un correo sin cuenta", "POST", "/recuperarContrasena",
            { body: { email: "nadie@test.com" } }, 202);

        // Lo unico que cambia es el correo que se repite: no sirve para averiguar que
        // correos tienen cuenta
        const sinEmail = (respuesta) => JSON.stringify({ ...respuesta.json?.datos, email: undefined });
        verificar("las dos respuestas son iguales salvo el correo (no delata quien tiene cuenta)",
            sinEmail(conCuenta) === sinEmail(sinCuenta),
            `${sinEmail(conCuenta)} contra ${sinEmail(sinCuenta)}`);
        verificar("el codigo no viaja en ninguna de las dos",
            [conCuenta, sinCuenta].every((respuesta) => !/\d{6}/.test(JSON.stringify(respuesta.json)) && !("codigo_mock" in (respuesta.json?.datos ?? {}))));

        await esperar("pedir otro enseguida (en la espera) contesta lo mismo", "POST", "/recuperarContrasena",
            { body: { email: emailMaria } }, 202,
            (datos) => datos.modo_prueba === true && datos.segundos_reenvio > 0);
        await esperar("un correo mal escrito", "POST", "/recuperarContrasena", { body: { email: "no-es-un-correo" } }, 400);
        await esperar("sin correo", "POST", "/recuperarContrasena", { body: {} }, 400);

        await esperar("un codigo incorrecto", "POST", "/recuperarContrasena/confirmar",
            { body: { email: emailMaria, codigo: "000000", contrasena_nueva: "Clave12345" } }, 400,
            (datos) => datos.intentos_restantes === 4);
        await esperar("un codigo para un correo sin cuenta contesta el generico", "POST", "/recuperarContrasena/confirmar",
            { body: { email: "nadie@test.com", codigo: "000000", contrasena_nueva: "Clave12345" } }, 400,
            (datos) => datos.intentos_restantes === undefined && datos.mensaje.includes("no es correcto o venció"));
        await esperar("un codigo con formato invalido", "POST", "/recuperarContrasena/confirmar",
            { body: { email: emailMaria, codigo: "12ab56", contrasena_nueva: "Clave12345" } }, 400);
        await esperar("una contraseña nueva muy corta", "POST", "/recuperarContrasena/confirmar",
            { body: { email: emailMaria, codigo: "000000", contrasena_nueva: "corta" } }, 400);
        await esperar("faltan campos", "POST", "/recuperarContrasena/confirmar", { body: { email: emailMaria } }, 400);

        // Ninguno de los intentos de arriba toco la contraseña
        await login("/inicioSesion", { email: emailMaria, contrasena: CONTRASENA });
    }

    // -----------------------------------------------------------------------
    seccion("Medios de pago y envío");
    // -----------------------------------------------------------------------
    // Va al final para no correr los ids ni los conteos de las secciones de arriba. El
    // carrito de Maria esta vacio: lo de "repetir pedido" se confirmo mas arriba y la maceta
    // de las imagenes se saco.
    //
    // pedidos.total sigue siendo solo los productos (lo usan las ventas del comercio y las
    // estadisticas). Lo que paga el cliente es total + costo_envio, y la API lo devuelve ya
    // sumado como total_a_pagar. Los DECIMAL viajan como numeros: se comparan al centavo.
    const mismoMonto = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005;

    await esperar("cotizar con el carrito vacio", "POST", "/carrito/envio", { token: maria, body: {} }, 400);
    await esperar("Maria agrega un cuaderno", "POST", "/carrito/agregar", { token: maria, body: { id_producto: 4, cantidad: 1 } }, 201);
    const cotizacion = await esperar("cotizar el envio del carrito", "POST", "/carrito/envio", { token: maria, body: {} }, 200,
        (datos) => datos.envios.length === 1 && datos.envios[0].costo_envio > 0 &&
                   mismoMonto(datos.total_envio, datos.envios[0].costo_envio));
    const envioCotizado = cotizacion.json?.datos?.envios?.[0]?.costo_envio;
    await esperar("una direccion vacia no se cotiza", "POST", "/carrito/envio", { token: maria, body: { direccion_entrega: "" } }, 400);

    const confirmadoConEnvio = await esperar("confirmar: el pedido guarda el envio que se cotizo", "POST", "/carrito/confirmar",
        { token: maria, body: {} }, 201,
        (datos) => datos.pedidos.length === 1 && mismoMonto(datos.pedidos[0].costo_envio, envioCotizado) &&
                   mismoMonto(datos.pedidos[0].total_a_pagar, datos.pedidos[0].total + datos.pedidos[0].costo_envio));
    const pedidoConEnvio = confirmadoConEnvio.json?.datos?.pedidos?.[0];
    await esperar("el detalle suma el envio", "GET", `/pedidos/${pedidoConEnvio?.pedidoId}`, { token: maria }, 200,
        (datos) => mismoMonto(datos.pedido.costo_envio, envioCotizado) &&
                   mismoMonto(datos.pedido.total_a_pagar, pedidoConEnvio.total_a_pagar) &&
                   mismoMonto(datos.pedido.total, pedidoConEnvio.total));

    await esperar("el pago es por productos mas envio", "POST", `/pedidos/${pedidoConEnvio?.pedidoId}/pagar`, { token: maria }, 201,
        (datos) => mismoMonto(datos.pago.monto, pedidoConEnvio.total_a_pagar));
    await esperar("pagar solo los productos no alcanza: el pedido se cancela", "POST", "/pagos/simular",
        { token: maria, body: { pedido_id: pedidoConEnvio?.pedidoId, resultado: "approved", monto: pedidoConEnvio?.total } }, 200,
        (datos) => datos.resultado === "monto_invalido");
    await esperar("y el stock vuelve", "GET", "/productos/4", {}, 200, (datos) => datos.producto.stock === 38);

    await esperar("un pedido de antes del envio no paga envio", "GET", "/pedidos/2", { token: maria }, 200,
        (datos) => datos.pedido.costo_envio === 0 && datos.pedido.total_a_pagar === datos.pedido.total);
    await esperar("y se paga igual que siempre", "POST", "/pedidos/2/pagar", { token: maria }, 201,
        (datos) => datos.pago.monto === 5300);

    // --- Medios de pago: sin elegir uno queda en mercadopago, como hasta ahora ---
    await esperar("sin medio de pago el pedido queda en mercadopago", "GET", `/pedidos/${pedidoConEnvio?.pedidoId}`, { token: maria }, 200,
        (datos) => datos.pedido.metodo_pago === "mercadopago");
    await esperar("la semilla: el pedido 2 se iba a pagar con tarjeta", "GET", "/pedidos/2", { token: maria }, 200,
        (datos) => datos.pedido.metodo_pago === "tarjeta_credito");

    // --- Tarjeta de credito: se paga online, por MercadoPago ---
    await esperar("María agrega un cuaderno para pagar con tarjeta", "POST", "/carrito/agregar", { token: maria, body: { id_producto: 4, cantidad: 1 } }, 201);
    await esperar("un medio de pago que no existe", "POST", "/carrito/confirmar", { token: maria, body: { metodo_pago: "bitcoin" } }, 400);
    await esperar("y no se creo nada: el carrito sigue con su cuaderno", "GET", "/carrito/listar", { token: maria }, 200,
        (datos) => datos.comercios.length === 1 && datos.comercios[0].items.length === 1);
    const confirmadoTarjeta = await esperar("confirmar con tarjeta: espera el pago", "POST", "/carrito/confirmar",
        { token: maria, body: { metodo_pago: "tarjeta_credito" } }, 201,
        (datos) => datos.pedidos.length === 1 && datos.pedidos[0].metodo_pago === "tarjeta_credito" && datos.pedidos[0].estado === "pago_espera");
    const pedidoTarjeta = confirmadoTarjeta.json?.datos?.pedidos?.[0];
    await esperar("pagar con tarjeta", "POST", `/pedidos/${pedidoTarjeta?.pedidoId}/pagar`, { token: maria }, 201);
    await esperar("simular el pago aprobado", "POST", "/pagos/simular",
        { token: maria, body: { pedido_id: pedidoTarjeta?.pedidoId, resultado: "approved" } }, 200,
        (datos) => datos.resultado === "aprobado");
    await esperar("el pago queda como tarjeta de credito, por productos mas envio", "GET", `/pedidos/${pedidoTarjeta?.pedidoId}/pago`, { token: maria }, 200,
        (datos) => datos.pago.metodo === "tarjeta_credito" && datos.pago.estado === "aprobado" &&
                   mismoMonto(datos.pago.monto, datos.pedido.total_a_pagar) && datos.pedido.estado === "por_aceptar");

    // --- Efectivo: se paga al recibir, el pedido sale directo al comercio (por aceptar) ---
    await esperar("María agrega un cuaderno y un martillo", "POST", "/carrito/agregar", { token: maria, body: { id_producto: 4, cantidad: 1 } }, 201);
    await esperar("(el martillo es de la ferreteria)", "POST", "/carrito/agregar", { token: maria, body: { id_producto: 1, cantidad: 1 } }, 201);
    const confirmadoEfectivo = await esperar("confirmar en efectivo: dos pedidos que esperan al comercio", "POST", "/carrito/confirmar",
        { token: maria, body: { metodo_pago: "efectivo" } }, 201,
        (datos) => datos.pedidos.length === 2 &&
                   datos.pedidos.every((p) => p.metodo_pago === "efectivo" && p.estado === "por_aceptar" && p.costo_envio > 0));
    const pedidosEfectivo = confirmadoEfectivo.json?.datos?.pedidos ?? [];
    const pedidoLibreria = pedidosEfectivo.find((p) => String(p.comercioId) === "2");
    const pedidoFerreteria = pedidosEfectivo.find((p) => String(p.comercioId) === "1");
    const idL = pedidoLibreria?.pedidoId;
    const idF = pedidoFerreteria?.pedidoId;

    await esperar("su pago es en efectivo y queda pendiente", "GET", `/pedidos/${idL}`, { token: maria }, 200,
        (datos) => datos.pedido.estado === "por_aceptar" && datos.pedido.metodo_pago === "efectivo" &&
                   datos.pedido.pago.metodo === "efectivo" && datos.pedido.pago.estado === "pendiente" &&
                   mismoMonto(datos.pedido.pago.monto, datos.pedido.total_a_pagar));
    await esperar("no se paga online", "POST", `/pedidos/${idL}/pagar`, { token: maria }, 409);
    await esperar("ni se simula el pago", "POST", "/pagos/simular", { token: maria, body: { pedido_id: idL, resultado: "approved" } }, 409);
    await esperar("el pago sigue pendiente", "GET", `/pedidos/${idL}/pago`, { token: maria }, 200,
        (datos) => datos.pago.estado === "pendiente" && datos.pago.metodo === "efectivo");
    // Con la ventana de cancelacion (los primeros minutos desde que el pedido le llega al comercio), el cliente SI puede
    // cancelar un pedido en efectivo recien confirmado: ese caso se prueba en "Cancelacion del
    // cliente". Aca solo se comprueba que se ofrece, sin cancelarlo, porque este pedido se
    // entrega mas abajo.
    await esperar("el cliente todavia lo puede cancelar: esta en los primeros minutos", "GET", `/pedidos/${idL}`, { token: maria }, 200,
        (datos) => datos.pedido.se_puede_cancelar === true);

    await esperar("el cliente recibe el aviso de que paga al recibir", "GET", "/notificaciones", { token: maria }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pedido_creado" && n.mensaje.includes(`#${idL}`) && n.mensaje.includes("efectivo")));
    await esperar("la libreria se entera apenas se confirma", "GET", "/notificaciones", { token: libreria }, 200,
        (datos) => datos.notificaciones.some((n) => n.mensaje.includes(`#${idL}`) && n.mensaje.includes("efectivo")));
    // Lucia cerro sesion en "Semana 14 - Sesiones" (su token de antes ya no sirve) y al
    // cerrarla dejo de estar en servicio: entra de nuevo y se pone disponible, como haria ella.
    const luciaDeNuevo = await login("/inicioSesionRepartidor", { email: "lucia.repartidor@test.com", contrasena: CONTRASENA });
    await esperar("Lucia vuelve a ponerse en servicio", "PATCH", "/repartidor/disponibilidad", { token: luciaDeNuevo, body: { disponible: true } }, 200);
    await esperar("los repartidores todavia no se enteran: el comercio no aceptó el pedido", "GET", "/notificaciones", { token: luciaDeNuevo }, 200,
        (datos) => !datos.notificaciones.some((n) => n.mensaje.includes(`#${idL}`)));
    await esperar("y Lucia no lo ve para tomar", "GET", "/pedido/listar", { token: luciaDeNuevo }, 200,
        (datos) => !datos.pedidos.some((p) => p.id === idL));
    await aceptarYPreparar("en efectivo", idL, libreria);
    await esperar("los repartidores se enteran cuando el comercio empieza a prepararlo, y ven que se cobra en efectivo", "GET", "/notificaciones", { token: luciaDeNuevo }, 200,
        (datos) => datos.notificaciones.some((n) => n.mensaje.includes(`#${idL}`) && n.mensaje.includes("efectivo")));

    await esperar("Lucia ve que se cobra en efectivo y cuanto", "GET", "/pedido/listar", { token: luciaDeNuevo }, 200,
        (datos) => datos.pedidos.some((p) => p.id === idL && p.metodo_pago === "efectivo" && mismoMonto(p.total_a_pagar, pedidoLibreria.total_a_pagar)));
    await esperar("Lucia toma el pedido en efectivo", "PATCH", `/pedido/asignar/${idL}`, { token: luciaDeNuevo }, 200,
        (datos) => datos.pedido.metodo_pago === "efectivo" && mismoMonto(datos.pedido.total_a_pagar, pedidoLibreria.total_a_pagar));
    await esperar("en su pedido en curso tambien", "GET", "/repartidor/entregas", { token: luciaDeNuevo }, 200,
        (datos) => datos.en_curso?.id === idL && datos.en_curso.metodo_pago === "efectivo" &&
                   mismoMonto(datos.en_curso.total_a_pagar, pedidoLibreria.total_a_pagar));

    const enCaminoEfectivo = await esperar("el cliente ve el codigo de entrega", "GET", `/pedidos/${idL}`, { token: maria }, 200,
        (datos) => datos.pedido.estado === "en_camino" && /^\d{8}$/.test(datos.pedido.codigo_entrega));
    await esperar("al entregar, Lucia cobra el efectivo", "PATCH", `/pedido/entrega/${idL}`,
        { token: luciaDeNuevo, body: { codigoPedido: enCaminoEfectivo.json?.datos?.pedido?.codigo_entrega } }, 200,
        (datos) => datos.cobrado_en_efectivo === true);
    await esperar("el pedido queda entregado y el pago cobrado", "GET", `/pedidos/${idL}`, { token: maria }, 200,
        (datos) => datos.pedido.estado === "entregado" && datos.pedido.pago.estado === "aprobado" && Boolean(datos.pedido.pago.fecha_pago));
    await esperar("la venta de la libreria no suma el envio", "GET", `/comercio/ventas/${idL}`, { token: libreria }, 200,
        (datos) => mismoMonto(datos.venta.total, pedidoLibreria.total));
    await esperar("el administrador ve el medio de pago y el total", "GET", `/admin/pedidos/${idL}`, { token: admin }, 200,
        (datos) => datos.pedido.metodo_pago === "efectivo" && mismoMonto(datos.pedido.total_a_pagar, pedidoLibreria.total_a_pagar) &&
                   mismoMonto(datos.pedido.costo_envio, pedidoLibreria.costo_envio));

    await esperar("un administrador cancela el pedido en efectivo de la ferreteria", "PATCH", `/admin/pedidos/${idF}/cancelar`,
        { token: admin, body: { motivo: "Prueba del efectivo" } }, 200,
        (datos) => datos.reembolso_manual === false);
    await esperar("no se cobro: el pago queda fallido", "GET", `/pedidos/${idF}`, { token: maria }, 200,
        (datos) => datos.pedido.estado === "cancelado" && datos.pedido.pago.estado === "fallido" &&
                   datos.pedido.pago.motivo_rechazo.includes("no se cobró"));

    await esperar("el carrito ya no existe despues de confirmar", "POST", "/carrito/envio", { token: maria, body: {} }, 404);

    // -----------------------------------------------------------------------
    seccion("Favoritos");
    // -----------------------------------------------------------------------
    // Va al final, antes del limite de intentos, para no correr los ids de lo de arriba. No
    // crea pedidos ni cuentas. Cada cliente tiene los suyos.
    //
    // La ferreteria hace de "comercio dado de baja": a esta altura no tiene pedidos en
    // preparacion, asi que un administrador la puede suspender. (El vivero de la seccion de
    // Imagenes ya no existe: se elimino junto con la cuenta de Sofia.)
    const mariaDeNuevo = await login("/inicioSesion", { email: "maria.gomez@test.com", contrasena: CONTRASENA });
    const juanDeNuevo = await login("/inicioSesion", { email: "juan.perez@test.com", contrasena: CONTRASENA });

    await esperar("María todavía no guardó ninguno", "GET", "/favoritos/ids", { token: mariaDeNuevo }, 200,
        (datos) => Array.isArray(datos.ids) && datos.ids.length === 0);

    await esperar("guardar la librería", "PUT", "/favoritos/2", { token: mariaDeNuevo }, 201,
        (datos) => datos.comercio_id === 2 && datos.mensaje === "Guardaste Librería del Sur en tus favoritos");
    await esperar("guardarla otra vez no duplica nada", "PUT", "/favoritos/2", { token: mariaDeNuevo }, 200,
        (datos) => datos.comercio_id === 2);
    await esperar("sus ids", "GET", "/favoritos/ids", { token: mariaDeNuevo }, 200,
        (datos) => datos.ids.join(",") === "2");
    await esperar("un comercio que no existe", "PUT", "/favoritos/999999", { token: mariaDeNuevo }, 404,
        (datos) => datos.mensaje === "Comercio no encontrado");
    await esperar("un id que no es un número", "PUT", "/favoritos/abc", { token: mariaDeNuevo }, 400);
    await esperar("ni para sacarlo", "DELETE", "/favoritos/abc", { token: mariaDeNuevo }, 400);

    await esperar("el listado trae el comercio, con los mismos campos que el catálogo", "GET", "/favoritos", { token: mariaDeNuevo }, 200,
        (datos) => datos.comercios.length === 1 && datos.comercios[0].id === 2 && datos.paginacion.total === 1 &&
                   datos.comercios[0].nombre === "Librería del Sur" && datos.comercios[0].categoria === "Librería" &&
                   "direccion" in datos.comercios[0] && "horario_atencion" in datos.comercios[0] && "logo" in datos.comercios[0]);
    await esperar("buscar entre los favoritos", "GET", "/favoritos?buscar=zzz", { token: mariaDeNuevo }, 200,
        (datos) => datos.comercios.length === 0 && datos.paginacion.total === 0);
    await esperar("la búsqueda con texto que sí está", "GET", "/favoritos?buscar=libr", { token: mariaDeNuevo }, 200,
        (datos) => datos.paginacion.total === 1);
    await esperar("filtro con forma inválida, igual que el catálogo", "GET", "/favoritos?buscar[]=x", { token: mariaDeNuevo }, 400);

    await esperar("sin token no hay favoritos", "GET", "/favoritos", {}, 401);
    await esperar("un comercio no tiene favoritos", "GET", "/favoritos", { token: libreria }, 403);
    await esperar("ni los guarda", "PUT", "/favoritos/1", { token: libreria }, 403);
    await esperar("Juan no ve los de María", "GET", "/favoritos/ids", { token: juanDeNuevo }, 200,
        (datos) => datos.ids.length === 0);

    // Dos favoritos: el listado va por nombre y la paginacion cuenta los favoritos, no la pagina
    await esperar("María guarda también la ferretería", "PUT", "/favoritos/1", { token: mariaDeNuevo }, 201);
    await esperar("el listado va por nombre", "GET", "/favoritos", { token: mariaDeNuevo }, 200,
        (datos) => datos.comercios.map((c) => c.id).join(",") === "1,2" && datos.paginacion.total === 2);
    await esperar("la segunda página tiene la librería, y el total sigue en 2", "GET", "/favoritos?limite=1&pagina=2", { token: mariaDeNuevo }, 200,
        (datos) => datos.comercios.length === 1 && datos.comercios[0].id === 2 && datos.paginacion.total === 2 &&
                   datos.paginacion.pagina === 2 && datos.paginacion.limite === 1);
    await esperar("filtrar por rubro", "GET", `/favoritos?categoria=${encodeURIComponent("Librería")}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.comercios.map((c) => c.id).join(",") === "2" && datos.paginacion.total === 1);

    // Un comercio suspendido sale de los favoritos sin que se borre la fila, y vuelve si lo reactivan
    await esperar("un administrador suspende la ferretería", "PATCH", "/admin/comercios/1/estado",
        { token: admin, body: { activo: false } }, 200);
    await esperar("sale del listado", "GET", "/favoritos", { token: mariaDeNuevo }, 200,
        (datos) => datos.comercios.map((c) => c.id).join(",") === "2" && datos.paginacion.total === 1);
    await esperar("y de los ids, que pintan los corazones", "GET", "/favoritos/ids", { token: mariaDeNuevo }, 200,
        (datos) => datos.ids.join(",") === "2");
    await esperar("suspendido no se puede guardar", "PUT", "/favoritos/1", { token: juanDeNuevo }, 404,
        (datos) => datos.mensaje === "Comercio no encontrado");
    await esperar("el administrador la reactiva", "PATCH", "/admin/comercios/1/estado",
        { token: admin, body: { activo: true } }, 200);
    await esperar("y el favorito vuelve", "GET", "/favoritos", { token: mariaDeNuevo }, 200,
        (datos) => datos.comercios.map((c) => c.id).join(",") === "1,2" && datos.paginacion.total === 2);

    // Sacar es idempotente
    await esperar("sacar la librería", "DELETE", "/favoritos/2", { token: mariaDeNuevo }, 200);
    await esperar("sacarla otra vez también contesta bien", "DELETE", "/favoritos/2", { token: mariaDeNuevo }, 200);
    await esperar("queda solo la ferretería", "GET", "/favoritos/ids", { token: mariaDeNuevo }, 200,
        (datos) => datos.ids.join(",") === "1");
    await esperar("María saca la ferretería: no deja nada guardado para el resto de la prueba", "DELETE", "/favoritos/1",
        { token: mariaDeNuevo }, 200);
    await esperar("y se queda sin favoritos", "GET", "/favoritos", { token: mariaDeNuevo }, 200,
        (datos) => datos.comercios.length === 0 && datos.paginacion.total === 0);

    // -----------------------------------------------------------------------
    seccion("Calificaciones");
    // -----------------------------------------------------------------------
    // Va despues de Favoritos y antes del limite de intentos, por lo mismo: no correr los ids
    // de lo de arriba. Arma dos pedidos de la libreria en efectivo (no hace falta pagar online)
    // y los deja entregados: E1 y E2. Lucia quedo disponible al entregar el ultimo de "Medios de
    // pago", y cada pedido se entrega antes de armar el siguiente, asi que no se pisan.
    //
    // La libreria termina con dos calificaciones, 5 y 3, de promedio 4: la seccion que sigue
    // (el catalogo por calificacion) cuenta con eso.
    const armarPedidoEnCamino = async (nombre) => {
        await esperar(`María agrega un cuaderno (${nombre})`, "POST", "/carrito/agregar",
            { token: mariaDeNuevo, body: { id_producto: 4, cantidad: 1 } }, 201);
        const confirmado = await esperar(`y confirma en efectivo (${nombre})`, "POST", "/carrito/confirmar",
            { token: mariaDeNuevo, body: { metodo_pago: "efectivo" } }, 201,
            (datos) => datos.pedidos.length === 1 && datos.pedidos[0].estado === "por_aceptar");
        const id = confirmado.json?.datos?.pedidos?.[0]?.pedidoId;
        await aceptarYPreparar(nombre, id, libreria);
        await esperar(`Lucía toma el pedido (${nombre})`, "PATCH", `/pedido/asignar/${id}`, { token: luciaDeNuevo }, 200);
        const detalle = await esperar(`María lee el código de entrega (${nombre})`, "GET", `/pedidos/${id}`, { token: mariaDeNuevo }, 200,
            (datos) => /^\d{8}$/.test(datos.pedido.codigo_entrega));
        return { id, codigo: detalle.json?.datos?.pedido?.codigo_entrega };
    };
    const entregarPedido = (nombre, pedido) => esperar(`Lucía entrega el pedido (${nombre})`, "PATCH", `/pedido/entrega/${pedido.id}`,
        { token: luciaDeNuevo, body: { codigoPedido: pedido.codigo } }, 200);

    const e1 = await armarPedidoEnCamino("E1");
    const calificarE1 = (cuerpo, token = mariaDeNuevo) => llamar("POST", `/pedidos/${e1.id}/calificacion`, { token, body: cuerpo });

    await esperar("un pedido que todavía no se entregó no se califica", "POST", `/pedidos/${e1.id}/calificacion`,
        { token: mariaDeNuevo, body: { puntaje_comercio: 5 } }, 409,
        (datos) => datos.mensaje === "Solo se puede calificar un pedido entregado");
    await esperar("ni se ofrece en su detalle", "GET", `/pedidos/${e1.id}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.se_puede_calificar === false && datos.pedido.calificacion === null);

    await entregarPedido("E1", e1);
    await esperar("el aviso de la entrega invita a calificar", "GET", "/notificaciones", { token: mariaDeNuevo }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pedido_entregado" && n.mensaje.includes(`#${e1.id}`) &&
                                                    n.mensaje.includes("Contanos cómo te fue") && n.mensaje.includes("calificalo")));
    await esperar("entregado, ahora se ofrece calificarlo", "GET", `/pedidos/${e1.id}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.se_puede_calificar === true && datos.pedido.calificacion === null);

    // --- Datos inválidos: 400, y no se guarda nada ---
    for (const [descripcion, cuerpo] of [
        ["sin puntaje", {}],
        ["puntaje 0", { puntaje_comercio: 0 }],
        ["puntaje 6", { puntaje_comercio: 6 }],
        ["puntaje con decimales", { puntaje_comercio: 4.5 }],
        ["puntaje como texto", { puntaje_comercio: "5" }],
        ["puntaje null", { puntaje_comercio: null }],
        ["puntaje del repartidor 7", { puntaje_comercio: 5, puntaje_repartidor: 7 }],
        ["puntaje del repartidor como texto", { puntaje_comercio: 5, puntaje_repartidor: "4" }],
        ["comentario de 301 caracteres", { puntaje_comercio: 5, comentario: "x".repeat(301) }],
        ["comentario que no es un texto", { puntaje_comercio: 5, comentario: 123 }]
    ]) {
        const respuesta = await calificarE1(cuerpo);
        verificar(`POST /pedidos/${e1.id}/calificacion -> 400 ${descripcion}`, respuesta.status === 400,
            `obtuvo ${respuesta.status}: ${JSON.stringify(respuesta.json)?.slice(0, 300)}`);
    }
    await esperar("después de todos esos 400 el pedido sigue sin calificación", "GET", `/pedidos/${e1.id}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.calificacion === null && datos.pedido.se_puede_calificar === true);

    // --- Quién puede ---
    await esperar("un pedido que no existe", "POST", "/pedidos/999999/calificacion",
        { token: mariaDeNuevo, body: { puntaje_comercio: 5 } }, 404, (datos) => datos.mensaje === "Pedido no encontrado");
    await esperar("un id que no es un número", "POST", "/pedidos/abc/calificacion",
        { token: mariaDeNuevo, body: { puntaje_comercio: 5 } }, 400);
    await esperar("sin sesión", "POST", `/pedidos/${e1.id}/calificacion`, { body: { puntaje_comercio: 5 } }, 401);
    await esperar("un comercio no califica", "POST", `/pedidos/${e1.id}/calificacion`,
        { token: libreria, body: { puntaje_comercio: 5 } }, 403);
    await esperar("Juan no califica un pedido de María", "POST", `/pedidos/${e1.id}/calificacion`,
        { token: juanDeNuevo, body: { puntaje_comercio: 5 } }, 403, (datos) => datos.mensaje === "Ese pedido no es tuyo");

    // --- Calificar ---
    await esperar("María califica: 5 al comercio, 4 a la repartidora y un comentario", "POST", `/pedidos/${e1.id}/calificacion`,
        { token: mariaDeNuevo, body: { puntaje_comercio: 5, puntaje_repartidor: 4, comentario: "Llegó rapidísimo" } }, 201,
        (datos) => datos.mensaje === "¡Gracias por calificar!" && datos.calificacion.puntaje_comercio === 5 &&
                   datos.calificacion.puntaje_repartidor === 4 && datos.calificacion.comentario === "Llegó rapidísimo");
    await esperar("calificar dos veces no se puede", "POST", `/pedidos/${e1.id}/calificacion`,
        { token: mariaDeNuevo, body: { puntaje_comercio: 1 } }, 409, (datos) => datos.mensaje.includes("Ya calificaste"));

    // Doble clic: dos envios a la vez. El UNIQUE de pedido_id deja pasar uno solo y el otro da
    // 409: nunca un 500 ni dos filas. El comentario en blanco se guarda como NULL (si quedara
    // como texto vacio, la lista de opiniones, que trae solo las que tienen comentario, la
    // mostraria).
    const e2 = await armarPedidoEnCamino("E2");
    await entregarPedido("E2", e2);
    const dobleClic = { puntaje_comercio: 3, comentario: "   " };
    const [clicA, clicB] = await Promise.all([
        llamar("POST", `/pedidos/${e2.id}/calificacion`, { token: mariaDeNuevo, body: dobleClic }),
        llamar("POST", `/pedidos/${e2.id}/calificacion`, { token: mariaDeNuevo, body: dobleClic })
    ]);
    const resultadoDobleClic = [clicA.status, clicB.status].sort().join(",");
    verificar("doble clic sobre E2: un 201 y un 409, nunca un 500", resultadoDobleClic === "201,409",
        `obtuvo ${resultadoDobleClic}: ${JSON.stringify([clicA.json, clicB.json])?.slice(0, 400)}`);

    // --- Lo que se ve después ---
    await esperar("el detalle muestra lo que mandó María y ya no ofrece calificar", "GET", `/pedidos/${e1.id}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.calificacion.puntaje_comercio === 5 && datos.pedido.calificacion.puntaje_repartidor === 4 &&
                   datos.pedido.calificacion.comentario === "Llegó rapidísimo" && datos.pedido.se_puede_calificar === false);
    await esperar("el detalle de E2: sin repartidor calificado ni comentario", "GET", `/pedidos/${e2.id}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.calificacion.puntaje_comercio === 3 && datos.pedido.calificacion.puntaje_repartidor === null &&
                   datos.pedido.calificacion.comentario === null);
    await esperar("un pedido entregado de antes sigue pudiéndose calificar", "GET", "/pedidos/5", { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "entregado" && datos.pedido.se_puede_calificar === true && datos.pedido.calificacion === null);
    await esperar("el historial marca cuáles están calificados", "GET", "/pedidos", { token: mariaDeNuevo }, 200,
        (datos) => datos.pedidos.find((p) => p.id === e1.id)?.calificado === true &&
                   datos.pedidos.find((p) => p.id === e2.id)?.calificado === true &&
                   datos.pedidos.find((p) => p.id === 5)?.calificado === false &&
                   datos.pedidos.find((p) => p.id === 3)?.calificado === false);

    await esperar("la librería muestra su promedio y cuántas calificaciones tiene", "GET", "/comercios/2", {}, 200,
        (datos) => datos.comercio.calificacion.promedio === 4 && datos.comercio.calificacion.cantidad === 2);
    await esperar("la ferretería, que no tiene ninguna, no tiene promedio", "GET", "/comercios/1", {}, 200,
        (datos) => datos.comercio.calificacion.promedio === null && datos.comercio.calificacion.cantidad === 0);

    const opiniones = await esperar("las opiniones de la librería: solo la que tiene comentario", "GET", "/comercios/2/calificaciones", {}, 200,
        (datos) => datos.calificaciones.length === 1 && datos.calificaciones[0].autor === "María G." &&
                   datos.calificaciones[0].comentario === "Llegó rapidísimo" && datos.calificaciones[0].puntaje === 5 &&
                   Boolean(datos.calificaciones[0].created_at) && datos.paginacion.total === 1 &&
                   datos.resumen.promedio === 4 && datos.resumen.cantidad === 2);
    verificar("y en ninguna parte aparece un correo", !JSON.stringify(opiniones.json).includes("@"));
    await esperar("una página que no existe viene vacía", "GET", "/comercios/2/calificaciones?pagina=5", {}, 200,
        (datos) => datos.calificaciones.length === 0 && datos.paginacion.total === 1);
    await esperar("un comercio que no existe no tiene opiniones", "GET", "/comercios/999999/calificaciones", {}, 404);
    await esperar("un id que no es un número", "GET", "/comercios/abc/calificaciones", {}, 400);

    await esperar("la librería ve su propia calificación en su perfil", "GET", "/comercio/perfil", { token: libreria }, 200,
        (datos) => datos.comercio.calificacion.promedio === 4 && datos.comercio.calificacion.cantidad === 2);
    await esperar("Lucía ve la suya: solo cuenta la que le pusieron", "GET", "/repartidor/perfil", { token: luciaDeNuevo }, 200,
        (datos) => datos.repartidor.calificacion.promedio === 4 && datos.repartidor.calificacion.cantidad === 1);
    await esperar("Carlos, que no tiene ninguna, no tiene promedio", "GET", "/repartidor/perfil", { token: carlos }, 200,
        (datos) => datos.repartidor.calificacion.promedio === null && datos.repartidor.calificacion.cantidad === 0);

    await esperar("el catálogo trae las estrellas de cada comercio", "GET", "/comercios", {}, 200,
        (datos) => {
            const libreriaCatalogo = datos.comercios.find((c) => c.id === 2);
            const ferreteriaCatalogo = datos.comercios.find((c) => c.id === 1);
            return libreriaCatalogo.calificacion_cantidad === 2 && libreriaCatalogo.calificacion_promedio === 4 &&
                   ferreteriaCatalogo.calificacion_cantidad === 0 && ferreteriaCatalogo.calificacion_promedio === null;
        });
    await esperar("María guarda la librería en favoritos", "PUT", "/favoritos/2", { token: mariaDeNuevo }, 201);
    await esperar("y los favoritos traen lo mismo, porque salen de la misma consulta", "GET", "/favoritos", { token: mariaDeNuevo }, 200,
        (datos) => datos.comercios.length === 1 && datos.comercios[0].calificacion_cantidad === 2 && datos.comercios[0].calificacion_promedio === 4);
    await esperar("la saca: no deja nada guardado para el resto de la prueba", "DELETE", "/favoritos/2", { token: mariaDeNuevo }, 200);

    // -----------------------------------------------------------------------
    seccion("Catálogo por calificación");
    // -----------------------------------------------------------------------
    // Va despues de "Calificaciones" porque cuenta con lo que dejo: la libreria con dos
    // calificaciones, 5 y 3 (promedio 4; ajustado, (8 + 2 x 3) / (2 + 2) = 3,5), y la ferreteria
    // sin ninguna (ajustado 3). No crea nada: solo mira el catalogo con los filtros nuevos.
    const idsDelCatalogo = (datos) => datos.comercios.map((c) => c.id).join(",");

    await esperar("por defecto salen primero los mejor calificados: la librería, aunque se llame después", "GET", "/comercios", {}, 200,
        (datos) => idsDelCatalogo(datos) === "2,1" && datos.paginacion.total === 2);
    await esperar("orden=recomendados es lo mismo que no decir nada", "GET", "/comercios?orden=recomendados", {}, 200,
        (datos) => idsDelCatalogo(datos) === "2,1");
    await esperar("por nombre, la ferretería va antes que la librería", "GET", "/comercios?orden=nombre", {}, 200,
        (datos) => idsDelCatalogo(datos) === "1,2" && datos.paginacion.total === 2);

    await esperar("4 estrellas o más: solo la librería", "GET", "/comercios?calificacion_min=4", {}, 200,
        (datos) => idsDelCatalogo(datos) === "2" && datos.paginacion.total === 1);
    await esperar("5 estrellas o más: ninguna", "GET", "/comercios?calificacion_min=5", {}, 200,
        (datos) => datos.comercios.length === 0 && datos.paginacion.total === 0);
    await esperar("1 estrella o más: los comercios sin calificaciones tampoco pasan el filtro", "GET", "/comercios?calificacion_min=1", {}, 200,
        (datos) => idsDelCatalogo(datos) === "2" && datos.paginacion.total === 1);

    // El total cuenta lo mismo que la lista: el COUNT(*) usa las mismas condiciones, juntos o por separado
    await esperar("filtro y paginación juntos: una por página, y el total sigue siendo el del filtro", "GET", "/comercios?calificacion_min=4&limite=1", {}, 200,
        (datos) => idsDelCatalogo(datos) === "2" && datos.paginacion.total === 1 && datos.paginacion.limite === 1);
    await esperar("sin filtro, la segunda página de a una es la ferretería y el total es 2", "GET", "/comercios?limite=1&pagina=2", {}, 200,
        (datos) => idsDelCatalogo(datos) === "1" && datos.paginacion.total === 2);
    await esperar("la búsqueda y la calificación se combinan: la ferretería existe pero no pasa el filtro", "GET", "/comercios?buscar=ferre&calificacion_min=4", {}, 200,
        (datos) => datos.comercios.length === 0 && datos.paginacion.total === 0);
    await esperar("sin el filtro de calificación, sí", "GET", "/comercios?buscar=ferre", {}, 200,
        (datos) => idsDelCatalogo(datos) === "1" && datos.paginacion.total === 1);
    await esperar("el rubro y la calificación se combinan", "GET", `/comercios?categoria=${encodeURIComponent("Librería")}&calificacion_min=4&orden=nombre`, {}, 200,
        (datos) => idsDelCatalogo(datos) === "2" && datos.paginacion.total === 1);

    // Valores que no sirven: 400 con el mensaje que explica cuáles valen
    for (const valor of ["0", "6", "abc", "4.5", "-1", "04"]) {
        await esperar(`calificacion_min=${valor} no vale`, "GET", `/comercios?calificacion_min=${valor}`, {}, 400,
            (datos) => datos.mensaje === "calificacion_min tiene que ser un número entero de 1 a 5");
    }
    await esperar("calificacion_min como arreglo", "GET", "/comercios?calificacion_min[]=4", {}, 400,
        (datos) => datos.mensaje === "calificacion_min tiene que ser un número entero de 1 a 5");
    for (const valor of ["precio", "constructor", "Nombre", "nombre,recomendados"]) {
        await esperar(`orden=${valor} no vale`, "GET", `/comercios?orden=${valor}`, {}, 400,
            (datos) => datos.mensaje === "orden tiene que ser uno de: recomendados, nombre");
    }
    await esperar("orden como arreglo", "GET", "/comercios?orden[]=nombre", {}, 400);

    // Los favoritos arman la consulta en el mismo lugar: aceptan lo mismo y lo cuentan igual
    await esperar("María guarda la ferretería", "PUT", "/favoritos/1", { token: mariaDeNuevo }, 201);
    await esperar("y la librería", "PUT", "/favoritos/2", { token: mariaDeNuevo }, 201);
    await esperar("sus favoritos también salen por calificación", "GET", "/favoritos", { token: mariaDeNuevo }, 200,
        (datos) => idsDelCatalogo(datos) === "2,1" && datos.paginacion.total === 2);
    await esperar("o por nombre", "GET", "/favoritos?orden=nombre", { token: mariaDeNuevo }, 200,
        (datos) => idsDelCatalogo(datos) === "1,2");
    await esperar("4 estrellas o más entre sus favoritos: solo la librería, y el total es 1", "GET", "/favoritos?calificacion_min=4", { token: mariaDeNuevo }, 200,
        (datos) => idsDelCatalogo(datos) === "2" && datos.paginacion.total === 1);
    await esperar("filtro y paginación juntos también ahí", "GET", "/favoritos?calificacion_min=1&limite=1&pagina=1", { token: mariaDeNuevo }, 200,
        (datos) => idsDelCatalogo(datos) === "2" && datos.paginacion.total === 1);
    await esperar("calificacion_min inválido en los favoritos", "GET", "/favoritos?calificacion_min=6", { token: mariaDeNuevo }, 400,
        (datos) => datos.mensaje === "calificacion_min tiene que ser un número entero de 1 a 5");
    await esperar("orden inválido en los favoritos", "GET", "/favoritos?orden=precio", { token: mariaDeNuevo }, 400,
        (datos) => datos.mensaje === "orden tiene que ser uno de: recomendados, nombre");
    await esperar("María saca la librería: no deja nada guardado para el resto de la prueba", "DELETE", "/favoritos/2", { token: mariaDeNuevo }, 200);
    await esperar("y la ferretería", "DELETE", "/favoritos/1", { token: mariaDeNuevo }, 200);

    // -----------------------------------------------------------------------
    seccion("Propina");
    // -----------------------------------------------------------------------
    // Va despues de "Catalogo por calificacion" y antes del limite de intentos, para no correr
    // los ids de lo de arriba. La propina es un entero de pesos que el cliente elige en el
    // checkout y que se le suma a CADA pedido de la compra (cada uno lo lleva un repartidor
    // distinto): total_a_pagar = total + costo_envio + propina. Va entera al repartidor.
    // pedidos.total sigue siendo solo los productos, que es lo que usan las ventas del
    // comercio: la libreria no cobra ni el envio ni la propina.
    //
    // Arma cuatro pedidos de la libreria y no deja ninguno abierto: A (mercadopago, cancelado
    // por pagar de menos), D (tarjeta, aprobado y cancelado por un administrador), B (efectivo,
    // entregado) y C (efectivo, cancelado con la repartidora en camino).
    const MENSAJE_PROPINA = "propina tiene que ser un número entero de pesos, entre 0 y 10000";
    const stockAntesDePropina = (await llamar("GET", "/productos/4")).json?.datos?.producto?.stock;
    await esperar("Lucía sigue en servicio", "PATCH", "/repartidor/disponibilidad", { token: luciaDeNuevo, body: { disponible: true } }, 200);
    const propinasAntes = (await llamar("GET", "/repartidor/entregas", { token: luciaDeNuevo })).json?.datos?.resumen?.propinas;
    verificar("el resumen de Lucía empieza con 0 de propinas (ninguna entrega de antes la tuvo)", propinasAntes === 0,
        `obtuvo ${JSON.stringify(propinasAntes)}`);

    // --- Un valor raro: 400, y el carrito queda como estaba ---
    await esperar("María agrega un cuaderno", "POST", "/carrito/agregar", { token: mariaDeNuevo, body: { id_producto: 4, cantidad: 1 } }, 201);
    for (const [descripcion, propina] of [
        ["negativa", -1],
        ["con decimales", 1.5],
        ["como texto", "500"],
        ["null", null],
        ["verdadera", true],
        ["dentro de un arreglo", [300]],
        ["pasada del máximo", 10001]
    ]) {
        const respuesta = await llamar("POST", "/carrito/confirmar", { token: mariaDeNuevo, body: { propina } });
        verificar(`POST /carrito/confirmar -> 400 con una propina ${descripcion}`,
            respuesta.status === 400 && respuesta.json?.datos?.mensaje === MENSAJE_PROPINA,
            `obtuvo ${respuesta.status}: ${JSON.stringify(respuesta.json)?.slice(0, 300)}`);
    }
    await esperar("y no se creó nada: el carrito sigue con su cuaderno", "GET", "/carrito/listar", { token: mariaDeNuevo }, 200,
        (datos) => datos.comercios.length === 1 && datos.comercios[0].items.length === 1);

    // --- Pagado online: la propina viaja en el monto que se cobra ---
    const confirmadoA = await esperar("confirmar con 500 de propina", "POST", "/carrito/confirmar",
        { token: mariaDeNuevo, body: { metodo_pago: "mercadopago", propina: 500 } }, 201,
        (datos) => datos.pedidos.length === 1 && datos.pedidos[0].propina === 500 &&
                   mismoMonto(datos.pedidos[0].total_a_pagar, datos.pedidos[0].total + datos.pedidos[0].costo_envio + 500));
    const pedidoA = confirmadoA.json?.datos?.pedidos?.[0];
    await esperar("el detalle trae la propina, y el total sigue siendo solo los productos", "GET", `/pedidos/${pedidoA?.pedidoId}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.propina === 500 && mismoMonto(datos.pedido.total_a_pagar, pedidoA.total_a_pagar) &&
                   mismoMonto(datos.pedido.total, pedidoA.total));
    await esperar("pagar: el monto incluye la propina", "POST", `/pedidos/${pedidoA?.pedidoId}/pagar`, { token: mariaDeNuevo }, 201,
        (datos) => mismoMonto(datos.pago.monto, pedidoA.total_a_pagar));
    await esperar("el pago y el pedido dicen lo mismo", "GET", `/pedidos/${pedidoA?.pedidoId}/pago`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.propina === 500 && mismoMonto(datos.pago.monto, datos.pedido.total_a_pagar));
    await esperar("pagar sin la propina no alcanza: el pedido se cancela", "POST", "/pagos/simular",
        { token: mariaDeNuevo, body: { pedido_id: pedidoA?.pedidoId, resultado: "approved", monto: pedidoA?.total_a_pagar - 500 } }, 200,
        (datos) => datos.resultado === "monto_invalido");
    await esperar("y el stock vuelve", "GET", "/productos/4", {}, 200, (datos) => datos.producto.stock === stockAntesDePropina);

    // --- Con tarjeta, y con el monto completo: se aprueba y el pedido entra a preparacion ---
    await esperar("María agrega un cuaderno para pagar con tarjeta", "POST", "/carrito/agregar", { token: mariaDeNuevo, body: { id_producto: 4, cantidad: 1 } }, 201);
    const confirmadoD = await esperar("confirmar con tarjeta y 1000 de propina", "POST", "/carrito/confirmar",
        { token: mariaDeNuevo, body: { metodo_pago: "tarjeta_credito", propina: 1000 } }, 201,
        (datos) => datos.pedidos[0].propina === 1000 && datos.pedidos[0].estado === "pago_espera");
    const pedidoD = confirmadoD.json?.datos?.pedidos?.[0];
    await esperar("pagar con tarjeta", "POST", `/pedidos/${pedidoD?.pedidoId}/pagar`, { token: mariaDeNuevo }, 201,
        (datos) => mismoMonto(datos.pago.monto, pedidoD.total_a_pagar));
    await esperar("pagar el monto completo, propina incluida, se aprueba", "POST", "/pagos/simular",
        { token: mariaDeNuevo, body: { pedido_id: pedidoD?.pedidoId, resultado: "approved" } }, 200,
        (datos) => datos.resultado === "aprobado");
    await esperar("el pedido le llega al comercio con el pago por el total con propina", "GET", `/pedidos/${pedidoD?.pedidoId}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "por_aceptar" && datos.pedido.pago.estado === "aprobado" &&
                   mismoMonto(datos.pedido.pago.monto, pedidoD.total_a_pagar) && datos.pedido.propina === 1000);
    await esperar("un administrador lo cancela para dejar todo limpio: la devolución incluye todo lo pagado", "PATCH", `/admin/pedidos/${pedidoD?.pedidoId}/cancelar`,
        { token: admin, body: { motivo: "Prueba de la propina" } }, 200,
        (datos) => datos.reembolso_manual === true);
    await esperar("y el pago sigue aprobado: lo que se devuelve es lo que se pagó, propina incluida", "GET", `/pedidos/${pedidoD?.pedidoId}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "cancelado" && datos.pedido.pago.estado === "aprobado" &&
                   mismoMonto(datos.pedido.pago.monto, pedidoD.total_a_pagar));

    // --- En efectivo: la propina se da en mano, junto con el resto ---
    await esperar("María agrega un cuaderno para pagar en efectivo", "POST", "/carrito/agregar", { token: mariaDeNuevo, body: { id_producto: 4, cantidad: 1 } }, 201);
    const confirmadoB = await esperar("confirmar en efectivo con 300 de propina", "POST", "/carrito/confirmar",
        { token: mariaDeNuevo, body: { metodo_pago: "efectivo", propina: 300 } }, 201,
        (datos) => datos.pedidos.length === 1 && datos.pedidos[0].estado === "por_aceptar" && datos.pedidos[0].propina === 300 &&
                   mismoMonto(datos.pedidos[0].total_a_pagar, datos.pedidos[0].total + datos.pedidos[0].costo_envio + 300));
    const pedidoB = confirmadoB.json?.datos?.pedidos?.[0];
    const idB = pedidoB?.pedidoId;
    await esperar("el pago queda pendiente, por el total con la propina", "GET", `/pedidos/${idB}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.pago.estado === "pendiente" && datos.pedido.propina === 300 &&
                   mismoMonto(datos.pedido.pago.monto, pedidoB.total_a_pagar));
    await esperar("el aviso le dice cuánto pagar, propina incluida", "GET", "/notificaciones", { token: mariaDeNuevo }, 200,
        (datos) => datos.notificaciones.some((n) => n.mensaje.includes(`#${idB}`) && n.mensaje.includes(`pagás $${pedidoB.total_a_pagar} en efectivo`)));

    await aceptarYPreparar("propina B", idB, libreria);
    await esperar("Lucía ve la propina antes de tomar el pedido", "GET", "/pedido/listar", { token: luciaDeNuevo }, 200,
        (datos) => datos.pedidos.some((p) => p.id === idB && p.propina === 300 && mismoMonto(p.total_a_pagar, pedidoB.total_a_pagar)));
    await esperar("lo toma, y la respuesta trae la propina", "PATCH", `/pedido/asignar/${idB}`, { token: luciaDeNuevo }, 200,
        (datos) => datos.pedido.propina === 300 && mismoMonto(datos.pedido.total_a_pagar, pedidoB.total_a_pagar));
    await esperar("su pedido en curso también", "GET", "/repartidor/entregas", { token: luciaDeNuevo }, 200,
        (datos) => datos.en_curso?.id === idB && datos.en_curso.propina === 300 && mismoMonto(datos.en_curso.total_a_pagar, pedidoB.total_a_pagar) &&
                   datos.resumen.propinas === propinasAntes);
    const detalleB = await esperar("María lee el código de entrega", "GET", `/pedidos/${idB}`, { token: mariaDeNuevo }, 200,
        (datos) => /^\d{8}$/.test(datos.pedido.codigo_entrega));
    await esperar("Lucía lo entrega y cobra todo en mano", "PATCH", `/pedido/entrega/${idB}`,
        { token: luciaDeNuevo, body: { codigoPedido: detalleB.json?.datos?.pedido?.codigo_entrega } }, 200,
        (datos) => datos.cobrado_en_efectivo === true);
    await esperar("sus propinas suben 300 y la entrega la trae", "GET", "/repartidor/entregas", { token: luciaDeNuevo }, 200,
        (datos) => datos.resumen.propinas === propinasAntes + 300 && datos.entregas.some((e) => e.id === idB && e.propina === 300));
    await esperar("el pago en efectivo quedó cobrado por el total con propina", "GET", `/pedidos/${idB}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "entregado" && datos.pedido.pago.estado === "aprobado" &&
                   mismoMonto(datos.pedido.pago.monto, pedidoB.total_a_pagar));
    await esperar("la venta de la librería no suma ni el envío ni la propina", "GET", `/comercio/ventas/${idB}`, { token: libreria }, 200,
        (datos) => mismoMonto(datos.venta.total, pedidoB.total));

    await esperar("el administrador ve la propina en el detalle", "GET", `/admin/pedidos/${idB}`, { token: admin }, 200,
        (datos) => datos.pedido.propina === 300 && mismoMonto(datos.pedido.total_a_pagar, pedidoB.total_a_pagar));
    await esperar("y en el listado", "GET", "/admin/pedidos?limite=100", { token: admin }, 200,
        (datos) => datos.pedidos.find((p) => p.id === idB)?.propina === 300 &&
                   mismoMonto(datos.pedidos.find((p) => p.id === idB)?.total_a_pagar, pedidoB.total_a_pagar));
    await esperar("el historial de María trae la propina de cada pedido", "GET", "/pedidos?limite=100", { token: mariaDeNuevo }, 200,
        (datos) => datos.pedidos.every((p) => typeof p.propina === "number") &&
                   datos.pedidos.find((p) => p.id === idB)?.propina === 300 &&
                   datos.pedidos.find((p) => p.id === pedidoA?.pedidoId)?.propina === 500);

    // --- El máximo se acepta, y la propina de un pedido cancelado no es de nadie ---
    await esperar("María agrega un cuaderno más", "POST", "/carrito/agregar", { token: mariaDeNuevo, body: { id_producto: 4, cantidad: 1 } }, 201);
    const confirmadoC = await esperar("confirmar en efectivo con 10000 de propina (el máximo)", "POST", "/carrito/confirmar",
        { token: mariaDeNuevo, body: { metodo_pago: "efectivo", propina: 10000 } }, 201,
        (datos) => datos.pedidos[0].propina === 10000 &&
                   mismoMonto(datos.pedidos[0].total_a_pagar, datos.pedidos[0].total + datos.pedidos[0].costo_envio + 10000));
    const idC = confirmadoC.json?.datos?.pedidos?.[0]?.pedidoId;
    await aceptarYPreparar("propina C", idC, libreria);
    await esperar("Lucía toma el pedido", "PATCH", `/pedido/asignar/${idC}`, { token: luciaDeNuevo }, 200,
        (datos) => datos.pedido.propina === 10000);
    await esperar("un administrador lo cancela con la repartidora en camino", "PATCH", `/admin/pedidos/${idC}/cancelar`,
        { token: admin, body: { motivo: "Prueba de la propina" } }, 200,
        (datos) => datos.repartidor_liberado === true && datos.reembolso_manual === false);
    await esperar("la propina de un pedido cancelado no suma a sus propinas", "GET", "/repartidor/entregas", { token: luciaDeNuevo }, 200,
        (datos) => datos.resumen.propinas === propinasAntes + 300);
    await esperar("y Lucía queda libre", "GET", "/repartidor/disponibilidad", { token: luciaDeNuevo }, 200,
        (datos) => datos.disponible === true);

    // --- Sin propina: lo de siempre ---
    await esperar("un pedido de la semilla no tiene propina", "GET", "/pedidos/2", { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.propina === 0 && datos.pedido.total_a_pagar === datos.pedido.total);
    await esperar("ni uno que se confirmó sin elegirla", "GET", `/pedidos/${e1.id}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.propina === 0 && mismoMonto(datos.pedido.total_a_pagar, datos.pedido.total + datos.pedido.costo_envio));
    await esperar("de los cuatro pedidos de esta sección, solo el entregado se llevó stock", "GET", "/productos/4", {}, 200,
        (datos) => datos.producto.stock === stockAntesDePropina - 1);

    // -----------------------------------------------------------------------
    seccion("Cancelación del cliente");
    // -----------------------------------------------------------------------
    // Va despues de "Propina" y antes del limite de intentos, para no correr los ids de lo de
    // arriba. El cliente cancela su pedido en dos casos: mientras espera el pago (sin limite de
    // tiempo, como siempre) y durante los primeros minutos de preparacion (CANCELACION_MINUTOS,
    // 5 por defecto), si ninguna repartidora lo tomo y el comercio no lo marco listo. La ventana
    // la abre cambiarEstadoPedido cuando el pedido entra a por_aceptar (le llega al comercio): por ahi
    // pasan el pago aprobado y la confirmacion en efectivo. Si ya estaba pagado online, la devolucion es manual,
    // igual que cuando cancela un administrador.
    //
    // No deja nada abierto: cada pedido se cancela o se entrega, y Lucia termina libre. La
    // ventana VENCIDA no se puede esperar en una prueba (son minutos de verdad): se comprueba
    // a mano adelantando pedidos.cancelable_hasta en la base (ver backend/postman/backend-pagos.js).
    const agregarCuaderno = (nombre) => esperar(`María agrega un cuaderno (${nombre})`, "POST", "/carrito/agregar",
        { token: mariaDeNuevo, body: { id_producto: 4, cantidad: 1 } }, 201);
    const confirmarCuaderno = async (nombre, metodoPago) => {
        await agregarCuaderno(nombre);
        const confirmado = await esperar(`y lo confirma con ${metodoPago} (${nombre})`, "POST", "/carrito/confirmar",
            { token: mariaDeNuevo, body: { metodo_pago: metodoPago } }, 201);
        return confirmado.json?.datos?.pedidos?.[0];
    };
    const cancelarComoMaria = (id, cuerpo = {}) => llamar("PATCH", `/pedidos/${id}/cancelar`, { token: mariaDeNuevo, body: cuerpo });
    const entregarComoLucia = async (nombre, id) => {
        const detalle = await esperar(`María lee el código de entrega (${nombre})`, "GET", `/pedidos/${id}`, { token: mariaDeNuevo }, 200,
            (datos) => /^\d{8}$/.test(datos.pedido.codigo_entrega));
        await esperar(`Lucía entrega el pedido (${nombre})`, "PATCH", `/pedido/entrega/${id}`,
            { token: luciaDeNuevo, body: { codigoPedido: detalle.json?.datos?.pedido?.codigo_entrega } }, 200);
    };
    const stockAntesDeCancelar = (await llamar("GET", "/productos/4")).json?.datos?.producto?.stock;
    let entregados = 0; // los que entrega Lucía en esta sección: son los únicos que se llevan stock

    // --- Pagado online: en los primeros minutos se cancela, y la devolución es manual ---
    const pedidoOnline = await confirmarCuaderno("pagado online", "mercadopago");
    const idOnline = pedidoOnline?.pedidoId;
    await esperar("pagar", "POST", `/pedidos/${idOnline}/pagar`, { token: mariaDeNuevo }, 201);
    await esperar("simular el pago aprobado", "POST", "/pagos/simular",
        { token: mariaDeNuevo, body: { pedido_id: idOnline, resultado: "approved" } }, 200,
        (datos) => datos.resultado === "aprobado");
    await esperar("el detalle ofrece cancelarlo, con los segundos que quedan", "GET", `/pedidos/${idOnline}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "por_aceptar" && datos.pedido.se_puede_cancelar === true &&
                   datos.pedido.segundos_para_cancelar > 0 && datos.pedido.segundos_para_cancelar <= 300);
    await esperar("otro cliente no lo puede cancelar", "PATCH", `/pedidos/${idOnline}/cancelar`, { token: juanDeNuevo }, 403);
    await esperar("María lo cancela: se le devuelve lo que pagó", "PATCH", `/pedidos/${idOnline}/cancelar`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "cancelado" && datos.pedido.estado_anterior === "por_aceptar" &&
                   datos.reembolso_manual === true &&
                   datos.mensaje === `Pedido cancelado. Te vamos a devolver $${pedidoOnline.total_a_pagar}: lo gestiona el equipo de ATuPuerta`);
    await esperar("queda cancelado, con el pago todavía aprobado y sin ofrecer cancelar de nuevo", "GET", `/pedidos/${idOnline}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "cancelado" && datos.pedido.pago.estado === "aprobado" &&
                   datos.pedido.se_puede_cancelar === false &&
                   /^Cancelado por el cliente en los primeros \d+ minutos$/.test(datos.pedido.motivo_cancelacion));
    await esperar("el stock vuelve", "GET", "/productos/4", {}, 200, (datos) => datos.producto.stock === stockAntesDeCancelar);
    await esperar("a la librería le llega el aviso: no lo prepares", "GET", "/notificaciones", { token: libreria }, 200,
        (datos) => datos.notificaciones.some((n) => n.mensaje.includes(`#${idOnline}`) && n.mensaje.includes("no lo prepares")));
    await esperar("y a los administradores, el de devolver el dinero", "GET", "/notificaciones", { token: admin }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pago_a_devolver" && n.mensaje.includes(`#${idOnline}`) &&
                                                    n.mensaje.includes("hay que devolverle") && n.mensaje.includes(`$${pedidoOnline.total_a_pagar}`)));
    await esperar("no se cancela dos veces", "PATCH", `/pedidos/${idOnline}/cancelar`, { token: mariaDeNuevo }, 409);

    // --- Esperando el pago: se cancela como siempre, sin límite de tiempo ni devolución ---
    const pedidoEsperando = await confirmarCuaderno("esperando el pago", "tarjeta_credito");
    const idEsperando = pedidoEsperando?.pedidoId;
    await esperar("se ofrece cancelarlo, sin cuenta regresiva", "GET", `/pedidos/${idEsperando}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "pago_espera" && datos.pedido.se_puede_cancelar === true && datos.pedido.segundos_para_cancelar === null);
    await esperar("María lo cancela: no hay nada que devolver", "PATCH", `/pedidos/${idEsperando}/cancelar`, { token: mariaDeNuevo }, 200,
        (datos) => datos.reembolso_manual === false && datos.pedido.estado_anterior === "pago_espera" &&
                   datos.mensaje === "Pedido cancelado. Los productos volvieron al catálogo");
    await esperar("queda con el motivo de siempre", "GET", `/pedidos/${idEsperando}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.motivo_cancelacion === "Cancelado por el cliente antes de pagar");
    await esperar("la librería no se entera: para ella nunca existió", "GET", "/notificaciones", { token: libreria }, 200,
        (datos) => !datos.notificaciones.some((n) => n.mensaje.includes(`#${idEsperando}`)));
    await esperar("ni los administradores: no había nada pagado", "GET", "/notificaciones", { token: admin }, 200,
        (datos) => !datos.notificaciones.some((n) => n.mensaje.includes(`#${idEsperando}`)));

    // --- En efectivo: nunca se cobró nada, así que no hay devolución ---
    const pedidoEfectivo = await confirmarCuaderno("en efectivo", "efectivo");
    const idEfectivo = pedidoEfectivo?.pedidoId;
    await esperar("se ofrece cancelarlo", "GET", `/pedidos/${idEfectivo}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "por_aceptar" && datos.pedido.se_puede_cancelar === true &&
                   datos.pedido.segundos_para_cancelar > 0 && datos.pedido.segundos_para_cancelar <= 300);
    await esperar("un motivo vacío da 400 y no cancela nada", "PATCH", `/pedidos/${idEfectivo}/cancelar`,
        { token: mariaDeNuevo, body: { motivo: "   " } }, 400);
    await esperar("María lo cancela con un motivo propio: no hay devolución", "PATCH", `/pedidos/${idEfectivo}/cancelar`,
        { token: mariaDeNuevo, body: { motivo: "Me equivoqué de dirección" } }, 200,
        (datos) => datos.reembolso_manual === false && !datos.mensaje.includes("devolver"));
    await esperar("el pago queda fallido (no se cobró) y el motivo es el que escribió", "GET", `/pedidos/${idEfectivo}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "cancelado" && datos.pedido.pago.estado === "fallido" &&
                   datos.pedido.pago.motivo_rechazo.includes("no se cobró") &&
                   datos.pedido.motivo_cancelacion === "Cancelado por el cliente: Me equivoqué de dirección");
    await esperar("a la librería le llega el aviso", "GET", "/notificaciones", { token: libreria }, 200,
        (datos) => datos.notificaciones.some((n) => n.mensaje.includes(`#${idEfectivo}`) && n.mensaje.includes("no lo prepares")));
    await esperar("los administradores no reciben aviso de devolución", "GET", "/notificaciones", { token: admin }, 200,
        (datos) => !datos.notificaciones.some((n) => n.tipo === "pago_a_devolver" && n.mensaje.includes(`#${idEfectivo}`)));

    // --- Ya lo tomó una repartidora: la salida es un reclamo ---
    const pedidoTomado = await confirmarCuaderno("que toma Lucía", "efectivo");
    const idTomado = pedidoTomado?.pedidoId;
    await aceptarYPreparar("que toma Lucía", idTomado, libreria);
    await esperar("Lucía toma el pedido", "PATCH", `/pedido/asignar/${idTomado}`, { token: luciaDeNuevo }, 200);
    await esperar("el cliente ya no lo puede cancelar", "PATCH", `/pedidos/${idTomado}/cancelar`, { token: mariaDeNuevo }, 409,
        (datos) => datos.mensaje === "Un repartidor ya tomó tu pedido: para cancelarlo, hacé un reclamo");
    await esperar("y el detalle ya no lo ofrece", "GET", `/pedidos/${idTomado}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "en_camino" && datos.pedido.se_puede_cancelar === false);
    await entregarComoLucia("que tomó", idTomado);
    entregados++;

    // --- Ya lo dejó listo el comercio: tampoco ---
    const pedidoListo = await confirmarCuaderno("que el comercio deja listo", "efectivo");
    const idListo = pedidoListo?.pedidoId;
    await aceptarYPreparar("que el comercio deja listo", idListo, libreria);
    await esperar("la librería lo marca preparado", "PATCH", `/comercios/pedidos/${idListo}/subir`, { token: libreria }, 200);
    await esperar("el cliente ya no lo puede cancelar", "PATCH", `/pedidos/${idListo}/cancelar`, { token: mariaDeNuevo }, 409,
        (datos) => datos.mensaje.includes("preparado") && datos.mensaje.includes("terminó de prepararlo"));
    await esperar("y el detalle tampoco lo ofrece", "GET", `/pedidos/${idListo}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "preparado" && datos.pedido.se_puede_cancelar === false);
    await esperar("un administrador lo cancela para dejar todo limpio", "PATCH", `/admin/pedidos/${idListo}/cancelar`,
        { token: admin, body: { motivo: "Prueba de la cancelación" } }, 200,
        (datos) => datos.reembolso_manual === false);

    // --- Sin ventana: los pedidos de antes de la cancelación no tienen una ---
    // El pedido 3 de la semilla está pagado, en preparación y sin repartidora, con cancelable_hasta en NULL
    await esperar("el pedido 3 de la semilla está en preparación y no se ofrece cancelarlo", "GET", "/pedidos/3", { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "en_preparacion" && datos.pedido.se_puede_cancelar === false &&
                   datos.pedido.segundos_para_cancelar === null);
    await esperar("cancelarlo da 409: pasó el plazo", "PATCH", "/pedidos/3/cancelar", { token: mariaDeNuevo }, 409,
        (datos) => datos.mensaje.includes("Pasaron") && datos.mensaje.includes("reclamo"));
    await esperar("y sigue en preparación", "GET", "/pedidos/3", { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "en_preparacion");

    // --- La carrera: cancelar justo cuando Lucía toma el pedido. Gana uno solo ---
    let gananciasDeLucia = 0;
    for (let vuelta = 1; vuelta <= 4; vuelta++) {
        const pedidoCarrera = await confirmarCuaderno(`carrera ${vuelta}`, "efectivo");
        const idCarrera = pedidoCarrera?.pedidoId;
        await aceptarYPreparar(`carrera ${vuelta}`, idCarrera, libreria);
        const [cancelacion, toma] = await Promise.all([
            cancelarComoMaria(idCarrera),
            llamar("PATCH", `/pedido/asignar/${idCarrera}`, { token: luciaDeNuevo })
        ]);
        const codigos = [cancelacion.status, toma.status];
        verificar(`vuelta ${vuelta}: exactamente uno gana y ninguno da 500`,
            codigos.filter((codigo) => codigo === 200).length === 1 && codigos.every((codigo) => codigo === 200 || codigo === 409),
            `cancelar ${cancelacion.status}, tomar ${toma.status}: ${JSON.stringify([cancelacion.json, toma.json])?.slice(0, 300)}`);

        const detalle = await llamar("GET", `/pedidos/${idCarrera}`, { token: mariaDeNuevo });
        const pedidoFinal = detalle.json?.datos?.pedido;

        if (cancelacion.status === 200) {
            verificar(`vuelta ${vuelta}: ganó la cancelación, el pedido queda cancelado y sin repartidora`,
                pedidoFinal?.estado === "cancelado" && !pedidoFinal?.repartidor);
            await esperar(`vuelta ${vuelta}: Lucía sigue disponible`, "GET", "/repartidor/disponibilidad", { token: luciaDeNuevo }, 200,
                (datos) => datos.disponible === true);
        } else {
            verificar(`vuelta ${vuelta}: ganó Lucía, el pedido sigue en camino y la cancelación dio 409`,
                pedidoFinal?.estado === "en_camino" && pedidoFinal?.repartidor === "Lucía Fernández" && cancelacion.status === 409);
            gananciasDeLucia++;
            await entregarComoLucia(`carrera ${vuelta}`, idCarrera);
            entregados++;
        }
    }
    console.log(`  (en las cuatro vueltas, Lucía ganó ${gananciasDeLucia} y María ${4 - gananciasDeLucia})`);

    await esperar("Lucía termina libre", "GET", "/repartidor/disponibilidad", { token: luciaDeNuevo }, 200,
        (datos) => datos.disponible === true);
    await esperar("de todos los pedidos de esta sección, solo los entregados se llevaron stock", "GET", "/productos/4", {}, 200,
        (datos) => datos.producto.stock === stockAntesDeCancelar - entregados);

    // -----------------------------------------------------------------------
    seccion("El comercio acepta y prepara (30/11)");
    // -----------------------------------------------------------------------
    // Va despues de "Cancelacion del cliente" y antes de "Horarios", para no correr los ids de lo de
    // arriba. Un pedido pagado (o en efectivo) ya no entra solo a preparacion: espera en por_aceptar
    // (la bandeja "Nuevos" del comercio), pasa a aceptado cuando el comercio lo acepta y a
    // en_preparacion cuando empieza a prepararlo, y recien ahi lo puede ver una repartidora. Los
    // pasos del comercio son PATCH /comercios/pedidos/:id/aceptar y /preparar. El plazo para que el
    // cliente cancele se abre al llegar a por_aceptar y sigue valiendo en aceptado y en_preparacion.
    //
    // No deja nada abierto: cada pedido se cancela al final, asi que el stock queda como estaba.
    const enCursoAntes = (await llamar("GET", "/comercio/ventas", { token: libreria })).json?.datos?.resumen?.en_curso;

    // --- Pagado online: espera al comercio, y los repartidores todavia no se enteran ---
    const pedidoNuevo = await confirmarCuaderno("pagado online, para aceptar", "mercadopago");
    const idNuevo = pedidoNuevo?.pedidoId;

    // Si socket.io-client esta instalado, María mira el pedido en vivo: cada paso le llega sin refrescar
    let socketNuevo = null;

    if (io) {
        socketNuevo = io(RAIZ, { auth: { token: mariaDeNuevo }, transports: ["websocket"], reconnection: false, timeout: 5000 });
        const conecto = await new Promise((resolver) => {
            socketNuevo.on("connect", () => resolver(true));
            socketNuevo.on("connect_error", () => resolver(false));
        });
        verificar("socket: María conecta para seguir su pedido", conecto);

        const ack = await new Promise((resolver) => socketNuevo.emit("seguir_pedido", { pedidoId: idNuevo }, resolver));
        verificar("socket: sigue su pedido, que todavia espera el pago", ack?.codigo === 200 && ack?.datos?.estado === "pago_espera", JSON.stringify(ack));
    }

    // El proximo estado_actualizado que llegue por el socket (null si no hay socket o no llega en 4 segundos)
    const proximoEvento = () => new Promise((resolver) => {
        if (!socketNuevo) {
            resolver(null);
            return;
        }

        const plazo = setTimeout(() => resolver(null), 4000);
        socketNuevo.once("estado_actualizado", (evento) => {
            clearTimeout(plazo);
            resolver(evento);
        });
    });
    const verificarEvento = (descripcion, evento, estado, textoDelMensaje) => {
        if (socketNuevo) {
            verificar(`socket: ${descripcion}`,
                evento?.pedido_id === idNuevo && evento?.estado === estado && String(evento?.mensaje).includes(textoDelMensaje),
                JSON.stringify(evento));
        }
    };

    await esperar("pagar", "POST", `/pedidos/${idNuevo}/pagar`, { token: mariaDeNuevo }, 201);
    let evento = proximoEvento();
    await esperar("simular el pago aprobado", "POST", "/pagos/simular",
        { token: mariaDeNuevo, body: { pedido_id: idNuevo, resultado: "approved" } }, 200,
        (datos) => datos.resultado === "aprobado");
    verificarEvento("al aprobarse el pago le llega por_aceptar", await evento, "por_aceptar", "acepte");

    await esperar("el pedido queda por aceptar, con el plazo para cancelar ya corriendo", "GET", `/pedidos/${idNuevo}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "por_aceptar" && datos.pedido.se_puede_cancelar === true &&
                   datos.pedido.segundos_para_cancelar > 0 && datos.pedido.segundos_para_cancelar <= 300);
    await esperar("al cliente le avisan que falta que el comercio lo acepte", "GET", "/notificaciones", { token: mariaDeNuevo }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pago_aprobado" && n.mensaje.includes(`#${idNuevo}`) && n.mensaje.includes("aceptar")));
    await esperar("a la libreria, que lo tiene que aceptar", "GET", "/notificaciones", { token: libreria }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pedido_creado" && n.mensaje.includes(`#${idNuevo}`) && n.mensaje.includes("aceptalo")));
    await esperar("los repartidores no se enteran todavia", "GET", "/notificaciones", { token: luciaDeNuevo }, 200,
        (datos) => !datos.notificaciones.some((n) => n.mensaje.includes(`#${idNuevo}`)));
    await esperar("Lucia no lo ve para tomar", "GET", "/pedido/listar", { token: luciaDeNuevo }, 200,
        (datos) => !datos.pedidos.some((p) => p.id === idNuevo));
    await esperar("ni lo puede tomar a mano: el comercio todavia no lo aceptó", "PATCH", `/pedido/asignar/${idNuevo}`, { token: luciaDeNuevo }, 409,
        (datos) => datos.mensaje.includes("por_aceptar"));

    // --- Quien puede aceptar, y que no se saltea ningun paso ---
    await esperar("sin sesion no se acepta", "PATCH", `/comercios/pedidos/${idNuevo}/aceptar`, {}, 401);
    await esperar("un cliente no acepta", "PATCH", `/comercios/pedidos/${idNuevo}/aceptar`, { token: mariaDeNuevo }, 403);
    await esperar("otro comercio no acepta un pedido ajeno", "PATCH", `/comercios/pedidos/${idNuevo}/aceptar`, { token: ferreteria }, 403);
    await esperar("un id que no es un numero", "PATCH", "/comercios/pedidos/abc/aceptar", { token: libreria }, 400);
    await esperar("un pedido que no existe", "PATCH", "/comercios/pedidos/999999/aceptar", { token: libreria }, 404);
    await esperar("otro comercio tampoco empieza a prepararlo", "PATCH", `/comercios/pedidos/${idNuevo}/preparar`, { token: ferreteria }, 403);
    await esperar("empezar a preparar sin haber aceptado da 409", "PATCH", `/comercios/pedidos/${idNuevo}/preparar`, { token: libreria }, 409,
        (datos) => datos.mensaje.includes("por_aceptar"));
    await esperar("marcarlo listo sin haber aceptado tampoco", "PATCH", `/comercios/pedidos/${idNuevo}/subir`, { token: libreria }, 409);

    // --- Aceptar ---
    evento = proximoEvento();
    await esperar("la libreria lo acepta", "PATCH", `/comercios/pedidos/${idNuevo}/aceptar`, { token: libreria }, 200,
        (datos) => datos.pedidoId === idNuevo && datos.estado === "aceptado");
    verificarEvento("al aceptarlo le llega aceptado", await evento, "aceptado", "aceptó");
    await esperar("aceptarlo dos veces da 409", "PATCH", `/comercios/pedidos/${idNuevo}/aceptar`, { token: libreria }, 409,
        (datos) => datos.mensaje.includes("aceptado"));
    await esperar("el detalle del cliente dice aceptado y sigue ofreciendo cancelar", "GET", `/pedidos/${idNuevo}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "aceptado" && datos.pedido.se_puede_cancelar === true && datos.pedido.segundos_para_cancelar > 0);
    await esperar("el seguimiento le explica que el comercio lo aceptó", "GET", `/pedidos/${idNuevo}/seguimiento`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "aceptado" && datos.mensaje.includes("aceptó"));
    await esperar("a María le llega el aviso", "GET", "/notificaciones", { token: mariaDeNuevo }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pedido_aceptado" && n.mensaje.includes(`#${idNuevo}`)));
    await esperar("la libreria lo ve entre los aceptados", "GET", "/comercio/ventas?estado=aceptado", { token: libreria }, 200,
        (datos) => datos.ventas.map((v) => v.id).join(",") === String(idNuevo));
    await esperar("marcarlo listo sin haber empezado a prepararlo da 409", "PATCH", `/comercios/pedidos/${idNuevo}/subir`, { token: libreria }, 409,
        (datos) => datos.mensaje.includes("aceptado"));
    await esperar("Lucia todavia no lo ve: falta que empiece a prepararlo", "GET", "/pedido/listar", { token: luciaDeNuevo }, 200,
        (datos) => !datos.pedidos.some((p) => p.id === idNuevo));
    await esperar("ni lo puede tomar a mano estando aceptado", "PATCH", `/pedido/asignar/${idNuevo}`, { token: luciaDeNuevo }, 409,
        (datos) => datos.mensaje.includes("aceptado"));

    // --- Empezar a preparar: recien ahi lo ven los repartidores ---
    evento = proximoEvento();
    await esperar("la libreria empieza a prepararlo", "PATCH", `/comercios/pedidos/${idNuevo}/preparar`, { token: libreria }, 200,
        (datos) => datos.pedidoId === idNuevo && datos.estado === "en_preparacion");
    verificarEvento("y despues en_preparacion", await evento, "en_preparacion", "preparando");
    await esperar("empezar dos veces da 409", "PATCH", `/comercios/pedidos/${idNuevo}/preparar`, { token: libreria }, 409,
        (datos) => datos.mensaje.includes("en_preparacion"));
    await esperar("y aceptarlo de nuevo tampoco", "PATCH", `/comercios/pedidos/${idNuevo}/aceptar`, { token: libreria }, 409);
    await esperar("a María le llega el aviso de que lo están preparando", "GET", "/notificaciones", { token: mariaDeNuevo }, 200,
        (datos) => datos.notificaciones.some((n) => n.tipo === "pedido_en_preparacion" && n.mensaje.includes(`#${idNuevo}`)));
    await esperar("los repartidores se enteran ahora", "GET", "/notificaciones", { token: luciaDeNuevo }, 200,
        (datos) => datos.notificaciones.some((n) => n.general && n.mensaje.includes(`#${idNuevo}`)));
    await esperar("y Lucia lo ve para tomar, todavia preparandose", "GET", "/pedido/listar", { token: luciaDeNuevo }, 200,
        (datos) => datos.pedidos.some((p) => p.id === idNuevo && p.estado === "en_preparacion"));
    await esperar("el cliente todavia lo puede cancelar", "GET", `/pedidos/${idNuevo}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "en_preparacion" && datos.pedido.se_puede_cancelar === true);
    await esperar("la auditoria deja cada paso del comercio", "GET", `/admin/pedidos/${idNuevo}`, { token: admin }, 200,
        (datos) => datos.pedido.auditoria.some((a) => a.detalle === "pago_espera -> por_aceptar: pago aprobado") &&
                   datos.pedido.auditoria.some((a) => a.detalle === "por_aceptar -> aceptado") &&
                   datos.pedido.auditoria.some((a) => a.detalle === "aceptado -> en_preparacion"));

    evento = proximoEvento();
    await esperar("María lo cancela en preparación: pagó online, la devolución es manual", "PATCH", `/pedidos/${idNuevo}/cancelar`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado_anterior === "en_preparacion" && datos.reembolso_manual === true);
    verificarEvento("y le llega cancelado", await evento, "cancelado", "cancelado");

    if (socketNuevo) {
        socketNuevo.close();
    }

    // --- Cancelar estando aceptado: tambien vale, y el comercio ya no lo prepara ---
    const pedidoAceptado = await confirmarCuaderno("que se acepta y se cancela", "efectivo");
    const idAceptado = pedidoAceptado?.pedidoId;
    await esperar("la libreria lo acepta", "PATCH", `/comercios/pedidos/${idAceptado}/aceptar`, { token: libreria }, 200);
    await esperar("María lo cancela estando aceptado: en efectivo no hay devolución", "PATCH", `/pedidos/${idAceptado}/cancelar`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado_anterior === "aceptado" && datos.reembolso_manual === false);
    await esperar("a la libreria le llega el aviso: no lo prepares", "GET", "/notificaciones", { token: libreria }, 200,
        (datos) => datos.notificaciones.some((n) => n.mensaje.includes(`#${idAceptado}`) && n.mensaje.includes("no lo prepares")));
    await esperar("cancelado, el comercio ya no puede empezar a prepararlo", "PATCH", `/comercios/pedidos/${idAceptado}/preparar`, { token: libreria }, 409);

    // --- Un pedido por aceptar cuenta como pedido en curso ---
    const pedidoPorAceptar = await confirmarCuaderno("que espera al comercio", "efectivo");
    const idPorAceptar = pedidoPorAceptar?.pedidoId;
    await esperar("cuenta en el en_curso de la libreria", "GET", "/comercio/ventas", { token: libreria }, 200,
        (datos) => datos.resumen.en_curso === enCursoAntes + 1);
    await esperar("se lista con el estado por_aceptar", "GET", "/comercio/ventas?estado=por_aceptar", { token: libreria }, 200,
        (datos) => datos.ventas.some((v) => v.id === idPorAceptar && v.estado === "por_aceptar"));
    await esperar("un estado inventado sigue dando 400, y el mensaje nombra los nuevos", "GET", "/comercio/ventas?estado=perdido", { token: libreria }, 400,
        (datos) => datos.mensaje.includes("por_aceptar") && datos.mensaje.includes("aceptado"));
    await esperar("el historial del cliente tambien filtra por por_aceptar", "GET", "/pedidos?estado=por_aceptar", { token: mariaDeNuevo }, 200,
        (datos) => datos.pedidos.some((p) => p.id === idPorAceptar));
    await esperar("el administrador lo cuenta entre los pedidos por estado", "GET", "/admin/pedidos?activos=true", { token: admin }, 200,
        (datos) => datos.resumen_por_estado.por_aceptar >= 1 && "aceptado" in datos.resumen_por_estado);
    await esperar("y lo filtra por estado", "GET", "/admin/pedidos?estado=por_aceptar", { token: admin }, 200,
        (datos) => datos.pedidos.some((p) => p.id === idPorAceptar));
    await esperar("no se suspende la libreria con un pedido por aceptar", "PATCH", "/admin/comercios/2/estado",
        { token: admin, body: { activo: false } }, 409, (datos) => datos.mensaje.includes(`#${idPorAceptar} por_aceptar`));
    await esperar("ni la cuenta de la libreria", "PATCH", "/admin/usuarios/4/estado",
        { token: admin, body: { activo: false } }, 409, (datos) => datos.mensaje.includes(`#${idPorAceptar} por_aceptar`));
    await esperar("ni la cuenta de María, que lo espera", "PATCH", "/admin/usuarios/2/estado",
        { token: admin, body: { activo: false } }, 409, (datos) => datos.mensaje.includes(`#${idPorAceptar} por_aceptar`));
    await esperar("María lo cancela antes de que lo acepten", "PATCH", `/pedidos/${idPorAceptar}/cancelar`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado_anterior === "por_aceptar");
    await esperar("la libreria ya no lo puede aceptar", "PATCH", `/comercios/pedidos/${idPorAceptar}/aceptar`, { token: libreria }, 409,
        (datos) => datos.mensaje.includes("cancelado"));

    // --- La carrera: aceptar justo cuando el cliente cancela ---
    // Pelean por la misma fila. Si cancela primero, aceptar da 409; si acepta primero, cancelar sigue
    // valiendo (aceptado tiene plazo). Pase lo que pase: ninguno da 500 y el pedido termina cancelado.
    for (let vuelta = 1; vuelta <= 3; vuelta++) {
        const pedidoDisputado = await confirmarCuaderno(`aceptar contra cancelar ${vuelta}`, "efectivo");
        const idDisputado = pedidoDisputado?.pedidoId;
        const [aceptacion, cancelacion] = await Promise.all([
            llamar("PATCH", `/comercios/pedidos/${idDisputado}/aceptar`, { token: libreria }),
            cancelarComoMaria(idDisputado)
        ]);
        verificar(`vuelta ${vuelta}: cancelar siempre gana al final, y aceptar da 200 o 409 pero nunca 500`,
            cancelacion.status === 200 && (aceptacion.status === 200 || aceptacion.status === 409),
            `aceptar ${aceptacion.status}, cancelar ${cancelacion.status}: ${JSON.stringify([aceptacion.json, cancelacion.json])?.slice(0, 300)}`);
        await esperar(`vuelta ${vuelta}: el pedido quedó cancelado`, "GET", `/pedidos/${idDisputado}`, { token: mariaDeNuevo }, 200,
            (datos) => datos.pedido.estado === "cancelado");
    }

    await esperar("de todos los pedidos de esta sección, ninguno se llevó stock", "GET", "/productos/4", {}, 200,
        (datos) => datos.producto.stock === stockAntesDeCancelar - entregados);

    // -----------------------------------------------------------------------
    seccion("Horarios");
    // -----------------------------------------------------------------------
    // Va despues de "Cancelacion del cliente" y antes del limite de intentos, para no correr los
    // ids de lo de arriba. Un comercio carga sus franjas por dia (hasta dos por dia). Sin franjas
    // queda como siempre: sin cartel y se le puede pedir. Con franjas, fuera de horario se puede
    // mirar el comercio y armar el carrito, pero no confirmar. La semilla NO trae franjas: si las
    // trajera, esta prueba fallaria de noche o un domingo, justo cuando la libreria estaria cerrada.
    //
    // No depende de la hora a la que se corra. "Siempre abierta" son los siete dias de 00:00 a
    // 24:00, y "cerrada hoy" es una sola franja dentro de tres dias. "Hoy" se calcula aca, con Intl y
    // en la zona de Argentina (que es la que usa el backend), sin tocar el codigo del backend: asi
    // la prueba no se equivoca igual que el.
    const DIA_ABREVIADO = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
    const hoyEnArgentina = DIA_ABREVIADO[new Intl.DateTimeFormat("en-US", { timeZone: "America/Argentina/Buenos_Aires", weekday: "short" }).format(new Date())];
    const diaDentroDeTresDias = ((hoyEnArgentina + 2) % 7) + 1;
    const siempreAbierto = [1, 2, 3, 4, 5, 6, 7].map((dia) => ({ dia, abre: "00:00", cierra: "24:00" }));
    const cerradoHoy = [{ dia: diaDentroDeTresDias, abre: "10:00", cierra: "12:00" }];
    const idsDelListado = (datos) => datos.comercios.map((comercio) => comercio.id).join(",");
    const guardarHorario = (token, franjas) => llamar("PUT", "/comercio/horarios", { token, body: { franjas } });
    const ferreteriaDeNuevo = await login("/inicioSesionComercio", { email: "ferreteria.central@test.com", contrasena: CONTRASENA, cuil: "20304050607" });

    // --- La semilla no trae horarios: todo queda como hasta ahora ---
    await esperar("sin horarios cargados, ningún comercio es ni abierto ni cerrado", "GET", "/comercios", {}, 200,
        (datos) => datos.comercios.length >= 2 &&
                   datos.comercios.every((c) => c.abierto_ahora === null && c.estado_horario === null && typeof c.horario_atencion === "string"));
    await esperar("ni en el detalle del comercio", "GET", "/comercios/2", {}, 200,
        (datos) => datos.comercio.abierto_ahora === null && datos.comercio.estado_horario === null &&
                   Array.isArray(datos.comercio.horarios) && datos.comercio.horarios.length === 0);

    // --- La librería: ver su horario y guardar uno que no vale ---
    await esperar("la librería todavía no cargó franjas", "GET", "/comercio/horarios", { token: libreria }, 200,
        (datos) => Array.isArray(datos.franjas) && datos.franjas.length === 0 && datos.estado.abierto === null && datos.estado.texto === null);
    await esperar("un cliente no ve ni guarda horarios de comercio", "GET", "/comercio/horarios", { token: mariaDeNuevo }, 403);
    await esperar("sin sesión tampoco", "PUT", "/comercio/horarios", { body: { franjas: [] } }, 401);

    for (const [descripcion, cuerpo] of [
        ["sin el campo franjas", {}],
        ["franjas que no es un arreglo", { franjas: "lunes de 9 a 13" }],
        ["un día que no existe", { franjas: [{ dia: 8, abre: "09:00", cierra: "13:00" }] }],
        ["una hora que no existe", { franjas: [{ dia: 1, abre: "25:00", cierra: "26:00" }] }],
        ["cierra antes de abrir", { franjas: [{ dia: 1, abre: "20:00", cierra: "02:00" }] }],
        ["tres franjas el mismo día", { franjas: [{ dia: 1, abre: "08:00", cierra: "10:00" }, { dia: 1, abre: "12:00", cierra: "14:00" }, { dia: 1, abre: "18:00", cierra: "20:00" }] }]
    ]) {
        const respuesta = await llamar("PUT", "/comercio/horarios", { token: libreria, body: cuerpo });
        verificar(`PUT /comercio/horarios -> 400 ${descripcion}`, respuesta.status === 400 && typeof respuesta.json?.datos?.mensaje === "string",
            `obtuvo ${respuesta.status}: ${JSON.stringify(respuesta.json)?.slice(0, 300)}`);
    }
    await esperar("dos franjas que se superponen: el mensaje nombra el día", "PUT", "/comercio/horarios",
        { token: libreria, body: { franjas: [{ dia: 2, abre: "09:00", cierra: "13:00" }, { dia: 2, abre: "12:00", cierra: "15:00" }] } }, 400,
        (datos) => datos.mensaje === "El martes tiene dos franjas que se superponen");
    await esperar("después de todos esos 400 sigue sin franjas", "GET", "/comercio/horarios", { token: libreria }, 200,
        (datos) => datos.franjas.length === 0);

    // --- "Siempre abierta": los siete días de 00:00 a 24:00 ---
    const abierta = await guardarHorario(libreria, siempreAbierto);
    verificar("PUT /comercio/horarios -> 200 la librería queda siempre abierta", abierta.status === 200 &&
        abierta.json?.datos?.mensaje === "Guardaste el horario" && abierta.json.datos.franjas.length === 7 &&
        abierta.json.datos.estado.abierto === true && abierta.json.datos.estado.texto === "Abierto · cierra a la medianoche",
        `obtuvo ${abierta.status}: ${JSON.stringify(abierta.json)?.slice(0, 300)}`);
    await esperar("el comercio ve las franjas que guardó", "GET", "/comercio/horarios", { token: libreria }, 200,
        (datos) => datos.franjas.length === 7 && datos.franjas.every((f) => f.abre === "00:00" && f.cierra === "24:00") &&
                   datos.estado.abierto === true);
    await esperar("el detalle público dice que está abierta, con sus franjas", "GET", "/comercios/2", {}, 200,
        (datos) => datos.comercio.abierto_ahora === true && datos.comercio.estado_horario === "Abierto · cierra a la medianoche" &&
                   datos.comercio.horarios.length === 7 && typeof datos.comercio.horario_atencion === "string");

    // --- "Cerrada hoy": una sola franja, dentro de tres días. Guardar REEMPLAZA lo anterior ---
    await esperar("la librería queda cerrada hoy", "PUT", "/comercio/horarios", { token: libreria, body: { franjas: cerradoHoy } }, 200,
        (datos) => datos.franjas.length === 1 && datos.estado.abierto === false && /^Abre el \S+ a las 10:00$/.test(datos.estado.texto));
    await esperar("guardar reemplaza: no suma a lo de antes", "GET", "/comercio/horarios", { token: libreria }, 200,
        (datos) => datos.franjas.length === 1 && datos.franjas[0].dia === diaDentroDeTresDias);
    await esperar("el detalle público dice que está cerrada y cuándo abre", "GET", "/comercios/2", {}, 200,
        (datos) => datos.comercio.abierto_ahora === false && /^Abre el \S+ a las 10:00$/.test(datos.comercio.estado_horario) &&
                   datos.comercio.horarios.length === 1);
    await esperar("el catálogo también", "GET", "/comercios", {}, 200,
        (datos) => {
            const libreriaDelCatalogo = datos.comercios.find((c) => c.id === 2);
            return libreriaDelCatalogo.abierto_ahora === false && /^Abre el /.test(libreriaDelCatalogo.estado_horario);
        });

    // --- El carrito con la librería cerrada: se arma, pero no se confirma ---
    const pedidosAntes = (await llamar("GET", "/pedidos?limite=1", { token: mariaDeNuevo })).json?.datos?.paginacion?.total;
    await esperar("María agrega un cuaderno de la librería cerrada: se puede armar el carrito", "POST", "/carrito/agregar",
        { token: mariaDeNuevo, body: { id_producto: 4, cantidad: 1 } }, 201);
    await esperar("el carrito marca el comercio como cerrado", "GET", "/carrito/listar", { token: mariaDeNuevo }, 200,
        (datos) => datos.comercios.length === 1 && datos.comercios[0].abierto_ahora === false &&
                   /^Abre el /.test(datos.comercios[0].estado_horario));
    await esperar("la cotización del envío no se bloquea", "POST", "/carrito/envio", { token: mariaDeNuevo, body: {} }, 200);
    await esperar("confirmar da 409: la librería está cerrada", "POST", "/carrito/confirmar", { token: mariaDeNuevo, body: {} }, 409,
        (datos) => datos.mensaje.includes("Librería del Sur") && datos.mensaje.includes("cerrad") &&
                   datos.mensaje.includes("Podés dejar sus productos en el carrito y confirmar cuando abra, o sacarlos.") &&
                   datos.comercios_cerrados.length === 1 && datos.comercios_cerrados[0].comercio_id === 2);
    await esperar("también con efectivo y con propina", "POST", "/carrito/confirmar",
        { token: mariaDeNuevo, body: { metodo_pago: "efectivo", propina: 500 } }, 409);
    await esperar("no se creó ningún pedido y el carrito sigue como estaba", "GET", "/carrito/listar", { token: mariaDeNuevo }, 200,
        (datos) => datos.comercios.length === 1 && datos.comercios[0].items.length === 1);
    await esperar("la cantidad de pedidos de María no cambió", "GET", "/pedidos?limite=1", { token: mariaDeNuevo }, 200,
        (datos) => datos.paginacion.total === pedidosAntes);
    await esperar("el stock tampoco: se valida antes de tocarlo", "GET", "/productos/4", {}, 200,
        (datos) => datos.producto.stock === stockAntesDeCancelar - entregados);

    // --- La ferretería "siempre abierta": el catálogo la pone primero y el filtro la deja sola ---
    await esperar("la ferretería queda siempre abierta", "PUT", "/comercio/horarios", { token: ferreteriaDeNuevo, body: { franjas: siempreAbierto } }, 200,
        (datos) => datos.estado.abierto === true);
    await esperar("abiertos=1: solo la ferretería, y el total es 1", "GET", "/comercios?abiertos=1", {}, 200,
        (datos) => idsDelListado(datos) === "1" && datos.paginacion.total === 1);
    await esperar("por defecto la librería sale después de la ferretería, aunque está mejor calificada", "GET", "/comercios", {}, 200,
        (datos) => idsDelListado(datos) === "1,2");
    await esperar("abiertos=1 con la paginación: el total cuenta lo mismo que la lista", "GET", "/comercios?abiertos=1&limite=1&pagina=1", {}, 200,
        (datos) => idsDelListado(datos) === "1" && datos.paginacion.total === 1);
    await esperar("y la página siguiente está vacía, con el mismo total", "GET", "/comercios?abiertos=1&limite=1&pagina=2", {}, 200,
        (datos) => datos.comercios.length === 0 && datos.paginacion.total === 1);
    await esperar("abiertos=1 con otro filtro: 4 estrellas o más deja afuera a la ferretería (sin calificar) y la librería está cerrada", "GET", "/comercios?abiertos=1&calificacion_min=4", {}, 200,
        (datos) => datos.comercios.length === 0 && datos.paginacion.total === 0);
    await esperar("sin el filtro de abiertos, 4 estrellas o más trae la librería aunque esté cerrada", "GET", "/comercios?calificacion_min=4", {}, 200,
        (datos) => idsDelListado(datos) === "2" && datos.comercios[0].abierto_ahora === false);
    for (const valor of ["0", "2", "true", "si"]) {
        await esperar(`abiertos=${valor} no vale`, "GET", `/comercios?abiertos=${valor}`, {}, 400,
            (datos) => datos.mensaje === "abiertos solo puede valer 1");
    }
    await esperar("abiertos como arreglo", "GET", "/comercios?abiertos[]=1", {}, 400);
    await esperar("abiertos vacío cuenta como no pedido", "GET", "/comercios?abiertos=", {}, 200,
        (datos) => datos.paginacion.total >= 2);

    // --- Los favoritos arman la consulta en el mismo lugar: mismo filtro, mismo orden ---
    await esperar("María guarda la ferretería", "PUT", "/favoritos/1", { token: mariaDeNuevo }, 201);
    await esperar("y la librería", "PUT", "/favoritos/2", { token: mariaDeNuevo }, 201);
    await esperar("sus favoritos también mandan al final el comercio cerrado", "GET", "/favoritos", { token: mariaDeNuevo }, 200,
        (datos) => idsDelListado(datos) === "1,2" && datos.comercios[0].abierto_ahora === true && datos.comercios[1].abierto_ahora === false &&
                   /^Abre el /.test(datos.comercios[1].estado_horario));
    await esperar("con abiertos=1 solo queda la ferretería, y el total es 1", "GET", "/favoritos?abiertos=1", { token: mariaDeNuevo }, 200,
        (datos) => idsDelListado(datos) === "1" && datos.paginacion.total === 1);
    await esperar("abiertos inválido en los favoritos", "GET", "/favoritos?abiertos=2", { token: mariaDeNuevo }, 400,
        (datos) => datos.mensaje === "abiertos solo puede valer 1");
    await esperar("María saca la librería: no deja nada guardado", "DELETE", "/favoritos/2", { token: mariaDeNuevo }, 200);
    await esperar("y la ferretería", "DELETE", "/favoritos/1", { token: mariaDeNuevo }, 200);

    // --- Al revés: la ferretería cerrada y la librería abierta. "Por nombre" no mira el horario ---
    await esperar("la librería vuelve a estar siempre abierta", "PUT", "/comercio/horarios", { token: libreria, body: { franjas: siempreAbierto } }, 200);
    await esperar("la ferretería queda cerrada hoy", "PUT", "/comercio/horarios", { token: ferreteriaDeNuevo, body: { franjas: cerradoHoy } }, 200,
        (datos) => datos.estado.abierto === false);
    await esperar("por defecto, abierta y mejor calificada primero: la librería", "GET", "/comercios", {}, 200,
        (datos) => idsDelListado(datos) === "2,1");
    await esperar("por nombre sale primero la ferretería, aunque esté cerrada: ese orden no mira el horario", "GET", "/comercios?orden=nombre", {}, 200,
        (datos) => idsDelListado(datos) === "1,2" && datos.comercios[0].abierto_ahora === false);
    await esperar("abiertos=1 deja solo la librería", "GET", "/comercios?abiertos=1", {}, 200,
        (datos) => idsDelListado(datos) === "2" && datos.paginacion.total === 1);
    await esperar("abiertos=1 y 4 estrellas o más: la librería, que cumple las dos", "GET", "/comercios?abiertos=1&calificacion_min=4", {}, 200,
        (datos) => idsDelListado(datos) === "2" && datos.paginacion.total === 1);
    await esperar("el detalle de la ferretería cerrada dice cuándo abre", "GET", "/comercios/1", {}, 200,
        (datos) => datos.comercio.abierto_ahora === false && /^Abre el /.test(datos.comercio.estado_horario));

    // --- Con la librería abierta, el carrito se confirma. Y un pedido ya confirmado sigue aunque el comercio cierre ---
    await esperar("con la librería abierta, el carrito deja confirmar", "POST", "/carrito/confirmar", { token: mariaDeNuevo, body: { metodo_pago: "mercadopago" } }, 201,
        (datos) => datos.pedidos.length === 1 && datos.pedidos[0].estado === "pago_espera");
    const pedidoAntesDeCerrar = (await llamar("GET", "/pedidos?limite=1", { token: mariaDeNuevo })).json?.datos?.pedidos?.[0];
    await esperar("la librería cierra con el pedido esperando el pago", "PUT", "/comercio/horarios", { token: libreria, body: { franjas: cerradoHoy } }, 200,
        (datos) => datos.estado.abierto === false);
    await esperar("el pedido ya confirmado se puede pagar igual", "POST", `/pedidos/${pedidoAntesDeCerrar?.id}/pagar`, { token: mariaDeNuevo }, 201);
    await esperar("y el pago se aprueba aunque el comercio esté cerrado", "POST", "/pagos/simular",
        { token: mariaDeNuevo, body: { pedido_id: pedidoAntesDeCerrar?.id, resultado: "approved" } }, 200,
        (datos) => datos.resultado === "aprobado");
    await esperar("el pedido sigue su curso: le llega al comercio", "GET", `/pedidos/${pedidoAntesDeCerrar?.id}`, { token: mariaDeNuevo }, 200,
        (datos) => datos.pedido.estado === "por_aceptar");
    await esperar("María lo cancela para dejar todo limpio", "PATCH", `/pedidos/${pedidoAntesDeCerrar?.id}/cancelar`, { token: mariaDeNuevo }, 200);

    // --- Al terminar: los dos comercios sin horario, y el carrito de María vacío ---
    await esperar("la librería queda sin horario", "PUT", "/comercio/horarios", { token: libreria, body: { franjas: [] } }, 200,
        (datos) => datos.franjas.length === 0 && datos.estado.abierto === null);
    await esperar("la ferretería también", "PUT", "/comercio/horarios", { token: ferreteriaDeNuevo, body: { franjas: [] } }, 200,
        (datos) => datos.franjas.length === 0 && datos.estado.abierto === null);
    await esperar("sin franjas el comercio vuelve a ser ni abierto ni cerrado", "GET", "/comercios/2", {}, 200,
        (datos) => datos.comercio.abierto_ahora === null && datos.comercio.estado_horario === null && datos.comercio.horarios.length === 0);
    await esperar("María agrega un cuaderno", "POST", "/carrito/agregar", { token: mariaDeNuevo, body: { id_producto: 4, cantidad: 1 } }, 201);
    await esperar("y se le puede pedir como siempre", "POST", "/carrito/confirmar", { token: mariaDeNuevo, body: {} }, 201,
        (datos) => datos.pedidos.length === 1);
    const pedidoSinHorario = (await llamar("GET", "/pedidos?limite=1", { token: mariaDeNuevo })).json?.datos?.pedidos?.[0];
    await esperar("María cancela también ese pedido (esperando el pago, sin límite de tiempo)", "PATCH", `/pedidos/${pedidoSinHorario?.id}/cancelar`, { token: mariaDeNuevo }, 200);
    await esperar("al final todos los comercios del catálogo vuelven a no tener horario", "GET", "/comercios", {}, 200,
        (datos) => datos.comercios.every((c) => c.abierto_ahora === null && c.estado_horario === null));
    await esperar("y el stock quedó como antes de la sección", "GET", "/productos/4", {}, 200,
        (datos) => datos.producto.stock === stockAntesDeCancelar - entregados);

    // -----------------------------------------------------------------------
    seccion("Semana 14 - Limite de intentos (va ultimo: bloquea los logins un rato)");
    // -----------------------------------------------------------------------
    let limitado = false;

    for (let intento = 1; intento <= 15 && !limitado; intento++) {
        const respuesta = await llamar("POST", "/inicioSesion", { body: { email: "juan.perez@test.com", contrasena: "mal" } });
        limitado = respuesta.status === 429 && respuesta.json?.estado === "error";
    }

    verificar("los logins fallidos terminan en 429 con el formato de la API", limitado);

    console.log(`\n${pasos - fallos}/${pasos} verificaciones OK${fallos > 0 ? ` - ${fallos} FALLARON` : ""}`);
    process.exit(fallos > 0 ? 1 : 0);
};

main().catch((error) => {
    console.error("\nLa prueba se cortó:", error.message);
    console.error("¿Está el servidor levantado en", BASE, "?");
    process.exit(1);
});
